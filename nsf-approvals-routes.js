'use strict';
/* =========================================================
   NSF Admin Approval Module
   One inbox for the Master Admin with four boxes:
   Treasurer / Secretary / Education / Coordinator.
   - Requests raised in the panels (and pending items that already exist in
     Finance, Inventory, Secretariat, Projects, Internships) are collected here.
   - Admin: approve · reject · send back to the same panel · edit · delete · download · bulk actions.
   - Each panel sees its own requests and the Admin's decision / note (GET /api/approvals/mine).
   Existing approval logic is reused by calling the original route handlers in-process.
   ========================================================= */
module.exports = function registerApprovals(ctx) {
  const { app, pool, sessions } = ctx;
  const MODULES = ['treasurer', 'secretary', 'education', 'coordinator'];
  const STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'RETURNED', 'CANCELLED'];
  const MAX_FILE_CHARS = 4 * 1024 * 1024; // base64 characters (~3 MB file)
  const ALLOWED_MIME = /^(application\/pdf|image\/(jpeg|png|webp)|text\/plain|text\/csv|application\/vnd\.openxmlformats-officedocument\.(wordprocessingml\.document|spreadsheetml\.sheet)|application\/msword|application\/vnd\.ms-excel)$/;
  const clean = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, n);
  const bad = (status, error) => Object.assign(new Error(error), { status });
  const wrap = (fn) => (req, res) => Promise.resolve(fn(req, res)).catch((e) => {
    if (e && e.status) return res.status(e.status).json({ error: e.message });
    console.error('APPROVALS ERROR:', e); res.status(500).json({ error: 'The approval request could not be completed. Please try again.' });
  });

  /* ---------- tables ---------- */
  const ready = (async () => {
    await pool.query(`CREATE TABLE IF NOT EXISTS nsf_approvals (
      id BIGSERIAL PRIMARY KEY, module TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'request', title TEXT NOT NULL, summary TEXT, amount NUMERIC(14,2),
      details JSONB NOT NULL DEFAULT '{}'::jsonb, file_name TEXT, file_mime TEXT, file_data TEXT,
      source_type TEXT, source_id TEXT, status TEXT NOT NULL DEFAULT 'PENDING', priority TEXT NOT NULL DEFAULT 'normal',
      submitted_by TEXT, admin_note TEXT, decided_by TEXT, decided_at TIMESTAMPTZ, hidden BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    await pool.query('CREATE UNIQUE INDEX IF NOT EXISTS nsf_approvals_src_u ON nsf_approvals(source_type, source_id) WHERE source_type IS NOT NULL');
    await pool.query('CREATE INDEX IF NOT EXISTS nsf_approvals_mod_st ON nsf_approvals(module, status)');
    await pool.query(`CREATE TABLE IF NOT EXISTS nsf_approval_log (id BIGSERIAL PRIMARY KEY, approval_id BIGINT, actor_role TEXT, action TEXT, note TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    await pool.query('CREATE INDEX IF NOT EXISTS nsf_approval_log_a ON nsf_approval_log(approval_id)');
  })();
  ready.catch((e) => console.error('NSF APPROVALS TABLES NOT READY:', e.message));
  const log = (id, role, action, note) => pool.query('INSERT INTO nsf_approval_log(approval_id,actor_role,action,note) VALUES($1,$2,$3,$4)', [id, role, action, clean(note, 1000) || null]).catch(() => {});

  /* ---------- auth: any panel session ---------- */
  function panelSession(req, res, next) {
    const h = req.headers.authorization || ''; const token = h.startsWith('Bearer ') ? h.slice(7) : null;
    const s = token && sessions.get(token);
    if (!s || s.expiresAt < Date.now()) { if (token) sessions.delete(token); return res.status(401).json({ error: 'Unauthorized. Please login again.' }); }
    if (!['admin', 'treasurer', 'secretary', 'education', 'coordinator'].includes(s.role)) return res.status(403).json({ error: 'Access denied.' });
    if (global.nsfPanels && !global.nsfPanels.isEnabled(s.role)) { sessions.delete(token); return res.status(403).json({ error: 'This panel is disabled by the Master Admin.', panelDisabled: true }); }
    req.userRole = s.role; req.userName = s.user || s.role; next();
  }
  const adminOnly = (req, res, next) => req.userRole === 'admin' ? next() : res.status(403).json({ error: 'Only the Master Admin can do this.' });

  /* ---------- run an existing route handler in-process ---------- */
  function internal(srcReq, method, template, params, body) {
    return new Promise((resolve, reject) => {
      const router = app._router || app.router; const stack = (router && router.stack) || [];
      const route = (stack.find((l) => l.route && l.route.path === template && l.route.methods[method.toLowerCase()]) || {}).route;
      if (!route) return reject(new Error('Route not available: ' + template));
      let url = template; Object.keys(params || {}).forEach((k) => { url = url.replace(':' + k, encodeURIComponent(params[k])); });
      const req = Object.create(srcReq);
      const own = { method: method.toUpperCase(), params: params || {}, body: body || {}, query: {}, url, originalUrl: url, path: url.split('?')[0] };
      Object.keys(own).forEach((k) => Object.defineProperty(req, k, { value: own[k], writable: true, configurable: true, enumerable: true }));
      const out = { status: 200, body: undefined }; let finished = false;
      const done = () => { if (finished) return; finished = true; resolve(out); };
      const res = { statusCode: 200, status(c) { out.status = c; return this; }, json(b) { out.body = b; done(); return this; }, send(b) { out.body = b; done(); return this; }, end() { done(); return this; },
        set() { return this; }, setHeader() { return this; }, header() { return this; }, type() { return this; }, get() { return undefined; }, getHeader() { return undefined; }, on() { return this; }, once() { return this; }, emit() { return false; }, removeListener() { return this; }, headersSent: false, locals: {} };
      let i = 0; const handlers = route.stack.filter((l) => l.method === undefined || l.method === own.method.toLowerCase());
      const next = (err) => { if (err) { finished = true; return reject(err); } const l = handlers[i++]; if (!l) return done(); try { const r = l.handle(req, res, next); if (r && r.catch) r.catch((e) => { if (!finished) { finished = true; reject(e); } }); } catch (e) { finished = true; reject(e); } };
      next();
    });
  }
  async function viaRoute(req, method, tpl, params, body) {
    const r = await internal(req, method, tpl, params, body);
    if (r.status >= 400) throw bad(r.status === 401 || r.status === 403 ? 403 : r.status, (r.body && r.body.error) || 'The action could not be completed.');
    return r.body;
  }

  /* ---------- sources: pending items that already exist in other modules ---------- */
  const SRC = {};
  const tryQ = async (sql, p) => { try { return (await pool.query(sql, p)).rows; } catch (e) { if (/does not exist|relation/i.test(e.message)) return []; throw e; } };
  const money = (v) => '₹' + Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const iso = (d) => d ? new Date(d).toISOString().slice(0, 10) : '';

  SRC.expense = {
    module: 'treasurer', label: 'Expense', tab: 'financeApprovals',
    async pending() {
      return (await tryQ("SELECT id,expense_no,vendor_name,category,amount::float8 amount,expense_date,description,payment_mode,bill_path,requested_by,created_at FROM nsf_finance_expenses WHERE status='PENDING' ORDER BY id DESC LIMIT 300")).map((x) => ({
        sid: String(x.id), title: 'Expense ' + x.expense_no + ' — ' + x.vendor_name, summary: x.category + ' · ' + money(x.amount) + ' · ' + clean(x.description, 200), amount: x.amount,
        details: { 'Expense no.': x.expense_no, Vendor: x.vendor_name, Category: x.category, Amount: money(x.amount), Date: iso(x.expense_date), 'Payment mode': x.payment_mode || '', Description: x.description, 'Requested by': x.requested_by, 'Bill attached': x.bill_path ? 'Yes' : 'No' },
        file: x.bill_path ? { type: 'finance-bill', path: x.bill_path } : null, by: x.requested_by, at: x.created_at }));
    },
    async statusOf(ids) { const m = {}; (await tryQ('SELECT id,status,admin_note FROM nsf_finance_expenses WHERE id = ANY($1::bigint[])', [ids])).forEach((x) => { m[x.id] = { s: x.status === 'PENDING' ? 'PENDING' : x.status === 'REJECTED' ? 'REJECTED' : 'APPROVED', note: x.admin_note }; }); return m; },
    async act(req, id, action, note) {
      if (action === 'approve') await viaRoute(req, 'POST', '/api/finance/expenses/:id/decision', { id }, { decision: 'APPROVE', note });
      else if (action === 'reject') await viaRoute(req, 'POST', '/api/finance/expenses/:id/decision', { id }, { decision: 'REJECT', note });
      else await pool.query("UPDATE nsf_finance_expenses SET status='REJECTED',admin_note=$2,approved_by='admin',approved_at=NOW(),updated_at=NOW() WHERE id=$1 AND status='PENDING'", [id, '[Sent back for correction] ' + note]);
    }
  };
  SRC.inv_req = {
    module: 'treasurer', label: 'Inventory purchase', tab: 'inventory',
    async pending() {
      return (await tryQ("SELECT id,req_no,item_name,qty::float8 qty,unit,est_rate::float8 est_rate,est_amount::float8 est_amount,reason,needed_by,requested_by,created_at FROM nsf_inv_requisitions WHERE status='PENDING' ORDER BY id DESC LIMIT 300")).map((x) => ({
        sid: String(x.id), title: 'Purchase ' + x.req_no + ' — ' + x.item_name, summary: x.qty + ' ' + (x.unit || '') + ' · ' + money(x.est_amount) + ' · ' + clean(x.reason, 200), amount: x.est_amount,
        details: { 'Requisition no.': x.req_no, Item: x.item_name, Quantity: x.qty + ' ' + (x.unit || ''), 'Estimated rate': money(x.est_rate), 'Estimated amount': money(x.est_amount), 'Needed by': iso(x.needed_by), Reason: x.reason, 'Requested by': x.requested_by }, file: null, by: x.requested_by, at: x.created_at }));
    },
    async statusOf(ids) { const m = {}; (await tryQ('SELECT id,status,admin_note FROM nsf_inv_requisitions WHERE id = ANY($1::bigint[])', [ids])).forEach((x) => { m[x.id] = { s: ({ PENDING: 'PENDING', APPROVED: 'APPROVED', RECEIVED: 'APPROVED', REJECTED: 'REJECTED', RETURNED: 'RETURNED', CANCELLED: 'CANCELLED' })[x.status] || 'PENDING', note: x.admin_note }; }); return m; },
    async act(req, id, action, note) { await viaRoute(req, 'POST', '/api/inventory/requisitions/:id/decision', { id }, { decision: action === 'approve' ? 'APPROVE' : action === 'reject' ? 'REJECT' : 'RETURN', note }); }
  };
  SRC.member = {
    module: 'secretary', label: 'Member request', tab: 'secretaryPanel',
    async pending() {
      return (await tryQ("SELECT id,data,created_at FROM nsf_secretary_records WHERE category='member_add_request' AND status='pending_approval' ORDER BY id DESC LIMIT 300")).map((x) => { const d = x.data || {}; return {
        sid: String(x.id), title: 'New member — ' + (d.name || 'Unnamed'), summary: [d.designation, d.area, d.phone].filter(Boolean).join(' · '),
        details: { Name: d.name, Mobile: d.phone, Email: d.email, Address: d.address, Designation: d.designation, Area: d.area, Reason: d.reason, Bio: d.bio }, file: d.photo ? { type: 'data-url', data: d.photo, name: 'member-photo' } : null, by: 'secretary', at: x.created_at }; });
    },
    async statusOf(ids) { const m = {}; (await tryQ("SELECT id,status,data->>'adminNote' AS note FROM nsf_secretary_records WHERE id = ANY($1::bigint[])", [ids])).forEach((x) => { m[x.id] = { s: ({ pending_approval: 'PENDING', approved: 'APPROVED', rejected: 'REJECTED', returned: 'RETURNED' })[x.status] || 'PENDING', note: x.note }; }); return m; },
    async act(req, id, action, note) {
      if (action === 'approve') await viaRoute(req, 'POST', '/api/secretary/member-requests/:id/approve', { id }, {});
      else await pool.query("UPDATE nsf_secretary_records SET status=$2, data=data||$3::jsonb, updated_at=NOW() WHERE id=$1 AND category='member_add_request' AND status='pending_approval'", [id, action === 'reject' ? 'rejected' : 'returned', JSON.stringify({ adminNote: note })]);
    }
  };
  SRC.sec_record = {
    module: 'secretary', label: 'Secretariat record', tab: 'secretaryPanel',
    async pending() {
      return (await tryQ("SELECT id,category,data,created_by,created_at FROM nsf_secretary_records WHERE status='pending' AND category IN ('proposal','official_letter','office_bearer_request','program_report','annual_report','meeting_minutes','president_report') ORDER BY id DESC LIMIT 300")).map((x) => { const d = x.data || {}; return {
        sid: String(x.id), title: (d.title || x.category) + '', summary: x.category.replace(/_/g, ' ') + ' · ' + clean(d.content, 220),
        details: { Category: x.category.replace(/_/g, ' '), Title: d.title, Date: d.date, Location: d.location, Description: d.content, 'Created by': x.created_by }, file: null, by: x.created_by || 'secretary', at: x.created_at }; });
    },
    async statusOf(ids) { const m = {}; (await tryQ("SELECT id,status,data->>'adminNote' AS note FROM nsf_secretary_records WHERE id = ANY($1::bigint[])", [ids])).forEach((x) => { m[x.id] = { s: ({ pending: 'PENDING', approved: 'APPROVED', completed: 'APPROVED', rejected: 'REJECTED', returned: 'RETURNED' })[x.status] || 'PENDING', note: x.note }; }); return m; },
    async act(req, id, action, note) { await pool.query("UPDATE nsf_secretary_records SET status=$2, data=data||$3::jsonb, updated_at=NOW() WHERE id=$1 AND status='pending'", [id, action === 'approve' ? 'approved' : action === 'reject' ? 'rejected' : 'returned', JSON.stringify({ adminNote: note || '' })]); }
  };
  SRC.project = {
    module: 'education', label: 'Project submission', tab: 'projectSubmissions',
    async pending() {
      return (await tryQ("SELECT id,(data - 'projectFile') AS data,created_at, (data ? 'projectFile') AS has_file FROM project_submissions WHERE lower(COALESCE(data->>'status','submitted')) IN ('submitted','pending','') AND COALESCE(data->>'returnNote','')='' ORDER BY id DESC LIMIT 300")).map((x) => { const d = x.data || {}; return {
        sid: String(x.id), title: 'Project — ' + (d.projectTitle || d.title || d.name || ('#' + x.id)), summary: [d.studentName || d.name, d.internshipId || d.referenceNo, d.email].filter(Boolean).join(' · '),
        details: { Student: d.studentName || d.name, Email: d.email || d.studentEmail, 'Internship / ref': d.internshipId || d.referenceNo, 'Project title': d.projectTitle || d.title, Domain: d.domain || d.track, Description: d.description || d.summary, Link: d.projectLink || d.link }, file: x.has_file ? { type: 'project', id: x.id } : null, by: 'student', at: x.created_at }; });
    },
    async statusOf(ids) { const m = {}; (await tryQ("SELECT id,lower(COALESCE(data->>'status','submitted')) AS st,data->>'returnNote' AS note FROM project_submissions WHERE id = ANY($1::bigint[])", [ids])).forEach((x) => { m[x.id] = { s: x.st === 'approved' ? 'APPROVED' : x.st === 'rejected' ? 'REJECTED' : 'PENDING', note: x.note }; }); return m; },
    async act(req, id, action, note) {
      if (action === 'return') { await pool.query("UPDATE project_submissions SET data = data || $2::jsonb WHERE id=$1", [id, JSON.stringify({ returnNote: note, returnedAt: new Date().toISOString() })]); return; }
      await viaRoute(req, 'POST', '/api/projectSubmissions/:id/review', { id }, { status: action === 'approve' ? 'approved' : 'rejected', note });
    }
  };
  SRC.internship_edit = {
    module: 'education', label: 'Application edit', tab: 'internships',
    async pending() {
      return (await tryQ("SELECT id,data->>'name' AS name,data->>'email' AS email,data->>'internshipId' AS ref,created_at FROM internships WHERE data->>'formRevisionStatus'='pending_approval' ORDER BY id DESC LIMIT 300")).map((x) => ({
        sid: String(x.id), title: 'Edited application — ' + (x.name || ('#' + x.id)), summary: [x.ref, x.email].filter(Boolean).join(' · '), details: { Student: x.name, Email: x.email, Reference: x.ref, Note: 'The student edited the internship application. Approve to apply the changes.' }, file: null, by: 'student', at: x.created_at }));
    },
    async statusOf(ids) { const m = {}; (await tryQ("SELECT id,data->>'formRevisionStatus' AS st,data->>'formRevisionNote' AS note FROM internships WHERE id = ANY($1::bigint[])", [ids])).forEach((x) => { m[x.id] = { s: x.st === 'pending_approval' ? 'PENDING' : x.st === 'rejected' ? 'REJECTED' : x.st === 'returned' ? 'RETURNED' : 'APPROVED', note: x.note }; }); return m; },
    async act(req, id, action, note) {
      if (action === 'approve') { await viaRoute(req, 'POST', '/api/internships/:id/approve-edit', { id }, {}); return; }
      await pool.query("UPDATE internships SET data = (data - 'pendingFormRevision') || $2::jsonb WHERE id=$1 AND data->>'formRevisionStatus'='pending_approval'", [id, JSON.stringify({ formRevisionStatus: action === 'reject' ? 'rejected' : 'returned', formRevisionNote: note })]);
    }
  };
  SRC.attendance = {
    module: 'coordinator', label: '21-day attendance', tab: 'internships',
    async pending() {
      return (await tryQ(`SELECT id,data->>'name' AS name,data->>'internshipId' AS ref,data->'attendance'->>'totalDays' AS td,created_at FROM internships
        WHERE jsonb_typeof(data->'attendance'->'days')='array' AND jsonb_array_length(data->'attendance'->'days')=21 AND COALESCE(data->'attendance'->>'approved','false')<>'true' AND COALESCE(data->'attendance'->>'approvalStatus','') NOT IN ('returned','rejected') ORDER BY id DESC LIMIT 300`)).map((x) => ({
        sid: String(x.id), title: 'Attendance — ' + (x.name || ('#' + x.id)), summary: '21-day attendance record · ' + (x.ref || ''), details: { Student: x.name, Reference: x.ref, 'Days recorded': x.td }, file: null, by: 'coordinator', at: x.created_at }));
    },
    async statusOf(ids) { const m = {}; (await tryQ("SELECT id,data->'attendance'->>'approved' AS ap,data->'attendance'->>'approvalStatus' AS st,data->'attendance'->>'adminNote' AS note FROM internships WHERE id = ANY($1::bigint[])", [ids])).forEach((x) => { m[x.id] = { s: x.ap === 'true' ? 'APPROVED' : x.st === 'rejected' ? 'REJECTED' : x.st === 'returned' ? 'RETURNED' : 'PENDING', note: x.note }; }); return m; },
    async act(req, id, action, note) {
      if (action === 'approve') { await viaRoute(req, 'POST', '/api/internships/:id/attendance/approve', { id }, {}); return; }
      await pool.query("UPDATE internships SET data = jsonb_set(data,'{attendance}', COALESCE(data->'attendance','{}'::jsonb) || $2::jsonb) WHERE id=$1", [id, JSON.stringify({ approvalStatus: action === 'reject' ? 'rejected' : 'returned', adminNote: note })]);
    }
  };

  /* ---------- sync sources into the hub ---------- */
  let lastSync = 0, syncing = null;
  async function syncNow() {
    await ready;
    for (const type of Object.keys(SRC)) {
      const S = SRC[type];
      try {
        const pend = await S.pending();
        for (const x of pend) {
          await pool.query(`INSERT INTO nsf_approvals(module,kind,title,summary,amount,details,source_type,source_id,status,submitted_by,created_at)
            VALUES($1,$2,$3,$4,$5,$6::jsonb,$7,$8,'PENDING',$9,COALESCE($10,NOW())) ON CONFLICT (source_type,source_id) WHERE source_type IS NOT NULL DO NOTHING`,
            [S.module, type, clean(x.title, 300), clean(x.summary, 600), x.amount == null ? null : x.amount, JSON.stringify(Object.assign({}, x.details, { _file: x.file || undefined })), type, x.sid, clean(x.by, 40) || null, x.at || null]);
        }
        const open = await pool.query("SELECT id,source_id,status FROM nsf_approvals WHERE source_type=$1 AND status IN ('PENDING','RETURNED','APPROVED','REJECTED') AND updated_at > NOW() - INTERVAL '90 days' AND NOT hidden", [type]);
        if (open.rows.length) {
          const map = await S.statusOf(open.rows.map((r) => r.source_id));
          for (const r of open.rows) {
            const cur = map[r.source_id]; if (!cur) continue;
            // the source is the truth for its own lifecycle (e.g. the treasurer re-submitted, or Admin approved from the old screen)
            if (cur.s !== r.status && !(r.status === 'RETURNED' && (cur.s === 'REJECTED' || (cur.s === 'PENDING' && !S.resubmits)))) {
              await pool.query('UPDATE nsf_approvals SET status=$2, admin_note=COALESCE($3,admin_note), decided_at=CASE WHEN $2=\'PENDING\' THEN NULL ELSE COALESCE(decided_at,NOW()) END, updated_at=NOW() WHERE id=$1', [r.id, cur.s, cur.note || null]);
            }
          }
        }
      } catch (e) { console.error('APPROVALS SYNC (' + type + '):', e.message); }
    }
    lastSync = Date.now();
  }
  SRC.inv_req.resubmits = true; SRC.member.resubmits = false;
  async function sync(force) {
    if (!force && Date.now() - lastSync < 15000) return;
    if (!syncing) syncing = syncNow().finally(() => { syncing = null; });
    await syncing;
  }

  const COLS = 'id,module,kind,title,summary,amount::float8 amount,status,priority,submitted_by,admin_note,decided_by,decided_at,hidden,file_name,file_mime,(file_data IS NOT NULL) AS has_file,source_type,source_id,created_at,updated_at';
  const shape = (r) => { const o = Object.assign({}, r); o.linked = !!r.source_type; o.tab = r.source_type && SRC[r.source_type] ? SRC[r.source_type].tab : null; o.kindLabel = r.source_type && SRC[r.source_type] ? SRC[r.source_type].label : 'Request'; return o; };

  /* ---------- admin: list / summary ---------- */
  app.get('/api/approvals/summary', panelSession, adminOnly, wrap(async (req, res) => {
    await sync(req.query.refresh === '1');
    const r = await pool.query('SELECT module,status,COUNT(*)::int n FROM nsf_approvals WHERE NOT hidden GROUP BY module,status');
    const out = {}; MODULES.forEach((m) => { out[m] = { PENDING: 0, APPROVED: 0, REJECTED: 0, RETURNED: 0, CANCELLED: 0 }; });
    r.rows.forEach((x) => { if (out[x.module]) out[x.module][x.status] = x.n; });
    res.set('Cache-Control', 'no-store').json({ summary: out });
  }));
  app.get('/api/approvals', panelSession, adminOnly, wrap(async (req, res) => {
    await sync(req.query.refresh === '1');
    const where = ['NOT hidden']; const p = [];
    if (MODULES.includes(req.query.module)) { p.push(req.query.module); where.push('module=$' + p.length); }
    if (STATUSES.includes(req.query.status)) { p.push(req.query.status); where.push('status=$' + p.length); }
    const q = clean(req.query.q, 80).toLowerCase(); if (q) { p.push('%' + q + '%'); where.push(`lower(title||' '||COALESCE(summary,'')||' '||COALESCE(submitted_by,'')) LIKE $${p.length}`); }
    const r = await pool.query(`SELECT ${COLS} FROM nsf_approvals WHERE ${where.join(' AND ')} ORDER BY (status='PENDING') DESC, (priority='urgent') DESC, created_at DESC LIMIT 500`, p);
    res.set('Cache-Control', 'no-store').json({ approvals: r.rows.map(shape) });
  }));

  /* ---------- panel: my requests ---------- */
  app.get('/api/approvals/mine', panelSession, wrap(async (req, res) => {
    await ready; if (req.userRole === 'admin') return res.json({ approvals: [], counts: {} });
    await sync(false);
    const r = await pool.query(`SELECT ${COLS} FROM nsf_approvals WHERE module=$1 AND NOT hidden ORDER BY (status IN ('RETURNED','REJECTED')) DESC, created_at DESC LIMIT 300`, [req.userRole]);
    const counts = {}; r.rows.forEach((x) => { counts[x.status] = (counts[x.status] || 0) + 1; });
    res.set('Cache-Control', 'no-store').json({ approvals: r.rows.map(shape), counts });
  }));

  /* ---------- panel: raise a request ---------- */
  function fileFrom(b) {
    const data = String(b.fileData || '');
    if (!data) return { name: null, mime: null, data: null };
    const m = /^data:([^;,]+);base64,([A-Za-z0-9+/=]+)$/.exec(data);
    if (!m || !ALLOWED_MIME.test(m[1])) throw bad(400, 'Attach a PDF, image, Word, Excel or text file.');
    if (data.length > MAX_FILE_CHARS) throw bad(400, 'The file is too large. Please keep it under 3 MB.');
    return { name: clean(b.fileName, 160) || 'attachment', mime: m[1], data };
  }
  app.post('/api/approvals', panelSession, wrap(async (req, res) => {
    await ready; const b = req.body || {};
    if (req.userRole === 'admin') throw bad(403, 'Admin does not need to request approval.');
    const title = clean(b.title, 200); if (title.length < 3) throw bad(400, 'Give the request a title.');
    const summary = clean(b.summary, 4000); if (summary.length < 5) throw bad(400, 'Describe what needs approval.');
    const amount = b.amount === '' || b.amount == null ? null : Number(b.amount); if (amount != null && (!Number.isFinite(amount) || amount < 0 || amount > 1e10)) throw bad(400, 'Amount is not valid.');
    const f = fileFrom(b);
    const r = await pool.query(`INSERT INTO nsf_approvals(module,kind,title,summary,amount,details,file_name,file_mime,file_data,priority,submitted_by) VALUES($1,'request',$2,$3,$4,$5::jsonb,$6,$7,$8,$9,$10) RETURNING id`,
      [req.userRole, title, summary, amount, JSON.stringify({ Category: clean(b.category, 80), 'Needed by': clean(b.neededBy, 10) }), f.name, f.mime, f.data, b.priority === 'urgent' ? 'urgent' : 'normal', req.userRole]);
    await log(r.rows[0].id, req.userRole, 'SUBMITTED', title);
    res.status(201).json({ ok: true, id: r.rows[0].id });
  }));
  /* panel: edit and re-submit a request that was sent back (or is still pending) */
  app.put('/api/approvals/:id/resubmit', panelSession, wrap(async (req, res) => {
    await ready; const id = Number(req.params.id); const b = req.body || {};
    const cur = await pool.query('SELECT id,module,status,source_type FROM nsf_approvals WHERE id=$1', [id]);
    if (!cur.rows.length || cur.rows[0].module !== req.userRole) throw bad(404, 'Request not found.');
    if (cur.rows[0].source_type) throw bad(409, 'Please correct this item in its own screen; it will return here automatically.');
    if (!['RETURNED', 'PENDING', 'REJECTED'].includes(cur.rows[0].status)) throw bad(409, 'This request can no longer be changed.');
    const title = clean(b.title, 200), summary = clean(b.summary, 4000); if (title.length < 3 || summary.length < 5) throw bad(400, 'Title and description are required.');
    const f = b.fileData ? fileFrom(b) : null;
    await pool.query(`UPDATE nsf_approvals SET title=$2,summary=$3,amount=$4,status='PENDING',file_name=COALESCE($5,file_name),file_mime=COALESCE($6,file_mime),file_data=COALESCE($7,file_data),updated_at=NOW(),decided_at=NULL WHERE id=$1`,
      [id, title, summary, b.amount === '' || b.amount == null ? null : Number(b.amount), f && f.name, f && f.mime, f && f.data]);
    await log(id, req.userRole, 'RESUBMITTED', clean(b.note, 500));
    res.json({ ok: true });
  }));
  app.post('/api/approvals/:id/cancel', panelSession, wrap(async (req, res) => {
    await ready; const r = await pool.query("UPDATE nsf_approvals SET status='CANCELLED',updated_at=NOW() WHERE id=$1 AND module=$2 AND source_type IS NULL AND status IN ('PENDING','RETURNED') RETURNING id", [Number(req.params.id), req.userRole]);
    if (!r.rows.length) throw bad(409, 'This request cannot be cancelled.'); await log(r.rows[0].id, req.userRole, 'CANCELLED', ''); res.json({ ok: true });
  }));

  /* ---------- detail / download ---------- */
  async function loadOne(req, id) {
    const r = await pool.query(`SELECT ${COLS},details FROM nsf_approvals WHERE id=$1`, [id]);
    if (!r.rows.length) throw bad(404, 'Request not found.');
    if (req.userRole !== 'admin' && r.rows[0].module !== req.userRole) throw bad(404, 'Request not found.');
    return r.rows[0];
  }
  app.get('/api/approvals/:id', panelSession, wrap(async (req, res) => {
    await ready; const a = await loadOne(req, Number(req.params.id));
    const lg = await pool.query('SELECT actor_role,action,note,created_at FROM nsf_approval_log WHERE approval_id=$1 ORDER BY id', [a.id]);
    const det = Object.assign({}, a.details); const file = det._file || null; delete det._file;
    res.set('Cache-Control', 'no-store').json({ approval: shape(Object.assign({}, a, { details: det })), file: a.has_file ? { type: 'own', name: a.file_name, mime: a.file_mime } : file ? { type: file.type, path: file.path, id: file.id, name: file.name } : null, log: lg.rows });
  }));
  app.get('/api/approvals/:id/download', panelSession, wrap(async (req, res) => {
    await ready; const id = Number(req.params.id); await loadOne(req, id);
    const r = await pool.query('SELECT file_name,file_mime,file_data,details FROM nsf_approvals WHERE id=$1', [id]);
    let data = r.rows[0].file_data, name = r.rows[0].file_name, mime = r.rows[0].file_mime;
    if (!data) { const f = (r.rows[0].details || {})._file; if (f && f.type === 'data-url') { data = f.data; const mm = /^data:([^;,]+);base64,/.exec(data || ''); mime = mm ? mm[1] : 'image/jpeg'; name = (f.name || 'photo') + '.' + (mime.split('/')[1] || 'jpg'); } }
    if (!data) throw bad(404, 'No file is attached to this request.');
    res.json({ name: name || 'attachment', mime: mime || 'application/octet-stream', data });
  }));

  /* ---------- admin actions ---------- */
  async function decide(req, id, action, note) {
    const r = await pool.query('SELECT id,status,source_type,source_id,title FROM nsf_approvals WHERE id=$1', [id]);
    if (!r.rows.length) throw bad(404, 'Request not found.');
    const a = r.rows[0];
    if (!['approve', 'reject', 'return', 'reopen'].includes(action)) throw bad(400, 'Unknown action.');
    if (action === 'reopen') {
      if (a.source_type) throw bad(409, 'Linked requests are reopened from their own screen.');
      await pool.query("UPDATE nsf_approvals SET status='PENDING',decided_at=NULL,decided_by=NULL,updated_at=NOW() WHERE id=$1", [id]); await log(id, 'admin', 'REOPENED', note); return 'PENDING';
    }
    if (a.status !== 'PENDING' && a.status !== 'RETURNED') throw bad(409, 'This request is already ' + a.status.toLowerCase() + '.');
    if ((action === 'reject' || action === 'return') && clean(note, 1000).length < 3) throw bad(400, 'Write a short note so the panel knows why.');
    if (a.source_type && SRC[a.source_type]) await SRC[a.source_type].act(req, a.source_id, action, clean(note, 1000));
    const st = action === 'approve' ? 'APPROVED' : action === 'reject' ? 'REJECTED' : 'RETURNED';
    await pool.query('UPDATE nsf_approvals SET status=$2,admin_note=$3,decided_by=$4,decided_at=NOW(),updated_at=NOW() WHERE id=$1', [id, st, clean(note, 1000) || null, req.userName || 'admin']);
    await log(id, 'admin', action.toUpperCase(), note);
    return st;
  }
  app.post('/api/approvals/:id/action', panelSession, adminOnly, wrap(async (req, res) => {
    await ready; const status = await decide(req, Number(req.params.id), String((req.body || {}).action || ''), (req.body || {}).note);
    res.json({ ok: true, status });
  }));
  app.post('/api/approvals/bulk', panelSession, adminOnly, wrap(async (req, res) => {
    await ready; const b = req.body || {}; const ids = Array.isArray(b.ids) ? b.ids.map(Number).filter((n) => Number.isSafeInteger(n) && n > 0).slice(0, 100) : [];
    if (!ids.length) throw bad(400, 'Select at least one request.');
    const done = [], failed = [];
    for (const id of ids) { try { await decide(req, id, String(b.action || ''), b.note); done.push(id); } catch (e) { failed.push({ id, error: e.message }); } }
    res.json({ ok: true, done: done.length, failed });
  }));
  app.put('/api/approvals/:id', panelSession, adminOnly, wrap(async (req, res) => {
    await ready; const b = req.body || {}; const id = Number(req.params.id);
    const title = clean(b.title, 300), summary = clean(b.summary, 4000); if (title.length < 3) throw bad(400, 'Title is required.');
    const r = await pool.query('UPDATE nsf_approvals SET title=$2,summary=$3,amount=$4,priority=$5,admin_note=COALESCE(NULLIF($6,\'\'),admin_note),updated_at=NOW() WHERE id=$1 RETURNING id',
      [id, title, summary, b.amount === '' || b.amount == null ? null : Number(b.amount), b.priority === 'urgent' ? 'urgent' : 'normal', clean(b.note, 1000)]);
    if (!r.rows.length) throw bad(404, 'Request not found.'); await log(id, 'admin', 'EDITED', title); res.json({ ok: true });
  }));
  app.delete('/api/approvals/:id', panelSession, adminOnly, wrap(async (req, res) => {
    await ready; const id = Number(req.params.id);
    const r = await pool.query('SELECT source_type FROM nsf_approvals WHERE id=$1', [id]); if (!r.rows.length) throw bad(404, 'Request not found.');
    if (r.rows[0].source_type) await pool.query('UPDATE nsf_approvals SET hidden=TRUE,updated_at=NOW() WHERE id=$1', [id]); // keep the key so it is not re-imported
    else await pool.query('DELETE FROM nsf_approvals WHERE id=$1', [id]);
    await log(id, 'admin', 'DELETED', r.rows[0].source_type ? 'removed from approval list (source record kept)' : 'deleted');
    res.json({ ok: true });
  }));

  global.nsfApprovals = { ready, sync };
};
