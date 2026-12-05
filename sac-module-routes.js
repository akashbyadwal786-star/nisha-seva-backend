'use strict';
/* =========================================================
   AK-SAC MODULE  (Akash Smart Administration & Certificate Module)
   Backend routes for the Secretary / Admin panel.

   - Reads the EXISTING `members` table. Member rows are never copied.
   - Adds only 3 small tables: documents, settings, member flags.
   - Every /api/sac/* route needs the existing admin session
     (requireAdmin) and then allows only the admin + secretary roles.
   - Public: only the QR verification page/API (limited fields).
   ========================================================= */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const rateLimit = require('express-rate-limit');

const ORG = {
  name: 'Nisha Seva Foundation',
  cin: 'U96091RJ2025NPL108344',
  regNo: 'RJ/2025/0878005',
  phone: '7568660017',
  email: 'Nishasevafoundation@gmail.com',
  address: 'Plot No. 4-5, Vinayak Vihar Colony, Near Boys Hostel, Jamwaramgarh, Jaipur - 303109',
  pan: 'AAKCN9842J',
  urn80g: 'AAKCN9842JF20251', date80g: '19-11-2025',
  urn12a: 'AAKCN9842JE20251', date12a: '19-11-2025',
  ay: 'AY 2026-27 to AY 2028-29', apStatus: 'Provisional'
};

const DOC_TYPES = {
  id_card: { label: 'Member ID Card', code: 'ID' },
  appointment: { label: 'Appointment Letter', code: 'APT' },
  certificate: { label: 'Membership Certificate', code: 'CERT' },
  receipt: { label: 'Membership Receipt', code: 'RCT' }
};
const PAYMENT_MODES = ['UPI', 'Cash', 'Bank Transfer', 'Cheque', 'Card', 'Online'];
const ASSET_FILES = new Set(['letterpad.jpg', 'logo-mark.png', 'seal.png', 'sign.png']);

/* ---------- small helpers ---------- */
const clean = (v, max = 200) =>
  String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

function pick(d, keys) {
  for (const k of keys) {
    const v = d[k];
    if (v !== undefined && v !== null && typeof v !== 'object' && String(v).trim() !== '') return v;
  }
  return '';
}

function toISODate(v) {
  if (!v) return '';
  const s = String(v).trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = /^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/.exec(s);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  if (/^\d{4}$/.test(s)) return '';
  const t = Date.parse(s);
  if (!Number.isNaN(t) && /\d/.test(s) && s.length >= 8) return new Date(t).toISOString().slice(0, 10);
  return '';
}

function addOneYear(iso) {
  if (!iso) return '';
  const [y, mo, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y + 1, mo - 1, d));
  return dt.toISOString().slice(0, 10);
}

const todayISO = () => new Date().toISOString().slice(0, 10);

function memberPhoto(d) {
  const keys = ['nsfPhoto', 'photoUrl', 'photo', 'photoDataUrl', 'studentPhoto', 'profilePhoto', 'profileImage',
    'passportPhoto', 'uploadedPhoto', 'imageUrl', 'image', 'picture'];
  let v = '';
  for (const k of keys) {
    const x = d[k];
    if (typeof x === 'string' && x.trim()) { v = x.trim(); break; }
    if (x && typeof x === 'object') {
      const y = x.dataUrl || x.dataURL || x.url || x.src || x.publicUrl;
      if (typeof y === 'string' && y.trim()) { v = y.trim(); break; }
    }
  }
  if (/^data:image\/(?:png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/i.test(v) || /^https:\/\/\S+$/i.test(v)) return v;
  return '';
}

const OK_STATUS = new Set(['approved', 'active', 'verified', 'confirmed', 'accepted', 'member', 'registered']);
const PENDING_STATUS = new Set(['pending', 'pending_approval', 'new', 'submitted', 'under_review', 'review', 'applied', 'awaiting']);
const BAD_STATUS = new Set(['rejected', 'revoked', 'cancelled', 'canceled', 'blocked', 'suspended', 'expired', 'deleted', 'declined']);
const INACTIVE_STATUS = new Set(['inactive', 'disabled', 'suspended', 'expired', 'blocked', 'revoked', 'cancelled', 'canceled', 'deleted']);
const PAID_WORDS = new Set(['paid', 'success', 'successful', 'completed', 'received', 'captured', 'verified']);
const norm = (s) => String(s || '').trim().toLowerCase().replace(/[\s-]+/g, '_');

function deriveApproval(statusRaw) {
  const s = norm(statusRaw);
  if (!s) return 'registered';          // old/public records that carry no status field
  if (OK_STATUS.has(s)) return 'approved';
  if (PENDING_STATUS.has(s)) return 'pending';
  if (BAD_STATUS.has(s)) return 'rejected';
  return 'pending';                     // unknown wording: be careful, treat as not approved
}

function defaultValidity(m) {
  if (m.validUntil) return m.validUntil;
  if (/life/i.test(m.plan)) return 'Lifetime';
  return addOneYear(m.joined);
}

function normalizeMember(row, flag) {
  const d = row.data && typeof row.data === 'object' ? row.data : {};
  const id = Number(row.id);
  const statusRaw = clean(pick(d, ['status', 'membershipStatus', 'approvalStatus']), 40);
  const approval = (flag && flag.approval) || deriveApproval(statusRaw);
  const activeDerived = !INACTIVE_STATUS.has(norm(statusRaw)) && d.active !== false && d.isActive !== false;
  const active = flag && typeof flag.active === 'boolean' ? flag.active : activeDerived;

  const payRaw = norm(pick(d, ['paymentStatus', 'payment_status', 'paidStatus']));
  const amount = Number(String(pick(d, ['amount', 'amountPaid', 'membershipFee', 'fee', 'paymentAmount', 'paidAmount'])).replace(/[^0-9.]/g, '')) || 0;
  const paid = d.paid === true || PAID_WORDS.has(payRaw);
  const payStatus = paid ? 'Paid' : (payRaw ? payRaw.charAt(0).toUpperCase() + payRaw.slice(1).replace(/_/g, ' ') : (amount > 0 ? 'Unverified' : 'Not recorded'));

  const joined = toISODate(pick(d, ['approvedAt', 'joinedAt', 'joinDate', 'membershipDate', 'registrationDate', 'submittedAt', 'createdAt'])) || toISODate(row.created_at);
  const vRaw = pick(d, ['validUntil', 'validTill', 'validity', 'expiryDate', 'expiresOn']);
  const validUntil = toISODate(vRaw) || clean(vRaw, 40);
  const mobileDigits = String(pick(d, ['phone', 'mobile', 'mobileNumber'])).replace(/\D/g, '');

  const m = {
    id,
    regNo: clean(pick(d, ['memberId', 'membershipId', 'registrationId', 'registrationNo', 'registrationNumber', 'regNo']) || `NSF-MEM-${String(id).padStart(6, '0')}`, 40),
    name: clean(pick(d, ['name', 'fullName', 'memberName', 'applicantName']), 140) || 'Unnamed member',
    mobile: mobileDigits.slice(-10),
    email: clean(String(pick(d, ['email', 'gmail'])).toLowerCase(), 180),
    plan: clean(pick(d, ['membershipPlan', 'membershipType', 'plan', 'membership', 'memberType', 'category']), 80) || 'General Member',
    role: clean(pick(d, ['role', 'memberRole', 'position']), 60) || 'Member',
    designation: clean(pick(d, ['designation', 'post', 'role', 'position']), 120),
    approval,
    statusRaw,
    active,
    payment: {
      status: payStatus,
      paid,
      amount,
      mode: clean(pick(d, ['paymentMode', 'paymentMethod', 'mode']), 30),
      txn: clean(pick(d, ['transactionId', 'paymentId', 'txnId', 'utr', 'paymentReference', 'cf_payment_id']), 80),
      paidOn: toISODate(pick(d, ['paymentDate', 'paidAt', 'paymentTime', 'paidOn']))
    },
    blood: clean(pick(d, ['bloodGroup', 'blood']), 6),
    dob: toISODate(pick(d, ['dob', 'dateOfBirth', 'birthDate'])),
    area: clean(pick(d, ['workingArea', 'area', 'block', 'district', 'city', 'village']), 80),
    bio: clean(pick(d, ['bio', 'shortBio', 'about', 'aboutMe', 'profile', 'description']), 400),
    joined,
    validUntil,
    referredBy: clean(pick(d, ['referredBy', 'referrer', 'referrerCode', 'referredByCode', 'refBy', 'referralUsed']), 80),
    refCode: clean(pick(d, ['referralCode', 'refCode', 'myReferralCode']), 40)
  };
  m.validity = defaultValidity(m);
  return m;
}

const SKIP_RAW_KEY = /pass|secret|token|otp|aadhaar|aadhar|pan(card|no|number)?$|account|ifsc|signature/i;
function rawFields(d) {
  const out = [];
  for (const [k, v] of Object.entries(d || {})) {
    if (SKIP_RAW_KEY.test(k)) continue;
    if (typeof v === 'string' && /^data:[^;,]+;base64,/i.test(v)) { out.push([k, '[file / photo stored]']); continue; }
    const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
    if (s === '' || s === 'null') continue;
    out.push([k, s.length > 160 ? s.slice(0, 160) + '…' : s]);
  }
  return out.slice(0, 60);
}

/* ---------- module ---------- */
module.exports = function registerSacRoutes(deps) {
  const { app, pool, requireAdmin, publicFormLimiter, initializeTable, publicBaseUrl, baseDir } = deps;
  const assetDir = path.join(baseDir || __dirname, 'sac-private-assets');
  const baseUrl = String(publicBaseUrl || '').replace(/\/$/, '');

  const ready = initializeTable(`
    CREATE TABLE IF NOT EXISTS nsf_sac_documents (
      id BIGSERIAL PRIMARY KEY,
      doc_type VARCHAR(24) NOT NULL,
      doc_no VARCHAR(40) NOT NULL UNIQUE,
      member_id BIGINT NOT NULL,
      member_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
      theme VARCHAR(80),
      verify_token VARCHAR(64) NOT NULL UNIQUE,
      status VARCHAR(16) NOT NULL DEFAULT 'issued',
      issued_by VARCHAR(24) NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      revoked_at TIMESTAMPTZ
    );
    CREATE INDEX IF NOT EXISTS nsf_sac_documents_member_idx ON nsf_sac_documents(member_id, created_at DESC);
    CREATE TABLE IF NOT EXISTS nsf_sac_free_docs (
      id BIGSERIAL PRIMARY KEY,
      doc_type VARCHAR(24) NOT NULL,
      doc_no VARCHAR(40) NOT NULL UNIQUE,
      snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
      theme VARCHAR(80),
      verify_token VARCHAR(64) NOT NULL UNIQUE,
      status VARCHAR(16) NOT NULL DEFAULT 'issued',
      issued_by VARCHAR(24) NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      revoked_at TIMESTAMPTZ
    );
    CREATE INDEX IF NOT EXISTS nsf_sac_free_docs_type_idx ON nsf_sac_free_docs(doc_type, created_at DESC);
    CREATE TABLE IF NOT EXISTS nsf_sac_settings (
      key VARCHAR(60) PRIMARY KEY,
      value JSONB NOT NULL DEFAULT '{}'::jsonb,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS nsf_sac_member_flags (
      member_id BIGINT PRIMARY KEY,
      approval VARCHAR(16),
      active BOOLEAN,
      updated_by VARCHAR(24) NOT NULL DEFAULT 'admin',
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `, 'SAC MODULE');
  ready.catch(() => {}); // already logged by initializeTable; avoids an unhandled rejection at startup

  const staff = (req, res, next) => (req.userRole === 'admin' || req.userRole === 'secretary')
    ? next() : res.status(403).json({ error: 'Forbidden' });
  const staffOrCoord = (req, res, next) => (req.userRole === 'admin' || req.userRole === 'secretary' || req.userRole === 'coordinator')
    ? next() : res.status(403).json({ error: 'Forbidden' });
  const adminOnly = (req, res, next) => req.userRole === 'admin'
    ? next() : res.status(403).json({ error: 'Only Admin/President can do this.' });

  const writeLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, limit: 200, standardHeaders: 'draft-8', legacyHeaders: false,
    message: { error: 'Too many requests. Please wait a few minutes and try again.' }
  });

  async function audit(req, action, data) {
    try {
      await pool.query(
        `INSERT INTO nsf_secretary_records(category,data,status,created_by) VALUES('sac_audit',$1::jsonb,'logged',$2)`,
        [JSON.stringify({ action, ...data, at: new Date().toISOString() }), req.userRole || 'secretary']
      );
    } catch (e) { console.error('SAC AUDIT ERROR:', e.message || e); }
  }

  async function loadMemberRows() {
    // Same photo-stripping projection the admin list already uses, so list calls stay light.
    const r = await pool.query(
      `SELECT id, created_at,
         COALESCE((SELECT jsonb_object_agg(k, v)
           FROM jsonb_each(data) AS e(k, v)
           WHERE NOT (jsonb_typeof(v) = 'string' AND (v #>> '{}') LIKE 'data:%;base64,%')), '{}'::jsonb) AS data
       FROM members ORDER BY id DESC LIMIT 5000`
    );
    return r.rows;
  }
  async function loadFlags() {
    const r = await pool.query('SELECT member_id, approval, active FROM nsf_sac_member_flags');
    const map = new Map();
    r.rows.forEach((x) => map.set(Number(x.member_id), { approval: x.approval, active: x.active }));
    return map;
  }
  const docView = (r) => ({
    id: Number(r.id),
    type: r.doc_type,
    typeLabel: (DOC_TYPES[r.doc_type] || {}).label || r.doc_type,
    docNo: r.doc_no,
    memberId: Number(r.member_id),
    token: r.verify_token,
    verifyUrl: `${baseUrl}/sac-verify/${r.verify_token}`,
    status: r.status,
    issuedBy: r.issued_by,
    theme: r.theme || '',
    issuedAt: r.created_at,
    revokedAt: r.revoked_at || null,
    snapshot: r.member_snapshot || {}
  });

  /* ---------- settings ---------- */
  app.get('/api/sac/settings', requireAdmin, staff, async (req, res) => {
    try {
      await ready;
      const r = await pool.query(`SELECT value FROM nsf_sac_settings WHERE key='theme'`);
      const theme = (r.rows[0] && r.rows[0].value) || {};
      res.set('Cache-Control', 'private, no-store');
      res.json({ org: ORG, role: req.userRole, theme: { id: Number(theme.id) || 9, custom: theme.custom || null }, paymentModes: PAYMENT_MODES });
    } catch (e) { console.error('SAC SETTINGS GET:', e); res.status(500).json({ error: 'Settings could not be loaded.' }); }
  });

  app.put('/api/sac/settings', requireAdmin, staff, writeLimiter, async (req, res) => {
    try {
      await ready;
      const b = req.body || {};
      const id = Number(b.themeId);
      if (!Number.isInteger(id) || id < 1 || id > 10) return res.status(400).json({ error: 'Invalid theme.' });
      let custom = null;
      if (b.custom && typeof b.custom === 'object') {
        custom = {};
        for (const k of ['p', 's', 'a', 't']) {
          const c = String(b.custom[k] || '');
          if (!/^#[0-9a-fA-F]{6}$/.test(c)) return res.status(400).json({ error: 'Custom colours must look like #1a2b3c.' });
          custom[k] = c.toLowerCase();
        }
      }
      await pool.query(
        `INSERT INTO nsf_sac_settings(key,value) VALUES('theme',$1::jsonb)
         ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_at=NOW()`,
        [JSON.stringify({ id, custom })]
      );
      res.json({ ok: true });
    } catch (e) { console.error('SAC SETTINGS PUT:', e); res.status(500).json({ error: 'Settings could not be saved.' }); }
  });

  /* ---------- members ---------- */
  app.get('/api/sac/members', requireAdmin, staff, async (req, res) => {
    try {
      await ready;
      const [rows, flags] = await Promise.all([loadMemberRows(), loadFlags()]);
      let list = rows.map((r) => normalizeMember(r, flags.get(Number(r.id))));

      const facets = {
        plans: [...new Set(list.map((m) => m.plan))].sort(),
        roles: [...new Set(list.map((m) => m.role))].sort()
      };
      const counts = { all: list.length, approved: 0, registered: 0, pending: 0, rejected: 0 };
      list.forEach((m) => { counts[m.approval] = (counts[m.approval] || 0) + 1; });

      const q = clean(req.query.q, 80).toLowerCase();
      const qDigits = q.replace(/\D/g, '');
      if (q) {
        list = list.filter((m) =>
          m.name.toLowerCase().includes(q) || m.regNo.toLowerCase().includes(q) ||
          m.email.includes(q) || (qDigits.length >= 3 && m.mobile.includes(qDigits)));
      }
      const approval = clean(req.query.approval, 20).toLowerCase();
      if (approval) list = list.filter((m) => m.approval === approval);
      const plan = clean(req.query.plan, 80);
      if (plan) list = list.filter((m) => m.plan === plan);
      const role = clean(req.query.role, 60);
      if (role) list = list.filter((m) => m.role === role);
      const active = clean(req.query.active, 10).toLowerCase();
      if (active === 'active') list = list.filter((m) => m.active);
      if (active === 'inactive') list = list.filter((m) => !m.active);
      const pay = clean(req.query.pay, 10).toLowerCase();
      if (pay === 'paid') list = list.filter((m) => m.payment.paid);
      if (pay === 'unpaid') list = list.filter((m) => !m.payment.paid);

      const limit = Math.min(50, Math.max(5, Number.parseInt(req.query.limit || '10', 10) || 10));
      const total = list.length;
      const pages = Math.max(1, Math.ceil(total / limit));
      const page = Math.min(pages, Math.max(1, Number.parseInt(req.query.page || '1', 10) || 1));
      res.set('Cache-Control', 'private, no-store');
      res.json({ total, page, pages, limit, counts, facets, members: list.slice((page - 1) * limit, page * limit) });
    } catch (e) { console.error('SAC MEMBERS LIST:', e); res.status(500).json({ error: 'Members could not be loaded.' }); }
  });

  app.get('/api/sac/members/:id', requireAdmin, staff, async (req, res) => {
    try {
      await ready;
      const id = Number(req.params.id);
      if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: 'Invalid member ID.' });
      const found = await pool.query('SELECT id, data, created_at FROM members WHERE id=$1 LIMIT 1', [id]);
      if (!found.rows.length) return res.status(404).json({ error: 'Member not found.' });
      const flag = await pool.query('SELECT approval, active FROM nsf_sac_member_flags WHERE member_id=$1', [id]);
      const m = normalizeMember(found.rows[0], flag.rows[0]);
      const d = found.rows[0].data || {};

      // Referral tree: only needs the light projection.
      const [rows, flags] = await Promise.all([loadMemberRows(), loadFlags()]);
      const all = rows.map((r) => normalizeMember(r, flags.get(Number(r.id))));
      const keys = new Set([m.regNo, m.refCode, String(m.id), m.mobile].filter(Boolean).map((x) => x.toLowerCase()));
      const downline = all.filter((x) => x.id !== m.id && x.referredBy && keys.has(x.referredBy.toLowerCase()))
        .slice(0, 100).map((x) => ({ id: x.id, name: x.name, regNo: x.regNo }));
      const ref = m.referredBy
        ? all.find((x) => x.id !== m.id && [x.regNo, x.refCode, String(x.id), x.mobile].filter(Boolean).some((v) => v.toLowerCase() === m.referredBy.toLowerCase()))
        : null;

      res.set('Cache-Control', 'private, no-store');
      res.json({
        member: m,
        photo: memberPhoto(d),
        referrer: ref ? { id: ref.id, name: ref.name, regNo: ref.regNo } : null,
        downline,
        fields: rawFields(d)
      });
    } catch (e) { console.error('SAC MEMBER GET:', e); res.status(500).json({ error: 'Member could not be loaded.' }); }
  });

  // Admin only: edit a small, validated set of fields (merged into the existing record).
  app.patch('/api/sac/members/:id', requireAdmin, adminOnly, writeLimiter, async (req, res) => {
    try {
      await ready;
      const id = Number(req.params.id);
      if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: 'Invalid member ID.' });
      const b = req.body || {};
      const patch = {};
      const setText = (key, max) => { if (b[key] !== undefined) patch[key] = clean(b[key], max); };
      setText('name', 140); setText('designation', 120); setText('bloodGroup', 6);
      setText('workingArea', 80); setText('membershipType', 80);
      if (b.phone !== undefined) {
        const p = String(b.phone).replace(/\D/g, '').slice(-10);
        if (p && p.length !== 10) return res.status(400).json({ error: 'Mobile number must have 10 digits.' });
        patch.phone = p;
      }
      if (b.email !== undefined) {
        const e = clean(b.email, 180).toLowerCase();
        if (e && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return res.status(400).json({ error: 'Email address is invalid.' });
        patch.email = e;
      }
      if (b.dob !== undefined) {
        const x = b.dob === '' ? '' : toISODate(b.dob);
        if (b.dob !== '' && !x) return res.status(400).json({ error: 'Date of birth is invalid.' });
        patch.dob = x;
      }
      if (b.validUntil !== undefined) {
        const raw = clean(b.validUntil, 40);
        patch.validUntil = toISODate(raw) || raw;
      }
      if (b.photo !== undefined) {
        const ph = String(b.photo || '');
        if (!/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(ph) || ph.length > 600000) {
          return res.status(400).json({ error: 'Photo must be a JPG, PNG or WebP image (under about 400 KB).' });
        }
        patch.nsfPhoto = ph; // stored under its own key so an existing photo field is never overwritten
      }
      if (patch.name !== undefined && !patch.name) return res.status(400).json({ error: 'Name cannot be empty.' });
      if (!Object.keys(patch).length) return res.status(400).json({ error: 'Nothing to update.' });
      const upd = await pool.query(
        `UPDATE members SET data = COALESCE(data,'{}'::jsonb) || $2::jsonb WHERE id=$1 RETURNING id`,
        [id, JSON.stringify(patch)]
      );
      if (!upd.rows.length) return res.status(404).json({ error: 'Member not found.' });
      await audit(req, 'member_edit', { memberId: id, fields: Object.keys(patch) });
      res.json({ ok: true, updated: Object.keys(patch) });
    } catch (e) { console.error('SAC MEMBER PATCH:', e); res.status(500).json({ error: 'Member could not be updated.' }); }
  });

  // Admin only: approval / active override. The member record itself is not touched.
  app.put('/api/sac/members/:id/flags', requireAdmin, adminOnly, writeLimiter, async (req, res) => {
    try {
      await ready;
      const id = Number(req.params.id);
      if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: 'Invalid member ID.' });
      const exists = await pool.query('SELECT id FROM members WHERE id=$1 LIMIT 1', [id]);
      if (!exists.rows.length) return res.status(404).json({ error: 'Member not found.' });
      const b = req.body || {};
      const approval = b.approval === null || b.approval === undefined ? null : String(b.approval);
      if (approval !== null && !['approved', 'rejected', 'pending'].includes(approval)) return res.status(400).json({ error: 'Invalid approval value.' });
      const active = b.active === null || b.active === undefined ? null : b.active;
      if (active !== null && typeof active !== 'boolean') return res.status(400).json({ error: 'Invalid active value.' });
      await pool.query(
        `INSERT INTO nsf_sac_member_flags(member_id,approval,active,updated_by) VALUES($1,$2,$3,$4)
         ON CONFLICT (member_id) DO UPDATE SET approval=EXCLUDED.approval, active=EXCLUDED.active, updated_by=EXCLUDED.updated_by, updated_at=NOW()`,
        [id, approval, active, req.userRole]
      );
      await audit(req, 'member_flags', { memberId: id, approval, active });
      res.json({ ok: true });
    } catch (e) { console.error('SAC MEMBER FLAGS:', e); res.status(500).json({ error: 'Member status could not be saved.' }); }
  });

  /* ---------- documents ---------- */
  function sameRequest(type, snap, want) {
    if (type === 'receipt') return String(snap.reference || '') === String(want.reference || '');
    if (type === 'appointment') return snap.designation === want.designation && snap.appointmentDate === want.appointmentDate;
    return true; // one active ID card / certificate per member
  }

  app.post('/api/sac/documents', requireAdmin, staff, writeLimiter, async (req, res) => {
    let client;
    try {
      await ready;
      const b = req.body || {};
      const type = String(b.type || '');
      if (!DOC_TYPES[type]) return res.status(400).json({ error: 'Unknown document type.' });
      const memberId = Number(b.memberId);
      if (!Number.isSafeInteger(memberId) || memberId < 1) return res.status(400).json({ error: 'Choose a member first.' });

      const found = await pool.query('SELECT id, data, created_at FROM members WHERE id=$1 LIMIT 1', [memberId]);
      if (!found.rows.length) return res.status(404).json({ error: 'Member not found.' });
      const flag = await pool.query('SELECT approval, active FROM nsf_sac_member_flags WHERE member_id=$1', [memberId]);
      const m = normalizeMember(found.rows[0], flag.rows[0]);

      if (m.approval === 'pending' || m.approval === 'rejected') {
        return res.status(409).json({ code: 'NOT_APPROVED', error: `This member is "${m.approval}". Documents can be issued only for approved members.` });
      }
      if (!m.active) return res.status(409).json({ code: 'INACTIVE', error: 'This member is inactive. Ask the Admin to activate the member first.' });

      const f = b.fields && typeof b.fields === 'object' ? b.fields : {};
      const snap = {
        name: m.name, regNo: m.regNo, plan: m.plan, mobile: m.mobile,
        designation: clean(f.designation, 120) || m.designation || '',
        bloodGroup: clean(f.bloodGroup, 6) || m.blood,
        dob: toISODate(f.dob) || m.dob,
        workingArea: clean(f.workingArea, 80) || m.area,
        validity: clean(f.validity, 40) || m.validity
      };

      if (type === 'receipt') {
        const pan = clean(f.pan, 10).toUpperCase();
        snap.address = clean(f.address, 200);
        snap.pan = /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(pan) ? pan : '';
        snap.purpose = clean(f.purpose, 120) || 'Membership fee';
        snap.beneficiaries = clean(f.beneficiaries, 200);
      }

      if (type === 'appointment') {
        snap.appointmentDate = toISODate(f.appointmentDate) || todayISO();
        if (!snap.designation) return res.status(400).json({ error: 'Designation is required for an appointment letter.' });
      }
      if (type === 'id_card' && !snap.designation) snap.designation = m.plan;

      if (type === 'receipt') {
        if (m.payment.paid && m.payment.amount > 0) {
          Object.assign(snap, {
            amount: m.payment.amount, paymentMode: m.payment.mode || 'Online', reference: m.payment.txn || `MEMBER-${m.id}`,
            paidOn: m.payment.paidOn || m.joined || todayISO(), paymentStatus: 'Paid', paymentSource: 'member_record'
          });
        } else {
          const p = b.payment && typeof b.payment === 'object' ? b.payment : {};
          const amount = Number(p.amount);
          const mode = clean(p.mode, 30);
          const reference = clean(p.reference, 80);
          const note = clean(p.note, 200);
          const paidOn = toISODate(p.paidOn);
          const bad = !(amount > 0 && amount <= 10000000) || !PAYMENT_MODES.includes(mode) || reference.length < 3 ||
            note.length < 3 || !paidOn || paidOn > todayISO();
          if (bad) {
            return res.status(400).json({
              code: 'PAYMENT_REQUIRED',
              error: 'No paid record is stored for this member. Enter the verified payment (amount, mode, reference, date and who verified it).'
            });
          }
          Object.assign(snap, {
            amount: Math.round(amount * 100) / 100, paymentMode: mode, reference, paidOn, paymentStatus: 'Paid',
            paymentSource: 'secretary_entry', verifiedBy: req.userRole, verifyNote: note
          });
        }
      }

      const reissue = b.reissue === true;
      if (reissue && req.userRole !== 'admin') return res.status(403).json({ error: 'Only Admin/President can re-issue a document.' });

      client = await pool.connect();
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock($1)', [847261950]);

      const existing = await client.query(
        `SELECT id, doc_type, doc_no, member_id, member_snapshot, theme, verify_token, status, issued_by, created_at, revoked_at
           FROM nsf_sac_documents WHERE member_id=$1 AND doc_type=$2 AND status='issued' ORDER BY id DESC`,
        [memberId, type]
      );
      const match = existing.rows.find((r) => sameRequest(type, r.member_snapshot || {}, snap));
      if (match && !reissue) {
        await client.query('COMMIT');
        return res.json({ ok: true, existing: true, document: docView(match) });
      }
      if (match && reissue) {
        await client.query(`UPDATE nsf_sac_documents SET status='revoked', revoked_at=NOW() WHERE id=$1`, [match.id]);
      }

      const year = new Date().getUTCFullYear();
      const prefix = `NSF/${DOC_TYPES[type].code}/${year}/`;
      const cnt = await client.query('SELECT COUNT(*)::int AS n FROM nsf_sac_documents WHERE doc_type=$1 AND doc_no LIKE $2', [type, prefix + '%']);
      const docNo = prefix + String((cnt.rows[0].n || 0) + 1).padStart(4, '0');
      const token = crypto.randomBytes(18).toString('hex');
      const ins = await client.query(
        `INSERT INTO nsf_sac_documents(doc_type,doc_no,member_id,member_snapshot,theme,verify_token,issued_by)
         VALUES($1,$2,$3,$4::jsonb,$5,$6,$7)
         RETURNING id, doc_type, doc_no, member_id, member_snapshot, theme, verify_token, status, issued_by, created_at, revoked_at`,
        [type, docNo, memberId, JSON.stringify(snap), clean(b.theme, 80), token, req.userRole]
      );
      await client.query('COMMIT');
      await audit(req, reissue ? 'document_reissue' : 'document_issue', { type, docNo, memberId });
      res.status(201).json({ ok: true, existing: false, document: docView(ins.rows[0]) });
    } catch (e) {
      if (client) { try { await client.query('ROLLBACK'); } catch (_) {} }
      console.error('SAC DOCUMENT ISSUE:', e);
      res.status(500).json({ error: 'Document could not be issued. Nothing was saved.' });
    } finally {
      if (client) client.release();
    }
  });

  app.get('/api/sac/documents', requireAdmin, staff, async (req, res) => {
    try {
      await ready;
      const where = []; const args = [];
      const memberId = Number(req.query.memberId);
      if (Number.isSafeInteger(memberId) && memberId > 0) { args.push(memberId); where.push(`member_id=$${args.length}`); }
      const type = clean(req.query.type, 24);
      if (type && DOC_TYPES[type]) { args.push(type); where.push(`doc_type=$${args.length}`); }
      const status = clean(req.query.status, 16);
      if (status === 'issued' || status === 'revoked') { args.push(status); where.push(`status=$${args.length}`); }
      const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
      const limit = Math.min(50, Math.max(5, Number.parseInt(req.query.limit || '15', 10) || 15));
      const total = (await pool.query(`SELECT COUNT(*)::int AS n FROM nsf_sac_documents ${w}`, args)).rows[0].n;
      const pages = Math.max(1, Math.ceil(total / limit));
      const page = Math.min(pages, Math.max(1, Number.parseInt(req.query.page || '1', 10) || 1));
      const rows = await pool.query(
        `SELECT id, doc_type, doc_no, member_id, member_snapshot, theme, verify_token, status, issued_by, created_at, revoked_at
           FROM nsf_sac_documents ${w} ORDER BY id DESC LIMIT ${limit} OFFSET ${(page - 1) * limit}`, args);
      res.set('Cache-Control', 'private, no-store');
      res.json({ total, page, pages, limit, documents: rows.rows.map(docView) });
    } catch (e) { console.error('SAC DOCUMENT LIST:', e); res.status(500).json({ error: 'Document history could not be loaded.' }); }
  });

  app.post('/api/sac/documents/:id/revoke', requireAdmin, adminOnly, writeLimiter, async (req, res) => {
    try {
      await ready;
      const id = Number(req.params.id);
      if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: 'Invalid document ID.' });
      const r = await pool.query(`UPDATE nsf_sac_documents SET status='revoked', revoked_at=NOW() WHERE id=$1 AND status='issued' RETURNING id, doc_no`, [id]);
      if (!r.rows.length) return res.status(404).json({ error: 'Document not found or already revoked.' });
      await audit(req, 'document_revoke', { documentId: id, docNo: r.rows[0].doc_no });
      res.json({ ok: true });
    } catch (e) { console.error('SAC DOCUMENT REVOKE:', e); res.status(500).json({ error: 'Document could not be revoked.' }); }
  });

  /* ---------- private artwork (letterpad, logo, seal, signature) ---------- */
  app.get('/api/sac/assets/:name', requireAdmin, staffOrCoord, (req, res) => {
    const name = String(req.params.name || '');
    if (!ASSET_FILES.has(name)) return res.status(404).json({ error: 'Unknown asset.' });
    const full = path.join(assetDir, name);
    if (!fs.existsSync(full)) return res.status(404).json({ error: `Asset file missing on the server: sac-private-assets/${name}` });
    res.set('Cache-Control', 'private, max-age=3600');
    return res.sendFile(full);
  });

  /* ---------- free documents: official letters + internship certificates (not tied to a member) ---------- */
  const FREE_TYPES = {
    letter: { label: 'Official Letter', code: 'LTR', roles: ['admin', 'secretary'] },
    internship: { label: 'Internship Certificate', code: 'INT', roles: ['admin', 'secretary', 'coordinator'] }
  };
  const freeView = (r) => ({
    id: Number(r.id), type: r.doc_type, typeLabel: (FREE_TYPES[r.doc_type] || {}).label || r.doc_type,
    docNo: r.doc_no, token: r.verify_token, verifyUrl: `${baseUrl}/sac-verify/${r.verify_token}`,
    status: r.status, issuedBy: r.issued_by, theme: r.theme || '', issuedAt: r.created_at, revokedAt: r.revoked_at,
    snapshot: r.snapshot || {}
  });
  function cleanFields(f) {
    const out = {};
    Object.keys(f || {}).slice(0, 40).forEach((k) => {
      if (!/^[A-Za-z0-9_]{1,40}$/.test(k)) return;
      const long = k === 'body' || k === 'agenda' || k === 'work' || k === 'strengths' || k === 'cc';
      let v = String(f[k] == null ? '' : f[k]).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ');
      v = long ? v.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, 3500)
               : v.replace(/\s+/g, ' ').trim().slice(0, 300);
      out[k] = v;
    });
    return out;
  }

  app.post('/api/sac/free-documents', requireAdmin, staffOrCoord, writeLimiter, async (req, res) => {
    let client;
    try {
      await ready;
      const b = req.body || {};
      const type = String(b.type || '');
      const T = FREE_TYPES[type];
      if (!T) return res.status(400).json({ error: 'Unknown document type.' });
      if (!T.roles.includes(req.userRole)) return res.status(403).json({ error: 'Your role cannot issue this document.' });
      const snap = cleanFields(b.fields);
      if (type === 'letter' && (!snap.letterType || !snap.body)) return res.status(400).json({ error: 'Choose a letter type and write the letter text.' });
      if (type === 'internship' && (!snap.name || !snap.domain)) return res.status(400).json({ error: 'Student name and internship field are required.' });
      snap.name = snap.name || snap.toName || '';
      client = await pool.connect();
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock($1)', [847261951]);
      const year = new Date().getUTCFullYear();
      const prefix = `NSF/${T.code}/${year}/`;
      const cnt = await client.query('SELECT COUNT(*)::int AS n FROM nsf_sac_free_docs WHERE doc_type=$1 AND doc_no LIKE $2', [type, prefix + '%']);
      const docNo = prefix + String((cnt.rows[0].n || 0) + 1).padStart(4, '0');
      const token = crypto.randomBytes(18).toString('hex');
      const ins = await client.query(
        `INSERT INTO nsf_sac_free_docs(doc_type,doc_no,snapshot,theme,verify_token,issued_by)
         VALUES($1,$2,$3::jsonb,$4,$5,$6)
         RETURNING id, doc_type, doc_no, snapshot, theme, verify_token, status, issued_by, created_at, revoked_at`,
        [type, docNo, JSON.stringify(snap), clean(b.theme, 80), token, req.userRole]
      );
      await client.query('COMMIT');
      await audit(req, 'free_document_issue', { type, docNo });
      res.status(201).json({ ok: true, document: freeView(ins.rows[0]) });
    } catch (e) {
      if (client) { try { await client.query('ROLLBACK'); } catch (_) {} }
      console.error('SAC FREE ISSUE:', e);
      res.status(500).json({ error: 'Document could not be issued. Nothing was saved.' });
    } finally { if (client) client.release(); }
  });

  app.get('/api/sac/free-meta', requireAdmin, staffOrCoord, (req, res) => { res.set('Cache-Control', 'private, no-store'); res.json({ org: ORG, role: req.userRole }); });

  app.get('/api/sac/free-documents', requireAdmin, staffOrCoord, async (req, res) => {
    try {
      await ready;
      const allowed = Object.keys(FREE_TYPES).filter((t) => FREE_TYPES[t].roles.includes(req.userRole));
      const want = clean(req.query.type, 24);
      const types = want && allowed.includes(want) ? [want] : allowed;
      const page = Math.max(1, Number(req.query.page) || 1);
      const limit = Math.min(30, Math.max(1, Number(req.query.limit) || 10));
      const tot = await pool.query('SELECT COUNT(*)::int AS n FROM nsf_sac_free_docs WHERE doc_type = ANY($1)', [types]);
      const r = await pool.query(
        `SELECT id, doc_type, doc_no, snapshot, theme, verify_token, status, issued_by, created_at, revoked_at
           FROM nsf_sac_free_docs WHERE doc_type = ANY($1) ORDER BY id DESC LIMIT $2 OFFSET $3`,
        [types, limit, (page - 1) * limit]);
      res.set('Cache-Control', 'private, no-store');
      res.json({ documents: r.rows.map(freeView), total: tot.rows[0].n, page, pages: Math.max(1, Math.ceil(tot.rows[0].n / limit)) });
    } catch (e) { console.error('SAC FREE LIST:', e); res.status(500).json({ error: 'Documents could not be loaded.' }); }
  });

  app.post('/api/sac/free-documents/:id/revoke', requireAdmin, adminOnly, writeLimiter, async (req, res) => {
    try {
      await ready;
      const id = Number(req.params.id);
      if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: 'Invalid document.' });
      const r = await pool.query(`UPDATE nsf_sac_free_docs SET status='revoked', revoked_at=NOW() WHERE id=$1 AND status='issued' RETURNING doc_no`, [id]);
      if (!r.rows.length) return res.status(404).json({ error: 'Document not found or already revoked.' });
      await audit(req, 'free_document_revoke', { docNo: r.rows[0].doc_no });
      res.json({ ok: true });
    } catch (e) { console.error('SAC FREE REVOKE:', e); res.status(500).json({ error: 'Could not revoke.' }); }
  });

  /* ---------- public QR verification (limited fields only) ---------- */
  const TOKEN_RE = /^[a-f0-9]{36}$/i;

  app.get('/api/sac/verify/:token', publicFormLimiter, async (req, res) => {
    try {
      await ready;
      const token = String(req.params.token || '');
      if (!TOKEN_RE.test(token)) return res.status(404).json({ valid: false, message: 'Document not found.' });
      const r = await pool.query(
        'SELECT doc_type, doc_no, status, member_snapshot, created_at FROM nsf_sac_documents WHERE verify_token=$1 LIMIT 1', [token.toLowerCase()]);
      res.set('Cache-Control', 'no-store');
      if (!r.rows.length) {
        const fr = await pool.query('SELECT doc_type, doc_no, status, snapshot, created_at FROM nsf_sac_free_docs WHERE verify_token=$1 LIMIT 1', [token.toLowerCase()]);
        if (!fr.rows.length) return res.json({ valid: false, message: 'Document not found.' });
        const f = fr.rows[0]; const fs_ = f.snapshot || {};
        if (f.status !== 'issued') return res.json({ valid: false, message: 'This document has been revoked and is no longer valid.' });
        return res.json({ valid: true, document: {
          organization: ORG.name, type: (FREE_TYPES[f.doc_type] || {}).label || f.doc_type, docNo: f.doc_no,
          name: fs_.name || '', designation: f.doc_type === 'internship' ? (fs_.domain || '') : (fs_.letterTitle || ''),
          membership: f.doc_type === 'internship' ? (fs_.college || '') : '', issuedOn: toISODate(f.created_at)
        } });
      }
      const row = r.rows[0]; const s = row.member_snapshot || {};
      if (row.status !== 'issued') return res.json({ valid: false, message: 'This document has been revoked and is no longer valid.' });
      const out = {
        organization: ORG.name,
        type: (DOC_TYPES[row.doc_type] || {}).label || row.doc_type,
        docNo: row.doc_no,
        name: s.name || '',
        regNo: s.regNo || '',
        membership: s.plan || '',
        designation: s.designation || '',
        validity: s.validity || '',
        issuedOn: toISODate(row.created_at)
      };
      if (row.doc_type === 'receipt') { out.amount = s.amount; out.paidOn = s.paidOn; }
      if (row.doc_type === 'appointment') out.appointmentDate = s.appointmentDate;
      res.json({ valid: true, document: out });
    } catch (e) { console.error('SAC VERIFY:', e); res.status(500).json({ valid: false, message: 'Verification is temporarily unavailable.' }); }
  });

  /* ---------- public member directory (website: Organization menu) ----------
     Shows only approved + active members, and only name / role / area / join year / photo.
     Mobile, e-mail, address and payment details are never returned. */
  function publicGroup(m) {
    const t = `${m.role} ${m.designation}`.toLowerCase();
    if (/board|director|trustee|president|chairman|chairperson|treasurer|secretary|founder|advisor|adviser|महासचिव|सचिव|अध्यक्ष|उपाध्यक्ष|कोषाध्यक्ष|संस्थापक|निदेशक|सलाहकार/.test(t)) return 'board';
    if (/leader|coordinator|head|in-?charge|captain|convener|lead\b/.test(t)) return 'leader';
    return 'member';
  }
  app.get('/api/public/members', publicFormLimiter, async (req, res) => {
    try {
      await ready;
      const [rows, flags] = await Promise.all([loadMemberRows(), loadFlags()]);
      const out = rows.map((r) => normalizeMember(r, flags.get(Number(r.id))))
        .filter((m) => m.approval === 'approved' && m.active)
        .map((m) => {
          const generic = /^(member|general member)$/i.test(m.designation || '');
          return {
            id: m.id,
            name: m.name,
            group: publicGroup(m),
            designation: generic ? '' : (m.designation || ''),
            area: m.area || '',
            bio: m.bio || '',
            since: (m.joined || '').slice(0, 4),
            photo: `/api/public/members/${m.id}/photo`
          };
        });
      res.set('Cache-Control', 'public, max-age=60');
      res.json({ members: out });
    } catch (e) { console.error('SAC PUBLIC MEMBERS:', e); res.status(500).json({ error: 'Members could not be loaded.' }); }
  });

  app.get('/api/public/members/:id/photo', publicFormLimiter, async (req, res) => {
    try {
      await ready;
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) return res.status(404).end();
      const r = await pool.query('SELECT id, data, created_at FROM members WHERE id=$1', [id]);
      if (!r.rows.length) return res.status(404).end();
      const f = await pool.query('SELECT approval, active FROM nsf_sac_member_flags WHERE member_id=$1', [id]);
      const m = normalizeMember(r.rows[0], f.rows[0]);
      if (m.approval !== 'approved' || !m.active) return res.status(404).end();
      const photo = memberPhoto(r.rows[0].data || {});
      if (!photo) return res.status(404).end();
      res.set('Cross-Origin-Resource-Policy', 'cross-origin');
      res.set('Cache-Control', 'public, max-age=300');
      if (/^https:\/\//i.test(photo)) return res.redirect(302, photo);
      const mm = /^data:(image\/(?:png|jpe?g|webp));base64,([A-Za-z0-9+/=]+)$/i.exec(photo);
      if (!mm) return res.status(404).end();
      res.type(mm[1]).send(Buffer.from(mm[2], 'base64'));
    } catch (e) { console.error('SAC PUBLIC MEMBER PHOTO:', e); res.status(500).end(); }
  });

  app.get('/sac-verify/:token', publicFormLimiter, (req, res) => {
    const token = String(req.params.token || '');
    const safeToken = TOKEN_RE.test(token) ? token.toLowerCase() : '';
    res.set('Cache-Control', 'no-store');
    res.type('html').send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Document Verification | Nisha Seva Foundation</title><style>
*{box-sizing:border-box}body{margin:0;padding:20px;background:#eef2f6;color:#172338;font-family:Arial,sans-serif}.card{max-width:640px;margin:24px auto;background:#fff;border:1px solid #d9e2ea;border-radius:16px;padding:24px;box-shadow:0 10px 30px #10294312}h1{font-size:20px;margin:0 0 4px;color:#0a4170}.sub{color:#64748b;margin:0 0 16px;font-size:14px}.badge{display:inline-block;padding:7px 14px;border-radius:20px;font-weight:700;margin-bottom:14px}.ok{background:#dff5e8;color:#11633f}.bad{background:#fde6e3;color:#a82217}.row{display:flex;justify-content:space-between;gap:16px;padding:10px 0;border-bottom:1px solid #e8edf1;font-size:15px}.row span{color:#64748b}.row b{text-align:right;overflow-wrap:anywhere}.foot{margin-top:18px;font-size:12px;color:#748295;text-align:center}
</style></head><body><main class="card"><h1>NISHA SEVA FOUNDATION</h1><p class="sub">Official document verification</p><div id="r">Verifying…</div><p class="foot">This page confirms that the document was issued by Nisha Seva Foundation. Contact the office if anything looks different from the document in your hand.</p></main><script>
(function(){var token=${JSON.stringify(safeToken)},root=document.getElementById('r');
function row(l,v){if(v===undefined||v===null||v==='')return;var d=document.createElement('div');d.className='row';var s=document.createElement('span');s.textContent=l;var b=document.createElement('b');b.textContent=String(v);d.appendChild(s);d.appendChild(b);root.appendChild(d);}
function badge(t,c){root.textContent='';var b=document.createElement('div');b.className='badge '+c;b.textContent=t;root.appendChild(b);}
if(!token){badge('Document not found','bad');return;}
fetch('/api/sac/verify/'+token,{cache:'no-store'}).then(function(r){return r.json()}).then(function(j){
 if(!j.valid){badge(j.message||'Document not valid','bad');return;}
 var d=j.document;badge('VALID DOCUMENT','ok');
 row('Document',d.type);row('Document No.',d.docNo);row('Name',d.name);row('Registration No.',d.regNo);row('Membership',d.membership);row('Designation',d.designation);
 row('Appointment date',d.appointmentDate);if(d.amount!==undefined)row('Amount received','INR '+d.amount);row('Payment date',d.paidOn);row('Valid upto',d.validity);row('Issued on',d.issuedOn);row('Issued by',d.organization);
}).catch(function(){root.textContent='Verification is temporarily unavailable. Please try again later.';});})();
</script></body></html>`);
  });

  return { ORG };
};

module.exports._internals = { normalizeMember, deriveApproval, toISODate, memberPhoto, rawFields, DOC_TYPES, ORG };
