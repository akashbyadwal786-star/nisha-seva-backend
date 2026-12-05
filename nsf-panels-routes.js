'use strict';
/* Nisha Seva Foundation — Panels module
   • panel registry (enable / disable) + Control Center (own username/password)
   • unified panel login, activity log, error log
   • Coordination dashboard APIs (tasks, reports, officers, progress report)
   • Education dashboard APIs (programs, summary)                              */
const crypto = require('crypto');

const PANELS = [
  { key: 'admin', name: 'NSF Master Admin Panel', hi: 'मुख्य नियंत्रण एवं सिस्टम प्रबंधन', color: '#d4af37', locked: true },
  { key: 'coordinator', name: 'Coordination', hi: 'समन्वय मंत्री', color: '#17c27f' },
  { key: 'education', name: 'Education', hi: 'संगठन / शिक्षा', color: '#38bdf8' },
  { key: 'secretary', name: 'General Secretary', hi: 'महासचिव', color: '#a78bfa' },
  { key: 'treasurer', name: 'Finance', hi: 'कोषाध्यक्ष', color: '#fb923c' }
];
const PANEL_KEYS = new Set(PANELS.map((p) => p.key));
const ROLE_LABEL = { admin: 'Master Admin', coordinator: 'Coordination', education: 'Education', secretary: 'General Secretary', treasurer: 'Finance' };

module.exports = function registerPanels(o) {
  const { app, pool, requireAdmin, authLimiter, sessions, SESSION_TTL_MS, ADMIN_PASSWORD } = o;
  const envCreds = o.envCreds || {};
  const state = { panels: {}, control: null, loaded: false };
  const controlSessions = new Map();
  const CONTROL_TTL = 30 * 60 * 1000;

  /* ---------------- tables ---------------- */
  const initOnce = async () => {
    await pool.query(`CREATE TABLE IF NOT EXISTS nsf_panels (key VARCHAR(40) PRIMARY KEY, enabled BOOLEAN NOT NULL DEFAULT TRUE, username VARCHAR(80), pw_hash TEXT, pw_salt TEXT, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_by VARCHAR(80))`);
    await pool.query(`CREATE TABLE IF NOT EXISTS nsf_activity_log (id BIGSERIAL PRIMARY KEY, at TIMESTAMPTZ NOT NULL DEFAULT NOW(), panel VARCHAR(40), actor VARCHAR(80), action VARCHAR(160) NOT NULL, detail TEXT, method VARCHAR(8), path VARCHAR(220), status INT, ip VARCHAR(60))`);
    await pool.query('CREATE INDEX IF NOT EXISTS nsf_activity_at ON nsf_activity_log(at DESC)');
    await pool.query(`CREATE TABLE IF NOT EXISTS nsf_error_log (id BIGSERIAL PRIMARY KEY, at TIMESTAMPTZ NOT NULL DEFAULT NOW(), source VARCHAR(20) NOT NULL DEFAULT 'server', panel VARCHAR(40), method VARCHAR(8), path VARCHAR(220), status INT, message TEXT)`);
    await pool.query('CREATE INDEX IF NOT EXISTS nsf_error_at ON nsf_error_log(at DESC)');
    await pool.query(`CREATE TABLE IF NOT EXISTS nsf_coord_tasks (id BIGSERIAL PRIMARY KEY, title VARCHAR(200) NOT NULL, department VARCHAR(80), owner VARCHAR(90), priority VARCHAR(8) NOT NULL DEFAULT 'medium', status VARCHAR(10) NOT NULL DEFAULT 'todo', due_date DATE, notes TEXT, created_by VARCHAR(80), created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), completed_at TIMESTAMPTZ)`);
    await pool.query(`CREATE TABLE IF NOT EXISTS nsf_coord_reports (id BIGSERIAL PRIMARY KEY, officer_name VARCHAR(90) NOT NULL, officer_post VARCHAR(80), report_type VARCHAR(10) NOT NULL DEFAULT 'daily', report_date DATE NOT NULL, summary TEXT NOT NULL, source VARCHAR(10) NOT NULL DEFAULT 'received', created_by VARCHAR(80), created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    await pool.query(`CREATE TABLE IF NOT EXISTS nsf_officers (id BIGSERIAL PRIMARY KEY, name VARCHAR(90) NOT NULL, post VARCHAR(80) NOT NULL, phone VARCHAR(15), email VARCHAR(160), active BOOLEAN NOT NULL DEFAULT TRUE, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    await pool.query(`CREATE TABLE IF NOT EXISTS nsf_edu_programs (id BIGSERIAL PRIMARY KEY, title VARCHAR(160) NOT NULL, kind VARCHAR(20) NOT NULL DEFAULT 'class', location VARCHAR(120), schedule_text VARCHAR(160), start_date DATE, seats INT NOT NULL DEFAULT 0, enrolled INT NOT NULL DEFAULT 0, status VARCHAR(12) NOT NULL DEFAULT 'planned', notes TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    await pool.query("DELETE FROM nsf_activity_log WHERE at < NOW() - INTERVAL '400 days'");
    await pool.query("DELETE FROM nsf_error_log WHERE at < NOW() - INTERVAL '400 days'");
    await refresh();
  };
  /* Self-healing readiness: if the database was unreachable at start-up (Supabase restart,
     pooler hiccup, Hostinger cold start) the next request simply tries again. Before this a
     single failed start-up left the panels broken until the whole app was restarted. */
  let readyP = null;
  function ensureReady() {
    if (!readyP) readyP = initOnce().catch((e) => { readyP = null; console.error('PANELS INIT ERROR (will retry on next request)', e && e.message || e); throw e; });
    return readyP;
  }
  const ready = { then: (a, b) => ensureReady().then(a, b), catch: (f) => ensureReady().catch(f) };
  ensureReady().catch(() => {});
  setInterval(() => { if (!readyP) ensureReady().catch(() => {}); }, 15000).unref();

  async function refresh() {
    const r = await pool.query('SELECT key,enabled,username,pw_hash,pw_salt,updated_at,updated_by FROM nsf_panels');
    const m = {}; let control = null;
    r.rows.forEach((x) => { if (x.key === '_control') control = x; else m[x.key] = x; });
    state.panels = m; state.control = control; state.loaded = true;
  }
  setInterval(() => { refresh().catch(() => {}); }, 20000).unref();

  /* ---------------- helpers ---------------- */
  const clip = (s, n) => String(s == null ? '' : s).trim().slice(0, n);
  const hashPw = (pw, salt) => crypto.scryptSync(String(pw), salt, 32).toString('hex');
  const eq = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
  const isEnabled = (role) => role === 'admin' || !(state.panels[role] && state.panels[role].enabled === false);
  const ipOf = (req) => clip(req.ip || (req.connection && req.connection.remoteAddress) || '', 60);

  async function logActivity(panel, actor, action, detail, req, status) {
    try {
      await ready;
      await pool.query('INSERT INTO nsf_activity_log(panel,actor,action,detail,method,path,status,ip) VALUES($1,$2,$3,$4,$5,$6,$7,$8)', [clip(panel, 40) || null, clip(actor, 80) || null, clip(action, 160), detail ? clip(detail, 600) : null, req ? clip(req.method, 8) : null, req ? clip(req.originalUrl ? req.originalUrl.split('?')[0] : req.path, 220) : null, status || null, req ? ipOf(req) : null]);
    } catch (e) { console.error('ACTIVITY LOG ERROR', e.message); }
  }
  async function logError(source, panel, method, path, status, message) {
    try { await ready; await pool.query('INSERT INTO nsf_error_log(source,panel,method,path,status,message) VALUES($1,$2,$3,$4,$5,$6)', [clip(source, 20) || 'server', clip(panel, 40) || null, clip(method, 8) || null, clip(path, 220) || null, status || null, clip(message, 800) || null]); } catch (e) { console.error('ERROR LOG ERROR', e.message); }
  }

  /* friendly action text so the owner can read "who approved what" */
  function actionLabel(method, path, body) {
    const p = String(path || '');
    const st = body && (body.status || body.decision || body.action) ? String(body.status || body.decision || body.action).slice(0, 30) : '';
    let what = p.replace(/^\/api\//, '').replace(/\/\d+(?=\/|$)/g, '/#').replace(/[-_]/g, ' ').replace(/\//g, ' › ');
    let verb = ({ POST: 'Created / submitted', PUT: 'Updated', PATCH: 'Updated', DELETE: 'Deleted' })[method] || method;
    if (/approve|approved/i.test(p) || /^approv/i.test(st)) verb = 'Approved';
    else if (/reject/i.test(p) || /^reject/i.test(st)) verb = 'Rejected';
    else if (/revoke/i.test(p) || /^revok/i.test(st)) verb = 'Revoked';
    else if (/issue/i.test(p) || /^issu/i.test(st)) verb = 'Issued';
    else if (/decision/i.test(p) && st) verb = st.charAt(0).toUpperCase() + st.slice(1);
    else if (/status/i.test(p) && st) verb = 'Status → ' + st;
    else if (/logout/i.test(p)) verb = 'Logged out';
    return { action: verb + ' · ' + what, detail: st ? 'status/decision: ' + st : '' };
  }

  /* called by requireAdmin after the session is valid */
  function afterRequest(req, res) {
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return;
    if (/^\/api\/control\//.test(req.path)) return;
    res.on('finish', () => {
      if (res.statusCode >= 400) { if (res.statusCode === 403 || res.statusCode === 401) logActivity(req.userRole, req.userName, 'Denied (' + res.statusCode + ') · ' + req.path, '', req, res.statusCode); return; }
      const l = actionLabel(req.method, req.path, req.body);
      logActivity(req.userRole, req.userName, l.action, l.detail, req, res.statusCode);
    });
  }

  /* 5xx capture for the whole API */
  function errorMiddleware(req, res, next) {
    if (!/^\/api\//.test(req.path)) return next();
    const oj = res.json.bind(res);
    res.json = function (b) { try { if (res.statusCode >= 500 && b && b.error) res.locals.__err = String(b.error); } catch (e) { /* ignore */ } return oj(b); };
    res.on('finish', () => { if (res.statusCode >= 500) logError('server', req.userRole || '', req.method, (req.originalUrl || req.path).split('?')[0], res.statusCode, res.locals.__err || 'Server error'); });
    next();
  }

  /* ---------------- login ---------------- */
  function killSessions(role) { for (const [t, s] of sessions) if (s && s.role === role) sessions.delete(t); }
  /* Forgiving but safe comparison: user name ignores capital letters, stray spaces and wrapping
     quotes (phone keyboards add them); password may differ only by leading/trailing spaces. */
  const unq = (v) => { let t = String(v == null ? '' : v).trim(); if (t.length > 1 && /^(["'])[\s\S]*\1$/.test(t)) t = t.slice(1, -1).trim(); return t; };
  const nu = (v) => unq(v).toLowerCase();
  function checkCreds(role, username, password) {
    const rec = state.panels[role];
    const raw = String(password == null ? '' : password);
    const pws = [raw]; if (raw.trim() !== raw) pws.push(raw.trim());
    if (rec && rec.pw_hash && rec.username) {
      if (!eq(nu(username), nu(rec.username))) return { ok: false, why: 'user name does not match the Control Center user name' };
      const good = pws.some((p) => eq(hashPw(p, rec.pw_salt), rec.pw_hash));
      return { ok: good, why: good ? '' : 'password does not match the Control Center password' };
    }
    const env = envCreds[role];
    if (!env || !env.p) return null; // not configured
    if (!eq(nu(username), nu(env.u))) return { ok: false, why: 'user name does not match the Hostinger variable' };
    const good = pws.some((p) => eq(p, String(env.p)) || eq(p, unq(env.p)));
    return { ok: good, why: good ? '' : 'password does not match the Hostinger variable' };
  }
  async function doLogin(role, req, res) {
    try {
      await ready;
      if (!PANEL_KEYS.has(role) || role === 'admin') return res.status(400).json({ error: 'Unknown panel.' });
      let fresh = true;
      try { await refresh(); } catch (e) { fresh = false; }
      if (!fresh && !state.loaded) return res.status(503).json({ error: 'डेटाबेस अभी जवाब नहीं दे रहा। कृपया 10 सेकंड बाद दोबारा कोशिश करें। (आपका यूज़रनेम-पासवर्ड गलत नहीं माना गया है)' });
      if (!isEnabled(role)) { await logActivity(role, clip(req.body && req.body.username, 80), 'Login blocked · panel disabled by Master Admin', '', req, 403); return res.status(403).json({ error: 'यह पैनल अभी मास्टर एडमिन ने बंद (disable) किया हुआ है। / This panel is disabled by the Master Admin.', panelDisabled: true }); }
      const { username, password } = req.body || {};
      const chk = checkCreds(role, username, password);
      const ok = chk === null ? null : chk.ok;
      if (ok === null) return res.status(503).json({ error: 'इस पैनल का यूज़रनेम-पासवर्ड अभी सेट नहीं है। मास्टर एडमिन Control Center से सेट करें। / Credentials not set for this panel.' });
      if (!ok) { await logActivity(role, clip(username, 80), 'Login FAILED', chk.why, req, 401); return res.status(401).json({ error: 'Invalid username or password' }); }
      const token = crypto.randomBytes(32).toString('hex');
      sessions.set(token, { expiresAt: Date.now() + SESSION_TTL_MS, role, user: clip(username, 80) });
      await logActivity(role, clip(username, 80), 'Logged in', '', req, 200);
      return res.json({ token, role });
    } catch (e) { console.error('PANEL LOGIN ERROR', e); return res.status(500).json({ error: 'Login failed. Please try again.' }); }
  }
  app.post('/api/panel/login', authLimiter, (req, res) => doLogin(String((req.body || {}).panel || ''), req, res));
  /* old per-role endpoints now share the same checker (so DB credentials and enable/disable apply) */
  [['coordinator', '/api/coordinator/login'], ['secretary', '/api/secretary/login'], ['treasurer', '/api/treasurer/login'], ['education', '/api/education/login']].forEach(([role, p]) => app.post(p, authLimiter, (req, res) => doLogin(role, req, res)));

  /* master admin login is logged too */
  app.use('/api/admin/login', (req, res, next) => {
    if (req.method !== 'POST') return next();
    res.on('finish', () => { logActivity('admin', clip(req.body && req.body.username, 80), res.statusCode === 200 ? (res.locals && res.locals.nsf2fa ? 'Password OK · waiting for 2-step code' : 'Logged in') : 'Login FAILED', '', req, res.statusCode); });
    next();
  });

  app.get('/api/panel/status', async (req, res) => {
    try { await ready; res.set('Cache-Control', 'no-store').json({ panels: PANELS.map((p) => ({ key: p.key, name: p.name, hi: p.hi, color: p.color, enabled: isEnabled(p.key) })) }); } catch (e) { res.json({ panels: PANELS.map((p) => ({ key: p.key, name: p.name, hi: p.hi, color: p.color, enabled: true })) }); }
  });

  /* browser-side error reports (admin + site), throttled */
  const seenClient = new Map();
  app.post('/api/public/client-error', (req, res) => {
    res.json({ ok: true });
    try {
      const ip = ipOf(req), n = (seenClient.get(ip) || 0) + 1; seenClient.set(ip, n); setTimeout(() => seenClient.delete(ip), 60000).unref();
      if (n > 5) return;
      const b = req.body || {};
      logError('browser', clip(b.panel, 40), 'JS', clip(b.page, 220), 0, clip(b.message, 400) + (b.line ? ' @' + clip(b.line, 30) : ''));
    } catch (e) { /* ignore */ }
  });

  /* ---------------- control center ---------------- */
  const adminOnly = (req, res, next) => (req.userRole === 'admin' ? next() : res.status(403).json({ error: 'Only the Master Admin can use the Control Center.' }));
  const bearer = (req) => { const h = req.headers.authorization || ''; return h.startsWith('Bearer ') ? h.slice(7) : ''; };
  function controlUnlocked(req) {
    const t = clip(req.headers['x-control-token'], 80), s = t && controlSessions.get(t);
    if (s && s.exp < Date.now()) controlSessions.delete(t);
    if (!s || s.exp < Date.now() || s.admin !== bearer(req)) return false;
    return true;
  }
  const needControl = (req, res, next) => (controlUnlocked(req) ? next() : res.status(423).json({ error: 'Control Center is locked. Enter the Control Center username and password.', locked: true }));

  app.get('/api/control/status', requireAdmin, adminOnly, async (req, res) => {
    try { await ready; res.set('Cache-Control', 'no-store').json({ configured: !!(state.control && state.control.pw_hash), unlocked: controlUnlocked(req), username: state.control ? state.control.username : '' }); } catch (e) { res.status(500).json({ error: 'Could not read status.' }); }
  });
  app.post('/api/control/setup', requireAdmin, adminOnly, authLimiter, async (req, res) => {
    try {
      await ready; const b = req.body || {};
      if (!eq(String(b.adminPassword || ''), String(ADMIN_PASSWORD || ''))) return res.status(401).json({ error: 'Master Admin password is wrong.' });
      const u = clip(b.username, 80), pw = String(b.password || '');
      if (u.length < 4 || pw.length < 10) return res.status(400).json({ error: 'Username needs 4+ characters and password 10+ characters.' });
      if (state.control && state.control.pw_hash && !controlUnlocked(req)) return res.status(423).json({ error: 'Unlock the Control Center first, then change its login.', locked: true });
      const salt = crypto.randomBytes(16).toString('hex');
      await pool.query("INSERT INTO nsf_panels(key,enabled,username,pw_hash,pw_salt,updated_at,updated_by) VALUES('_control',TRUE,$1,$2,$3,NOW(),'admin') ON CONFLICT (key) DO UPDATE SET username=EXCLUDED.username,pw_hash=EXCLUDED.pw_hash,pw_salt=EXCLUDED.pw_salt,updated_at=NOW(),updated_by='admin'", [u, hashPw(pw, salt), salt]);
      await refresh(); await logActivity('admin', req.userName, 'Control Center login created / changed', '', req, 200);
      res.json({ ok: true });
    } catch (e) { console.error('CONTROL SETUP ERROR', e); res.status(500).json({ error: 'Could not save.' }); }
  });
  app.post('/api/control/login', requireAdmin, adminOnly, authLimiter, async (req, res) => {
    try {
      await ready; const c = state.control; const b = req.body || {};
      if (!c || !c.pw_hash) return res.status(409).json({ error: 'Control Center login is not set yet.', needsSetup: true });
      if (!(eq(clip(b.username, 80), c.username) && eq(hashPw(b.password || '', c.pw_salt), c.pw_hash))) { await logActivity('admin', req.userName, 'Control Center login FAILED', '', req, 401); return res.status(401).json({ error: 'Wrong Control Center username or password.' }); }
      const token = crypto.randomBytes(24).toString('hex'); controlSessions.set(token, { exp: Date.now() + CONTROL_TTL, admin: bearer(req) });
      await logActivity('admin', req.userName, 'Control Center unlocked', '', req, 200);
      res.json({ token, expiresInMin: CONTROL_TTL / 60000 });
    } catch (e) { res.status(500).json({ error: 'Login failed.' }); }
  });
  app.post('/api/control/lock', requireAdmin, adminOnly, (req, res) => { controlSessions.delete(clip(req.headers['x-control-token'], 80)); res.json({ ok: true }); });

  app.get('/api/control/panels', requireAdmin, adminOnly, needControl, async (req, res) => {
    try {
      await ready; await refresh();
      res.set('Cache-Control', 'no-store').json({ panels: PANELS.map((p) => { const r = state.panels[p.key] || {}; const env = envCreds[p.key]; return { key: p.key, name: p.name, hi: p.hi, color: p.color, locked: !!p.locked, enabled: isEnabled(p.key), credentialSource: p.key === 'admin' ? 'server' : (r.pw_hash ? 'control-center' : (env && env.p ? 'server-env' : 'not-set')), username: r.pw_hash ? r.username : '', updatedAt: r.updated_at || null, updatedBy: r.updated_by || '' }; }) });
    } catch (e) { res.status(500).json({ error: 'Could not load panels.' }); }
  });
  app.post('/api/control/panels/:key/enabled', requireAdmin, adminOnly, needControl, async (req, res) => {
    try {
      await ready; const key = String(req.params.key); if (!PANEL_KEYS.has(key) || key === 'admin') return res.status(400).json({ error: 'This panel cannot be disabled.' });
      const en = req.body && (req.body.enabled === true || req.body.enabled === 'true');
      await pool.query('INSERT INTO nsf_panels(key,enabled,updated_at,updated_by) VALUES($1,$2,NOW(),$3) ON CONFLICT (key) DO UPDATE SET enabled=EXCLUDED.enabled,updated_at=NOW(),updated_by=EXCLUDED.updated_by', [key, en, 'admin']);
      await refresh(); if (!en) killSessions(key);
      await logActivity('admin', req.userName, (en ? 'ENABLED' : 'DISABLED') + ' panel · ' + (ROLE_LABEL[key] || key), en ? '' : 'All logged-in sessions of this panel were signed out', req, 200);
      res.json({ ok: true, key, enabled: en });
    } catch (e) { console.error('PANEL TOGGLE ERROR', e); res.status(500).json({ error: 'Could not change the panel.' }); }
  });
  app.post('/api/control/panels/:key/credentials', requireAdmin, adminOnly, needControl, async (req, res) => {
    try {
      await ready; const key = String(req.params.key); if (!PANEL_KEYS.has(key) || key === 'admin') return res.status(400).json({ error: 'Not allowed for this panel.' });
      const u = clip((req.body || {}).username, 80), pw = String((req.body || {}).password || '');
      if (u.length < 4 || pw.length < 8) return res.status(400).json({ error: 'Username needs 4+ characters and password 8+ characters.' });
      const salt = crypto.randomBytes(16).toString('hex');
      await pool.query('INSERT INTO nsf_panels(key,enabled,username,pw_hash,pw_salt,updated_at,updated_by) VALUES($1,TRUE,$2,$3,$4,NOW(),$5) ON CONFLICT (key) DO UPDATE SET username=EXCLUDED.username,pw_hash=EXCLUDED.pw_hash,pw_salt=EXCLUDED.pw_salt,updated_at=NOW(),updated_by=EXCLUDED.updated_by', [key, u, hashPw(pw, salt), salt, 'admin']);
      await refresh(); killSessions(key);
      await logActivity('admin', req.userName, 'Login changed for panel · ' + (ROLE_LABEL[key] || key), 'username: ' + u, req, 200);
      res.json({ ok: true });
    } catch (e) { res.status(500).json({ error: 'Could not save the login.' }); }
  });

  function logQuery(table, req) {
    const q = req.query || {}; const where = [], vals = [];
    const add = (sql, v) => { vals.push(v); where.push(sql.replace('?', '$' + vals.length)); };
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(q.from || ''))) add("(at AT TIME ZONE 'Asia/Kolkata')::date >= ?::date", q.from);
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(q.to || ''))) add("(at AT TIME ZONE 'Asia/Kolkata')::date <= ?::date", q.to);
    if (PANEL_KEYS.has(String(q.panel || ''))) add('panel = ?', q.panel);
    if (clip(q.q, 60)) add('(action ILIKE ? OR coalesce(detail,\'\') ILIKE ? OR coalesce(actor,\'\') ILIKE ?)'.replace(/\?/g, '?'), '%' + clip(q.q, 60).replace(/[%_]/g, '') + '%');
    return { where, vals };
  }
  async function readLog(table, cols, req, res) {
    try {
      await ready; const q = req.query || {}; const where = [], vals = [];
      const add = (sql, v) => { vals.push(v); where.push(sql.replace(/\?/g, '$' + vals.length)); };
      if (/^\d{4}-\d{2}-\d{2}$/.test(String(q.from || ''))) add("(at AT TIME ZONE 'Asia/Kolkata')::date >= ?::date", q.from);
      if (/^\d{4}-\d{2}-\d{2}$/.test(String(q.to || ''))) add("(at AT TIME ZONE 'Asia/Kolkata')::date <= ?::date", q.to);
      if (PANEL_KEYS.has(String(q.panel || ''))) add('panel = ?', q.panel);
      const term = clip(q.q, 60).replace(/[%_]/g, '');
      if (term) add(table === 'nsf_activity_log' ? "(action ILIKE ? OR coalesce(detail,'') ILIKE ? OR coalesce(actor,'') ILIKE ?)" : "(coalesce(message,'') ILIKE ? OR coalesce(path,'') ILIKE ?)", '%' + term + '%');
      const limit = Math.min(500, Math.max(1, parseInt(q.limit, 10) || 100)), offset = Math.max(0, parseInt(q.offset, 10) || 0);
      const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
      const total = (await pool.query(`SELECT COUNT(*)::int AS n FROM ${table} ${w}`, vals)).rows[0].n;
      const rows = (await pool.query(`SELECT ${cols} FROM ${table} ${w} ORDER BY at DESC, id DESC LIMIT ${limit} OFFSET ${offset}`, vals)).rows;
      res.set('Cache-Control', 'no-store').json({ total, rows });
    } catch (e) { console.error('LOG READ ERROR', e); res.status(500).json({ error: 'Could not load the log.' }); }
  }
  app.get('/api/control/logs/activity', requireAdmin, adminOnly, needControl, (req, res) => readLog('nsf_activity_log', 'id,at,panel,actor,action,detail,method,path,status,ip', req, res));
  app.get('/api/control/logs/errors', requireAdmin, adminOnly, needControl, (req, res) => readLog('nsf_error_log', 'id,at,source,panel,method,path,status,message', req, res));

  /* ---------------- shared guards ---------------- */
  const roles = (...r) => (req, res, next) => (r.includes(req.userRole) ? next() : res.status(403).json({ error: 'Not allowed for this panel.' }));
  const idOk = (req, res) => (/^\d+$/.test(String(req.params.id)) ? true : (res.status(400).json({ error: 'Invalid id.' }), false));
  const dateOrNull = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(String(d || '')) ? d : null);

  /* ---------------- Coordination: officers ---------------- */
  const coord = roles('admin', 'coordinator');
  app.get('/api/coord/officers', requireAdmin, coord, async (req, res) => { try { await ready; res.set('Cache-Control', 'no-store').json({ officers: (await pool.query('SELECT * FROM nsf_officers ORDER BY active DESC, name LIMIT 500')).rows }); } catch (e) { res.status(500).json({ error: 'Could not load officers.' }); } });
  function officerFields(b) {
    const name = clip(b.name, 90), post = clip(b.post, 80), phone = String(b.phone || '').replace(/\D/g, '').slice(-10);
    if (name.length < 2 || post.length < 2 || (phone && !/^[6-9]\d{9}$/.test(phone))) return null;
    return { name, post, phone, email: clip(b.email, 160), active: b.active !== false && b.active !== 'false' };
  }
  app.post('/api/coord/officers', requireAdmin, coord, async (req, res) => {
    try { await ready; const f = officerFields(req.body || {}); if (!f) return res.status(400).json({ error: 'Name, post and a valid 10-digit mobile are required.' }); res.status(201).json({ officer: (await pool.query('INSERT INTO nsf_officers(name,post,phone,email,active) VALUES($1,$2,$3,$4,$5) RETURNING *', [f.name, f.post, f.phone || null, f.email || null, f.active])).rows[0] }); } catch (e) { res.status(500).json({ error: 'Could not save.' }); }
  });
  app.put('/api/coord/officers/:id', requireAdmin, coord, async (req, res) => {
    try { await ready; if (!idOk(req, res)) return; const f = officerFields(req.body || {}); if (!f) return res.status(400).json({ error: 'Name, post and a valid 10-digit mobile are required.' }); const r = await pool.query('UPDATE nsf_officers SET name=$2,post=$3,phone=$4,email=$5,active=$6 WHERE id=$1 RETURNING *', [req.params.id, f.name, f.post, f.phone || null, f.email || null, f.active]); if (!r.rows.length) return res.status(404).json({ error: 'Not found.' }); res.json({ officer: r.rows[0] }); } catch (e) { res.status(500).json({ error: 'Could not update.' }); }
  });
  app.delete('/api/coord/officers/:id', requireAdmin, coord, async (req, res) => { try { await ready; if (!idOk(req, res)) return; await pool.query('DELETE FROM nsf_officers WHERE id=$1', [req.params.id]); res.json({ ok: true }); } catch (e) { res.status(500).json({ error: 'Could not delete.' }); } });

  /* ---------------- Coordination: tasks ---------------- */
  const TASK_STATUS = ['todo', 'progress', 'review', 'done'], PRIO = ['low', 'medium', 'high'];
  function taskFields(b, partial) {
    const f = {};
    if (!partial || b.title !== undefined) { f.title = clip(b.title, 200); if (f.title.length < 3) return null; }
    if (!partial || b.department !== undefined) f.department = clip(b.department, 80);
    if (!partial || b.owner !== undefined) f.owner = clip(b.owner, 90);
    if (!partial || b.priority !== undefined) { f.priority = PRIO.includes(b.priority) ? b.priority : 'medium'; }
    if (!partial || b.status !== undefined) { f.status = TASK_STATUS.includes(b.status) ? b.status : 'todo'; }
    if (!partial || b.dueDate !== undefined) f.due_date = dateOrNull(b.dueDate);
    if (!partial || b.notes !== undefined) f.notes = String(b.notes || '').slice(0, 3000);
    return f;
  }
  app.get('/api/coord/tasks', requireAdmin, coord, async (req, res) => { try { await ready; res.set('Cache-Control', 'no-store').json({ tasks: (await pool.query("SELECT id,title,department,owner,priority,status,to_char(due_date,'YYYY-MM-DD') AS due_date,notes,created_by,created_at,updated_at,completed_at, (due_date IS NOT NULL AND due_date < (NOW() AT TIME ZONE 'Asia/Kolkata')::date AND status <> 'done') AS overdue FROM nsf_coord_tasks ORDER BY (status='done'), due_date NULLS LAST, id DESC LIMIT 800")).rows }); } catch (e) { res.status(500).json({ error: 'Could not load tasks.' }); } });
  app.post('/api/coord/tasks', requireAdmin, coord, async (req, res) => {
    try { await ready; const f = taskFields(req.body || {}, false); if (!f) return res.status(400).json({ error: 'Task title (3+ characters) is required.' }); const r = await pool.query('INSERT INTO nsf_coord_tasks(title,department,owner,priority,status,due_date,notes,created_by,completed_at) VALUES($1::text,$2::text,$3::text,$4::text,$5::text,$6::date,$7::text,$8::text,CASE WHEN $9::boolean THEN NOW() END) RETURNING *', [f.title, f.department || null, f.owner || null, f.priority, f.status, f.due_date, f.notes || null, String(req.userName || req.userRole || '').slice(0, 80), f.status === 'done']); res.status(201).json({ task: r.rows[0] }); } catch (e) { console.error('TASK CREATE', e); res.status(500).json({ error: 'Could not save the task. (' + String((e && (e.code ? e.code + ' ' : '') + (e && e.message)) || 'unknown').slice(0, 140) + ')' }); }
  });
  app.put('/api/coord/tasks/:id', requireAdmin, coord, async (req, res) => {
    try {
      await ready; if (!idOk(req, res)) return; const f = taskFields(req.body || {}, true); if (!f || !Object.keys(f).length) return res.status(400).json({ error: 'Nothing valid to update.' });
      const sets = [], vals = [req.params.id]; Object.entries(f).forEach(([k, v]) => { vals.push(v); sets.push(`${k}=$${vals.length}`); });
      if (f.status) sets.push(f.status === 'done' ? 'completed_at=COALESCE(completed_at,NOW())' : 'completed_at=NULL');
      sets.push('updated_at=NOW()');
      const r = await pool.query(`UPDATE nsf_coord_tasks SET ${sets.join(',')} WHERE id=$1 RETURNING *`, vals); if (!r.rows.length) return res.status(404).json({ error: 'Not found.' }); res.json({ task: r.rows[0] });
    } catch (e) { console.error('TASK UPDATE', e); res.status(500).json({ error: 'Could not update the task.' }); }
  });
  app.delete('/api/coord/tasks/:id', requireAdmin, coord, async (req, res) => { try { await ready; if (!idOk(req, res)) return; await pool.query('DELETE FROM nsf_coord_tasks WHERE id=$1', [req.params.id]); res.json({ ok: true }); } catch (e) { res.status(500).json({ error: 'Could not delete.' }); } });

  /* ---------------- reports received from officers ---------------- */
  app.get('/api/coord/reports', requireAdmin, coord, async (req, res) => {
    try { await ready; const t = ['daily', 'weekly', 'other'].includes(String(req.query.type)) ? req.query.type : null; res.set('Cache-Control', 'no-store').json({ reports: (await pool.query("SELECT id,officer_name,officer_post,report_type,to_char(report_date,'YYYY-MM-DD') AS report_date,summary,source,created_by,created_at FROM nsf_coord_reports " + (t ? 'WHERE report_type=$1 ' : '') + 'ORDER BY report_date DESC, id DESC LIMIT 300', t ? [t] : [])).rows }); } catch (e) { res.status(500).json({ error: 'Could not load reports.' }); }
  });
  app.post('/api/coord/reports', requireAdmin, roles('admin', 'coordinator', 'secretary', 'education'), async (req, res) => {
    try {
      await ready; const b = req.body || {}; const own = req.userRole !== 'admin' && req.userRole !== 'coordinator';
      const name = own ? ROLE_LABEL[req.userRole] : clip(b.officerName, 90), post = own ? ROLE_LABEL[req.userRole] + ' panel' : clip(b.officerPost, 80);
      const type = ['daily', 'weekly', 'other'].includes(b.reportType) ? b.reportType : 'daily', date = dateOrNull(b.reportDate) || new Date().toISOString().slice(0, 10), summary = String(b.summary || '').trim().slice(0, 6000);
      const source = (b.source === 'generated' && !own) ? 'generated' : 'received';
      if (name.length < 2 || summary.length < 10) return res.status(400).json({ error: 'Officer name and a report (10+ characters) are required.' });
      const r = await pool.query('INSERT INTO nsf_coord_reports(officer_name,officer_post,report_type,report_date,summary,source,created_by) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *', [name, post || null, type, date, summary, source, req.userName || req.userRole]);
      res.status(201).json({ report: r.rows[0] });
    } catch (e) { console.error('REPORT SAVE', e); res.status(500).json({ error: 'Could not save the report.' }); }
  });
  app.delete('/api/coord/reports/:id', requireAdmin, coord, async (req, res) => { try { await ready; if (!idOk(req, res)) return; await pool.query('DELETE FROM nsf_coord_reports WHERE id=$1', [req.params.id]); res.json({ ok: true }); } catch (e) { res.status(500).json({ error: 'Could not delete.' }); } });

  /* ---------------- summary + daily / weekly progress report ---------------- */
  app.get('/api/coord/summary', requireAdmin, coord, async (req, res) => {
    try {
      await ready; const q = (s, v) => pool.query(s, v || []);
      const [st, od, wk, lb, rp, ac, dept] = await Promise.all([
        q("SELECT status,COUNT(*)::int AS n FROM nsf_coord_tasks GROUP BY status"),
        q("SELECT COUNT(*)::int AS n FROM nsf_coord_tasks WHERE status<>'done' AND due_date < (NOW() AT TIME ZONE 'Asia/Kolkata')::date"),
        q("SELECT COUNT(*)::int AS n FROM nsf_coord_tasks WHERE status<>'done' AND due_date BETWEEN (NOW() AT TIME ZONE 'Asia/Kolkata')::date AND (NOW() AT TIME ZONE 'Asia/Kolkata')::date + 7"),
        q("SELECT COALESCE(NULLIF(owner,''),'—') AS owner, COUNT(*) FILTER (WHERE status='done')::int AS done, COUNT(*)::int AS total FROM nsf_coord_tasks GROUP BY 1 ORDER BY done DESC, total DESC LIMIT 6"),
        q("SELECT COUNT(*)::int AS n FROM nsf_coord_reports WHERE created_at > NOW() - INTERVAL '7 days'"),
        q("SELECT COUNT(*)::int AS n FROM nsf_activity_log WHERE at > NOW() - INTERVAL '7 days' AND panel IS NOT NULL"),
        q("SELECT COALESCE(NULLIF(department,''),'—') AS department, COUNT(*)::int AS n FROM nsf_coord_tasks WHERE status<>'done' GROUP BY 1 ORDER BY n DESC LIMIT 6")
      ]);
      const by = { todo: 0, progress: 0, review: 0, done: 0 }; st.rows.forEach((x) => { by[x.status] = x.n; });
      res.set('Cache-Control', 'no-store').json({ byStatus: by, total: Object.values(by).reduce((a, b) => a + b, 0), overdue: od.rows[0].n, dueThisWeek: wk.rows[0].n, leaderboard: lb.rows, reportsWeek: rp.rows[0].n, activityWeek: ac.rows[0].n, departments: dept.rows });
    } catch (e) { console.error('COORD SUMMARY', e); res.status(500).json({ error: 'Could not load the summary.' }); }
  });
  app.get('/api/coord/progress-report', requireAdmin, coord, async (req, res) => {
    try {
      await ready; const weekly = String(req.query.period) === 'weekly', days = weekly ? 7 : 1;
      const since = `(NOW() AT TIME ZONE 'Asia/Kolkata')::date - ${days - 1}`;
      const tz = "(%s AT TIME ZONE 'Asia/Kolkata')::date >= " + since;
      const [done, made, over, reps, act] = await Promise.all([
        pool.query(`SELECT title,owner,department FROM nsf_coord_tasks WHERE completed_at IS NOT NULL AND ${tz.replace('%s', 'completed_at')} ORDER BY completed_at DESC LIMIT 100`),
        pool.query(`SELECT title,owner,department,status FROM nsf_coord_tasks WHERE ${tz.replace('%s', 'created_at')} ORDER BY id DESC LIMIT 100`),
        pool.query("SELECT title,owner,department,to_char(due_date,'DD-MM-YYYY') AS due FROM nsf_coord_tasks WHERE status<>'done' AND due_date < (NOW() AT TIME ZONE 'Asia/Kolkata')::date ORDER BY due_date LIMIT 100"),
        pool.query(`SELECT officer_name,officer_post,report_type,left(summary,200) AS summary FROM nsf_coord_reports WHERE source='received' AND ${tz.replace('%s', 'created_at')} ORDER BY id DESC LIMIT 100`),
        pool.query(`SELECT COALESCE(panel,'—') AS panel, COUNT(*)::int AS n FROM nsf_activity_log WHERE ${tz.replace('%s', 'at')} AND action NOT LIKE 'Login%' GROUP BY 1 ORDER BY n DESC`)
      ]);
      res.set('Cache-Control', 'no-store').json({ period: weekly ? 'weekly' : 'daily', days, completed: done.rows, created: made.rows, overdue: over.rows, reports: reps.rows, activity: act.rows });
    } catch (e) { console.error('PROGRESS REPORT', e); res.status(500).json({ error: 'Could not build the report.' }); }
  });

  /* ---------------- Education ---------------- */
  const edu = roles('admin', 'education');
  const KIND = ['class', 'workshop', 'scholarship', 'camp', 'other'], PST = ['planned', 'running', 'completed'];
  function progFields(b) {
    const title = clip(b.title, 160); if (title.length < 3) return null;
    return { title, kind: KIND.includes(b.kind) ? b.kind : 'class', location: clip(b.location, 120), schedule: clip(b.schedule, 160), start: dateOrNull(b.startDate), seats: Math.max(0, Math.min(100000, parseInt(b.seats, 10) || 0)), enrolled: Math.max(0, Math.min(100000, parseInt(b.enrolled, 10) || 0)), status: PST.includes(b.status) ? b.status : 'planned', notes: String(b.notes || '').slice(0, 3000) };
  }
  app.get('/api/edu/programs', requireAdmin, edu, async (req, res) => { try { await ready; res.set('Cache-Control', 'no-store').json({ programs: (await pool.query("SELECT id,title,kind,location,schedule_text,to_char(start_date,'YYYY-MM-DD') AS start_date,seats,enrolled,status,notes FROM nsf_edu_programs ORDER BY (status='completed'), start_date NULLS LAST, id DESC LIMIT 300")).rows }); } catch (e) { res.status(500).json({ error: 'Could not load programs.' }); } });
  app.post('/api/edu/programs', requireAdmin, edu, async (req, res) => { try { await ready; const f = progFields(req.body || {}); if (!f) return res.status(400).json({ error: 'Program title (3+ characters) is required.' }); res.status(201).json({ program: (await pool.query('INSERT INTO nsf_edu_programs(title,kind,location,schedule_text,start_date,seats,enrolled,status,notes) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *', [f.title, f.kind, f.location || null, f.schedule || null, f.start, f.seats, f.enrolled, f.status, f.notes || null])).rows[0] }); } catch (e) { res.status(500).json({ error: 'Could not save.' }); } });
  app.put('/api/edu/programs/:id', requireAdmin, edu, async (req, res) => { try { await ready; if (!idOk(req, res)) return; const f = progFields(req.body || {}); if (!f) return res.status(400).json({ error: 'Program title (3+ characters) is required.' }); const r = await pool.query('UPDATE nsf_edu_programs SET title=$2,kind=$3,location=$4,schedule_text=$5,start_date=$6,seats=$7,enrolled=$8,status=$9,notes=$10 WHERE id=$1 RETURNING *', [req.params.id, f.title, f.kind, f.location || null, f.schedule || null, f.start, f.seats, f.enrolled, f.status, f.notes || null]); if (!r.rows.length) return res.status(404).json({ error: 'Not found.' }); res.json({ program: r.rows[0] }); } catch (e) { res.status(500).json({ error: 'Could not update.' }); } });
  app.delete('/api/edu/programs/:id', requireAdmin, edu, async (req, res) => { try { await ready; if (!idOk(req, res)) return; await pool.query('DELETE FROM nsf_edu_programs WHERE id=$1', [req.params.id]); res.json({ ok: true }); } catch (e) { res.status(500).json({ error: 'Could not delete.' }); } });
  app.get('/api/edu/summary', requireAdmin, edu, async (req, res) => {
    try {
      await ready; const safe = async (s) => { try { return (await pool.query(s)).rows; } catch (e) { return []; } };
      // read the small side table (no photos) when it is ready; much faster than scanning internships
      const T = (global.nsfSidecar && global.nsfSidecar.internship) ? 'nsf_internship_list_cache' : 'internships';
      const [apps, recent, progs, certs] = await Promise.all([
        safe("SELECT lower(coalesce(data->>'status','pending')) AS status, COUNT(*)::int AS n FROM internships GROUP BY 1".replace('FROM internships','FROM ' + T)),
        safe("SELECT id, data->>'studentName' AS name, data->>'collegeName' AS college, lower(coalesce(data->>'status','pending')) AS status, created_at FROM " + T + " ORDER BY created_at DESC LIMIT 6"),
        safe('SELECT status, COUNT(*)::int AS n, COALESCE(SUM(seats),0)::int AS seats, COALESCE(SUM(enrolled),0)::int AS enrolled FROM nsf_edu_programs GROUP BY status'),
        safe("SELECT COUNT(*)::int AS n FROM " + T + " WHERE lower(coalesce(data->>'status',''))='issued'")
      ]);
      res.set('Cache-Control', 'no-store').json({ applications: apps, recent, programs: progs, issued: certs[0] ? certs[0].n : 0 });
    } catch (e) { res.status(500).json({ error: 'Could not load the summary.' }); }
  });

  global.nsfPanels = { isEnabled, afterRequest, logActivity, logError, PANELS, refresh };
  global.nsfErrorMW = errorMiddleware;
  return { ready };
};
