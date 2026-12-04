'use strict';
/* =========================================================================
   NSF Security module (additive, separate file, fails safe)
   1) Admin 2-step verification (TOTP authenticator app + backup codes)
   2) Database backup (manual + automatic) and restore
   The activity log already exists (Control Center) - events from this module are written to it.
   No new npm packages: only crypto + zlib.
   ========================================================================= */
const crypto = require('crypto');
const zlib = require('zlib');
const { promisify } = require('util');
const express = require('express');
const gzip = promisify(zlib.gzip), gunzip = promisify(zlib.gunzip);

const NEVER_BACKUP = new Set(['nsf_backups', 'nsf_admin_2fa', 'nsf_security_cfg', 'nsf_activity_log', 'nsf_error_log']);
const KEEP = { auto: 7, manual: 20, 'pre-restore': 5 };
const MAX_STORE_BYTES = 60 * 1024 * 1024;   // larger backups can still be downloaded, but are not kept inside the database

/* ---------------- TOTP (RFC 6238) ---------------- */
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function b32enc(buf) { let bits = 0, val = 0, out = ''; for (const b of buf) { val = (val << 8) | b; bits += 8; while (bits >= 5) { out += B32[(val >>> (bits - 5)) & 31]; bits -= 5; } } if (bits > 0) out += B32[(val << (5 - bits)) & 31]; return out; }
function b32dec(str) { let bits = 0, val = 0; const out = []; for (const ch of String(str).toUpperCase().replace(/=+$/, '')) { const i = B32.indexOf(ch); if (i < 0) continue; val = (val << 5) | i; bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } } return Buffer.from(out); }
function hotp(secretB32, counter) {
  const buf = Buffer.alloc(8); buf.writeBigUInt64BE(BigInt(counter));
  const h = crypto.createHmac('sha1', b32dec(secretB32)).update(buf).digest();
  const o = h[h.length - 1] & 15;
  const code = ((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(code % 1000000).padStart(6, '0');
}
const safeEq = (a, b) => { const x = crypto.createHash('sha256').update(String(a)).digest(), y = crypto.createHash('sha256').update(String(b)).digest(); return crypto.timingSafeEqual(x, y); };
/* returns the matched time-step (for replay protection) or 0 */
function totpMatch(secretB32, code, afterStep) {
  code = String(code || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(code)) return 0;
  const now = Math.floor(Date.now() / 30000);
  for (let d = -1; d <= 1; d++) { const step = now + d; if (step > (afterStep || 0) && safeEq(hotp(secretB32, step), code)) return step; }
  return 0;
}
const hashCode = (c) => crypto.createHash('sha256').update('nsf2fa:' + String(c).replace(/[\s-]/g, '').toUpperCase()).digest('hex');
function newBackupCodes(n) { const out = []; for (let i = 0; i < n; i++) { const raw = crypto.randomBytes(5).toString('hex').toUpperCase(); out.push(raw.slice(0, 5) + '-' + raw.slice(5)); } return out; }

module.exports = function registerSecurity(o) {
  const { app, pool, requireAdmin, authLimiter, sessions, SESSION_TTL_MS, ADMIN_USERNAME, ADMIN_PASSWORD } = o;
  const afterRestore = typeof o.afterRestore === 'function' ? o.afterRestore : () => { };
  const q = (t, p) => pool.query(t, p);
  const clip = (s, n) => String(s == null ? '' : s).slice(0, n);
  const log = (req, action, detail, status) => { try { if (global.nsfPanels && global.nsfPanels.logActivity) global.nsfPanels.logActivity('admin', (req && req.userName) || ADMIN_USERNAME || 'admin', action, detail || '', req, status || 200); } catch (_) { /* ignore */ } };
  const logAs = (user, req, action, detail, status) => { try { if (global.nsfPanels && global.nsfPanels.logActivity) global.nsfPanels.logActivity('admin', user, action, detail || '', req, status); } catch (_) { /* ignore */ } };

  const ready = (async () => {
    await q(`CREATE TABLE IF NOT EXISTS nsf_admin_2fa (
      id INT PRIMARY KEY DEFAULT 1,
      secret TEXT,
      pending_secret TEXT,
      enabled BOOLEAN NOT NULL DEFAULT FALSE,
      backup_hashes JSONB NOT NULL DEFAULT '[]'::jsonb,
      last_step BIGINT NOT NULL DEFAULT 0,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`);
    await q(`CREATE TABLE IF NOT EXISTS nsf_backups (
      id SERIAL PRIMARY KEY,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      kind TEXT NOT NULL,
      tables INT NOT NULL DEFAULT 0,
      row_count INT NOT NULL DEFAULT 0,
      bytes INT NOT NULL DEFAULT 0,
      note TEXT,
      data BYTEA
    )`);
    await q(`CREATE TABLE IF NOT EXISTS nsf_security_cfg (key TEXT PRIMARY KEY, value TEXT)`);
  })();
  ready.catch((e) => console.error('SECURITY TABLES ERROR:', e));

  const adminOnly = (req, res, next) => (req.userRole === 'admin' ? next() : res.status(403).json({ error: 'सिर्फ़ Master Admin यह कर सकता है।' }));
  const wrap = (fn) => async (req, res) => { try { await ready; await fn(req, res); } catch (e) { console.error('SECURITY ROUTE ERROR:', e); if (!res.headersSent) res.status(500).json({ error: 'कुछ गड़बड़ हुई: ' + clip(e.message, 160) }); } };
  const passOk = (pw) => typeof pw === 'string' && pw.length > 0 && safeEq(pw, ADMIN_PASSWORD);

  /* =====================  2-STEP VERIFICATION  ===================== */
  async function row() { const r = await q('SELECT * FROM nsf_admin_2fa WHERE id=1'); return r.rows[0] || null; }
  const bypass = () => String(process.env.ADMIN_2FA_DISABLE || '') === '1';   // emergency switch set in Hostinger Environment
  async function needs2fa() { if (bypass()) return false; try { await ready; const r = await row(); return !!(r && r.enabled && r.secret); } catch (e) { console.error('2FA check failed:', e.message); return false; } }

  const challenges = new Map();   // token -> {exp, attempts, user}
  function makeChallenge(user) {
    const t = crypto.randomBytes(24).toString('hex');
    challenges.set(t, { exp: Date.now() + 5 * 60 * 1000, attempts: 0, user: String(user || '') });
    for (const [k, v] of challenges) if (v.exp < Date.now()) challenges.delete(k);
    return t;
  }
  global.nsfSec = { needs2fa, makeChallenge };

  /* verifies a TOTP code or a one-time backup code. Returns 'totp' | 'backup' | '' */
  async function verifyCode(code) {
    const r = await row(); if (!r || !r.secret) return '';
    const step = totpMatch(r.secret, code, Number(r.last_step));
    if (step) { await q('UPDATE nsf_admin_2fa SET last_step=$1 WHERE id=1', [step]); return 'totp'; }
    const h = hashCode(code), list = Array.isArray(r.backup_hashes) ? r.backup_hashes : [];
    if (list.includes(h)) { await q('UPDATE nsf_admin_2fa SET backup_hashes=$1::jsonb WHERE id=1', [JSON.stringify(list.filter((x) => x !== h))]); return 'backup'; }
    return '';
  }

  app.post('/api/admin/login/2fa', authLimiter, wrap(async (req, res) => {
    const b = req.body || {}, c = challenges.get(String(b.challenge || ''));
    if (!c || c.exp < Date.now()) { return res.status(401).json({ error: 'समय समाप्त हो गया। फिर से username-password डालें।', restart: true }); }
    if (++c.attempts > 5) { challenges.delete(String(b.challenge)); logAs(c.user, req, 'Login FAILED · 2-step: too many wrong codes', '', 429); return res.status(429).json({ error: 'बहुत ज़्यादा गलत कोड। फिर से username-password डालें।', restart: true }); }
    const how = await verifyCode(b.code);
    if (!how) { logAs(c.user, req, 'Login FAILED · wrong 2-step code', '', 401); return res.status(401).json({ error: 'कोड गलत है। Authenticator app का नया 6 अंकों का कोड डालें।' }); }
    challenges.delete(String(b.challenge));
    const token = crypto.randomBytes(24).toString('hex');
    sessions.set(token, { expiresAt: Date.now() + SESSION_TTL_MS, role: 'admin', user: String(ADMIN_USERNAME) });
    logAs(c.user, req, 'Logged in · 2-step verified' + (how === 'backup' ? ' (backup code used)' : ''), '', 200);
    res.json({ token, role: 'admin', usedBackup: how === 'backup' });
  }));

  app.get('/api/security/2fa/status', requireAdmin, adminOnly, wrap(async (req, res) => {
    const r = await row();
    res.set('Cache-Control', 'no-store').json({ enabled: !!(r && r.enabled), backupLeft: r && Array.isArray(r.backup_hashes) ? r.backup_hashes.length : 0, bypass: bypass() });
  }));
  app.post('/api/security/2fa/setup', requireAdmin, adminOnly, authLimiter, wrap(async (req, res) => {
    const r = await row();
    if (r && r.enabled) return res.status(409).json({ error: '2-step verification पहले से चालू है।' });
    const secret = b32enc(crypto.randomBytes(20));
    await q(`INSERT INTO nsf_admin_2fa(id,pending_secret,updated_at) VALUES(1,$1,now()) ON CONFLICT (id) DO UPDATE SET pending_secret=$1, updated_at=now()`, [secret]);
    const label = encodeURIComponent('Nisha Seva Foundation:' + (ADMIN_USERNAME || 'admin'));
    res.set('Cache-Control', 'no-store').json({ secret, otpauth: `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent('Nisha Seva Foundation')}&algorithm=SHA1&digits=6&period=30` });
  }));
  app.post('/api/security/2fa/enable', requireAdmin, adminOnly, authLimiter, wrap(async (req, res) => {
    const r = await row();
    if (!r || !r.pending_secret) return res.status(400).json({ error: 'पहले "सेटअप शुरू करें" दबाएँ।' });
    const step = totpMatch(r.pending_secret, (req.body || {}).code, 0);
    if (!step) return res.status(400).json({ error: 'कोड सही नहीं है। App में दिख रहा नया 6 अंकों का कोड डालें।' });
    const codes = newBackupCodes(8);
    await q(`UPDATE nsf_admin_2fa SET secret=pending_secret, pending_secret=NULL, enabled=TRUE, backup_hashes=$1::jsonb, last_step=$2, updated_at=now() WHERE id=1`, [JSON.stringify(codes.map(hashCode)), step]);
    log(req, '2-step verification ENABLED', '');
    res.set('Cache-Control', 'no-store').json({ ok: true, backupCodes: codes });
  }));
  app.post('/api/security/2fa/disable', requireAdmin, adminOnly, authLimiter, wrap(async (req, res) => {
    const b = req.body || {};
    if (!passOk(b.password)) return res.status(403).json({ error: 'Admin password गलत है।' });
    if (!(await verifyCode(b.code))) return res.status(403).json({ error: 'कोड गलत है।' });
    await q(`UPDATE nsf_admin_2fa SET enabled=FALSE, secret=NULL, pending_secret=NULL, backup_hashes='[]'::jsonb, updated_at=now() WHERE id=1`);
    log(req, '2-step verification DISABLED', '');
    res.json({ ok: true });
  }));
  app.post('/api/security/2fa/new-backup-codes', requireAdmin, adminOnly, authLimiter, wrap(async (req, res) => {
    const b = req.body || {};
    if (!passOk(b.password)) return res.status(403).json({ error: 'Admin password गलत है।' });
    if (!(await verifyCode(b.code))) return res.status(403).json({ error: 'कोड गलत है।' });
    const codes = newBackupCodes(8);
    await q('UPDATE nsf_admin_2fa SET backup_hashes=$1::jsonb, updated_at=now() WHERE id=1', [JSON.stringify(codes.map(hashCode))]);
    log(req, '2-step backup codes regenerated', '');
    res.set('Cache-Control', 'no-store').json({ ok: true, backupCodes: codes });
  }));

  /* =====================  BACKUP / RESTORE  ===================== */
  async function listTables(client) {
    const r = await (client || pool).query(`SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE' ORDER BY table_name`);
    return r.rows.map((x) => x.table_name).filter((n) => !NEVER_BACKUP.has(n));
  }
  const qi = (n) => '"' + String(n).replace(/"/g, '""') + '"';
  async function buildSnapshot() {
    const names = await listTables();
    const tables = {}; let rows = 0;
    for (const n of names) {
      const c = await q(`SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name=$1 AND is_generated='NEVER' ORDER BY ordinal_position`, [n]);
      const d = await q(`SELECT COALESCE(json_agg(t),'[]'::json) AS j FROM ${qi(n)} t`);
      tables[n] = { columns: c.rows.map((x) => x.column_name), rows: d.rows[0].j };
      rows += tables[n].rows.length;
    }
    return { snapshot: { app: 'nsf', version: 1, createdAt: new Date().toISOString(), tables }, tableCount: names.length, rows };
  }
  async function createBackup(kind, note) {
    const { snapshot, tableCount, rows } = await buildSnapshot();
    const gz = await gzip(Buffer.from(JSON.stringify(snapshot), 'utf8'), { level: 6 });
    const keep = gz.length <= MAX_STORE_BYTES;
    const r = await q('INSERT INTO nsf_backups(kind,tables,row_count,bytes,note,data) VALUES($1,$2,$3,$4,$5,$6) RETURNING id,created_at', [kind, tableCount, rows, gz.length, keep ? (note || null) : 'Too large to keep in database (' + gz.length + ' bytes) - not stored', keep ? gz : null]);
    await q(`DELETE FROM nsf_backups WHERE kind=$1 AND id NOT IN (SELECT id FROM nsf_backups WHERE kind=$1 ORDER BY id DESC LIMIT $2)`, [kind, KEEP[kind] || 10]);
    return { id: r.rows[0].id, stored: keep, bytes: gz.length, tables: tableCount, rows, gz };
  }
  async function cfgGet(k, d) { const r = await q('SELECT value FROM nsf_security_cfg WHERE key=$1', [k]); return r.rows.length ? r.rows[0].value : d; }
  async function cfgSet(k, v) { await q('INSERT INTO nsf_security_cfg(key,value) VALUES($1,$2) ON CONFLICT (key) DO UPDATE SET value=$2', [k, String(v)]); }

  app.get('/api/security/backups', requireAdmin, adminOnly, wrap(async (req, res) => {
    const r = await q('SELECT id,created_at,kind,tables,row_count,bytes,note,(data IS NOT NULL) AS stored FROM nsf_backups ORDER BY id DESC LIMIT 60');
    res.set('Cache-Control', 'no-store').json({ backups: r.rows, auto: (await cfgGet('auto_backup', 'off')) === 'on', everyHours: Number(process.env.NSF_BACKUP_HOURS) || 24, keep: KEEP });
  }));
  app.post('/api/security/backups/auto', requireAdmin, adminOnly, wrap(async (req, res) => {
    const on = !!(req.body || {}).on; await cfgSet('auto_backup', on ? 'on' : 'off'); log(req, 'Auto backup ' + (on ? 'ON' : 'OFF'), ''); res.json({ ok: true, auto: on });
  }));
  let busy = false;
  app.post('/api/security/backups', requireAdmin, adminOnly, wrap(async (req, res) => {
    if (busy) return res.status(409).json({ error: 'एक backup/restore पहले से चल रहा है। थोड़ी देर बाद कोशिश करें।' });
    busy = true;
    try {
      const b = await createBackup('manual', clip((req.body || {}).note, 120));
      log(req, 'Backup created (manual)', `#${b.id} · ${b.tables} tables · ${b.rows} rows`);
      res.json({ ok: true, id: b.id, stored: b.stored, bytes: b.bytes, tables: b.tables, rows: b.rows });
    } finally { busy = false; }
  }));
  app.get('/api/security/backups/:id/download', requireAdmin, adminOnly, wrap(async (req, res) => {
    const id = parseInt(req.params.id, 10); if (!Number.isInteger(id)) return res.status(400).json({ error: 'Bad id' });
    const r = await q('SELECT created_at,data FROM nsf_backups WHERE id=$1', [id]);
    if (!r.rows.length || !r.rows[0].data) return res.status(404).json({ error: 'यह backup database में रखा नहीं गया है।' });
    log(req, 'Backup downloaded', '#' + id);
    const stamp = new Date(r.rows[0].created_at).toISOString().replace(/[:T]/g, '-').slice(0, 16);
    res.set({ 'Content-Type': 'application/gzip', 'Content-Disposition': `attachment; filename="nsf-backup-${stamp}.json.gz"`, 'Cache-Control': 'no-store' }).send(r.rows[0].data);
  }));
  /* Create a fresh backup and download it directly (always works, even if too big to store) */
  app.post('/api/security/backups/download-now', requireAdmin, adminOnly, wrap(async (req, res) => {
    if (busy) return res.status(409).json({ error: 'एक backup/restore पहले से चल रहा है।' });
    busy = true;
    try {
      const b = await createBackup('manual', 'download');
      log(req, 'Backup created + downloaded', `#${b.id}`);
      res.set({ 'Content-Type': 'application/gzip', 'Content-Disposition': `attachment; filename="nsf-backup-${new Date().toISOString().replace(/[:T]/g, '-').slice(0, 16)}.json.gz"`, 'Cache-Control': 'no-store' }).send(b.gz);
    } finally { busy = false; }
  }));
  app.delete('/api/security/backups/:id', requireAdmin, adminOnly, wrap(async (req, res) => {
    const id = parseInt(req.params.id, 10); if (!Number.isInteger(id)) return res.status(400).json({ error: 'Bad id' });
    await q('DELETE FROM nsf_backups WHERE id=$1', [id]); log(req, 'Backup deleted', '#' + id); res.json({ ok: true });
  }));

  /* ---- restore ---- */
  async function restoreSnapshot(snap) {
    if (!snap || snap.app !== 'nsf' || !snap.tables || typeof snap.tables !== 'object') throw new Error('यह NSF का valid backup file नहीं है।');
    const client = await pool.connect();
    const summary = { tables: 0, rows: 0, skipped: [] };
    try {
      const live = new Set(await listTables(client));
      const names = Object.keys(snap.tables).filter((n) => { const ok = live.has(n); if (!ok) summary.skipped.push(n); return ok; });
      /* foreign-key order: parents first */
      const fk = await client.query(`SELECT c.conrelid::regclass::text AS child, c.confrelid::regclass::text AS parent FROM pg_constraint c WHERE c.contype='f' AND c.connamespace='public'::regnamespace`);
      const nameSet = new Set(names), deps = new Map(names.map((n) => [n, new Set()]));
      fk.rows.forEach((r) => { const ch = r.child.replace(/^"|"$/g, ''), pa = r.parent.replace(/^"|"$/g, ''); if (ch !== pa && nameSet.has(ch) && nameSet.has(pa)) deps.get(ch).add(pa); });
      const order = [], seen = new Set();
      const visit = (n, stack) => { if (seen.has(n) || stack.has(n)) return; stack.add(n); deps.get(n).forEach((p) => visit(p, stack)); stack.delete(n); seen.add(n); order.push(n); };
      names.forEach((n) => visit(n, new Set()));
      await client.query('BEGIN');
      await client.query("SET LOCAL statement_timeout = '300s'");
      for (const n of order.slice().reverse()) await client.query(`DELETE FROM ${qi(n)}`);
      for (const n of order) {
        const t = snap.tables[n], rows = Array.isArray(t.rows) ? t.rows : [];
        const cols = await client.query(`SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name=$1 AND is_generated='NEVER'`, [n]);
        const liveCols = new Set(cols.rows.map((x) => x.column_name));
        const use = (Array.isArray(t.columns) ? t.columns : Object.keys(rows[0] || {})).filter((c) => liveCols.has(c));
        if (rows.length && use.length) {
          const list = use.map(qi).join(',');
          for (let i = 0; i < rows.length; i += 500) {
            await client.query(`INSERT INTO ${qi(n)} (${list}) OVERRIDING SYSTEM VALUE SELECT ${list} FROM json_populate_recordset(null::${qi(n)}, $1::json)`, [JSON.stringify(rows.slice(i, i + 500))]);
          }
        }
        summary.tables++; summary.rows += rows.length;
        const seqs = await client.query(`SELECT a.attname AS col, pg_get_serial_sequence($1, a.attname) AS seq FROM pg_attribute a WHERE a.attrelid=$1::regclass AND a.attnum>0 AND NOT a.attisdropped`, [qi(n)]);
        for (const s of seqs.rows) if (s.seq) await client.query(`SELECT setval($1, COALESCE((SELECT MAX(${qi(s.col)}) FROM ${qi(n)}),1), (SELECT MAX(${qi(s.col)}) FROM ${qi(n)}) IS NOT NULL)`, [s.seq]);
      }
      await client.query('COMMIT');
    } catch (e) { try { await client.query('ROLLBACK'); } catch (_) { /* ignore */ } throw e; }
    finally { client.release(); }
    try { afterRestore(); } catch (_) { /* ignore */ }
    return summary;
  }
  async function guardRestore(req, res) {
    const b = req.body || {};
    if (!passOk(b.password)) { res.status(403).json({ error: 'Admin password गलत है।' }); return false; }
    if (String(b.confirm || '') !== 'RESTORE') { res.status(400).json({ error: 'पुष्टि के लिए RESTORE टाइप करना ज़रूरी है।' }); return false; }
    if (await needs2fa()) { if (!(await verifyCode(b.code))) { res.status(403).json({ error: '2-step कोड गलत है।' }); return false; } }
    if (busy) { res.status(409).json({ error: 'एक backup/restore पहले से चल रहा है।' }); return false; }
    return true;
  }
  app.post('/api/security/backups/:id/restore', requireAdmin, adminOnly, authLimiter, wrap(async (req, res) => {
    const id = parseInt(req.params.id, 10); if (!Number.isInteger(id)) return res.status(400).json({ error: 'Bad id' });
    if (!(await guardRestore(req, res))) return;
    const r = await q('SELECT data FROM nsf_backups WHERE id=$1', [id]);
    if (!r.rows.length || !r.rows[0].data) return res.status(404).json({ error: 'यह backup database में नहीं है।' });
    busy = true;
    try {
      const snap = JSON.parse((await gunzip(r.rows[0].data)).toString('utf8'));
      const safety = await createBackup('pre-restore', 'Auto-saved before restoring #' + id);
      const s = await restoreSnapshot(snap);
      log(req, 'DATABASE RESTORED', `from backup #${id} · ${s.tables} tables · ${s.rows} rows · safety copy #${safety.id}`);
      res.json({ ok: true, ...s, safetyBackupId: safety.id });
    } finally { busy = false; }
  }));
  app.post('/api/security/restore-file', requireAdmin, adminOnly, authLimiter, express.raw({ type: 'application/octet-stream', limit: '200mb' }), wrap(async (req, res) => {
    /* the file arrives as the raw body; password/confirm/code travel in headers */
    const raw = Buffer.isBuffer(req.body) ? req.body : null;
    req.body = { password: req.headers['x-restore-password'] ? decodeURIComponent(String(req.headers['x-restore-password'])) : '', confirm: req.headers['x-restore-confirm'], code: req.headers['x-restore-code'] };
    if (!(await guardRestore(req, res))) return;
    if (!raw || !raw.length) return res.status(400).json({ error: 'File खाली है।' });
    busy = true;
    try {
      let buf = raw; try { buf = await gunzip(raw); } catch (_) { /* maybe plain json */ }
      let snap; try { snap = JSON.parse(buf.toString('utf8')); } catch (_) { return res.status(400).json({ error: 'File पढ़ी नहीं जा सकी — यह NSF backup (.json.gz) नहीं लगती।' }); }
      const safety = await createBackup('pre-restore', 'Auto-saved before restoring an uploaded file');
      const s = await restoreSnapshot(snap);
      log(req, 'DATABASE RESTORED from uploaded file', `${s.tables} tables · ${s.rows} rows · safety copy #${safety.id}`);
      res.json({ ok: true, ...s, safetyBackupId: safety.id });
    } finally { busy = false; }
  }));

  /* ---- automatic backups ---- */
  async function autoTick() {
    try {
      await ready;
      if ((await cfgGet('auto_backup', 'off')) !== 'on' || busy) return;
      const hours = Number(process.env.NSF_BACKUP_HOURS) || 24;
      const last = await q(`SELECT created_at FROM nsf_backups WHERE kind='auto' ORDER BY id DESC LIMIT 1`);
      if (last.rows.length && Date.now() - new Date(last.rows[0].created_at).getTime() < hours * 3600 * 1000) return;
      busy = true;
      try { const b = await createBackup('auto', 'Automatic daily backup'); console.log(`[backup] auto #${b.id} ${b.tables} tables ${b.rows} rows ${b.bytes} bytes`); if (global.nsfPanels && global.nsfPanels.logActivity) global.nsfPanels.logActivity('system', 'auto-backup', 'Automatic backup created', `#${b.id} · ${b.tables} tables · ${b.rows} rows`, null, 200); }
      finally { busy = false; }
    } catch (e) { console.error('AUTO BACKUP ERROR:', e.message); if (global.nsfPanels && global.nsfPanels.logError) global.nsfPanels.logError('backup', '', '', '', 500, 'Auto backup failed: ' + clip(e.message, 300)); }
  }
  if (process.env.NODE_ENV !== 'test' && !process.env.NSF_NO_AUTO_BACKUP) {
    setTimeout(autoTick, 3 * 60 * 1000).unref();
    setInterval(autoTick, 3 * 3600 * 1000).unref();
  }
  global.nsfSec.backupNow = createBackup;
};
module.exports._internals = { totpMatch, hotp, b32enc, b32dec, hashCode };
