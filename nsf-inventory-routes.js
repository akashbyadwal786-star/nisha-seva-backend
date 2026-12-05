/* =========================================================
   NSF INVENTORY MANAGEMENT  (Treasurer / Finance panel)
   Items, stock ledger, purchase / receipt, sale, distribution (issue) register,
   returns, damage, physical count, purchase requisitions (Admin approval), parties and reports.
   Access: Admin + Treasurer (same session check as the Finance module).
   Stock is always calculated from POSTED transactions, so it can never drift.
   ========================================================= */
'use strict';

module.exports = function registerInventory({ app, pool, financeSession, financeAdmin }) {
  const IN_TYPES = ['OPENING', 'PURCHASE', 'RECEIPT', 'RETURN_IN', 'ADJUST_IN'];
  const OUT_TYPES = ['SALE', 'ISSUE', 'RETURN_OUT', 'DAMAGE', 'ADJUST_OUT'];
  const ALL_TYPES = IN_TYPES.concat(OUT_TYPES);
  const PREFIX = { OPENING: 'OPN', PURCHASE: 'PUR', RECEIPT: 'RCT', RETURN_IN: 'RIN', ADJUST_IN: 'ADI', SALE: 'SAL', ISSUE: 'ISU', RETURN_OUT: 'ROT', DAMAGE: 'DMG', ADJUST_OUT: 'ADO' };
  const DEFAULT_CATEGORIES = ['Food & Ration', 'Clothes & Blankets', 'Education Material', 'Books & Stationery', 'Medical & Health', 'Hygiene Kits', 'Agriculture & Plants', 'Electronics', 'Furniture', 'Office Supplies', 'Event Material', 'Other'];
  const DEFAULT_UNITS = ['Nos', 'Kg', 'Gram', 'Litre', 'Packet', 'Box', 'Set', 'Pair', 'Metre', 'Dozen', 'Bag', 'Bottle'];
  const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

  const clean = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max);
  const num = (v, dp) => { const n = Number(v); if (!Number.isFinite(n)) return NaN; const f = Math.pow(10, dp); return Math.round(n * f) / f; };
  const today = () => new Date().toISOString().slice(0, 10);
  const okDate = (d) => DATE_RE.test(String(d || '')) && !isNaN(Date.parse(d));

  const ready = (async () => {
    await pool.query(`
      CREATE SEQUENCE IF NOT EXISTS nsf_inv_txn_seq;
      CREATE SEQUENCE IF NOT EXISTS nsf_inv_item_seq;
      CREATE SEQUENCE IF NOT EXISTS nsf_inv_req_seq;
      CREATE TABLE IF NOT EXISTS nsf_inv_items (
        id BIGSERIAL PRIMARY KEY,
        code VARCHAR(30) UNIQUE NOT NULL,
        name VARCHAR(160) NOT NULL,
        category VARCHAR(80),
        unit VARCHAR(24) NOT NULL DEFAULT 'Nos',
        description TEXT,
        location VARCHAR(120),
        min_stock NUMERIC(14,3) NOT NULL DEFAULT 0,
        purchase_rate NUMERIC(14,2) NOT NULL DEFAULT 0,
        sale_price NUMERIC(14,2) NOT NULL DEFAULT 0,
        active BOOLEAN NOT NULL DEFAULT TRUE,
        created_by VARCHAR(24),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS nsf_inv_parties (
        id BIGSERIAL PRIMARY KEY,
        party_type VARCHAR(20) NOT NULL DEFAULT 'supplier',
        name VARCHAR(160) NOT NULL,
        phone VARCHAR(30),
        address TEXT,
        notes TEXT,
        active BOOLEAN NOT NULL DEFAULT TRUE,
        created_by VARCHAR(24),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS nsf_inv_txns (
        id BIGSERIAL PRIMARY KEY,
        txn_no VARCHAR(40) UNIQUE NOT NULL,
        txn_type VARCHAR(20) NOT NULL,
        direction SMALLINT NOT NULL CHECK (direction IN (1,-1)),
        item_id BIGINT NOT NULL REFERENCES nsf_inv_items(id),
        qty NUMERIC(14,3) NOT NULL CHECK (qty > 0),
        rate NUMERIC(14,2) NOT NULL DEFAULT 0,
        amount NUMERIC(14,2) NOT NULL DEFAULT 0,
        txn_date DATE NOT NULL,
        party_id BIGINT,
        party_name VARCHAR(160),
        party_phone VARCHAR(30),
        area VARCHAR(160),
        purpose VARCHAR(200),
        reference_no VARCHAR(120),
        payment_mode VARCHAR(24),
        authorised_by VARCHAR(120),
        remarks TEXT,
        status VARCHAR(12) NOT NULL DEFAULT 'POSTED',
        cancel_reason TEXT,
        cancelled_at TIMESTAMPTZ,
        requisition_id BIGINT,
        created_by VARCHAR(24),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS nsf_inv_txns_item_idx ON nsf_inv_txns(item_id, txn_date);
      CREATE INDEX IF NOT EXISTS nsf_inv_txns_date_idx ON nsf_inv_txns(txn_date DESC, id DESC);
      CREATE TABLE IF NOT EXISTS nsf_inv_requisitions (
        id BIGSERIAL PRIMARY KEY,
        req_no VARCHAR(40) UNIQUE NOT NULL,
        item_id BIGINT,
        item_name VARCHAR(160) NOT NULL,
        qty NUMERIC(14,3) NOT NULL CHECK (qty > 0),
        unit VARCHAR(24),
        est_rate NUMERIC(14,2) NOT NULL DEFAULT 0,
        est_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
        reason TEXT,
        needed_by DATE,
        status VARCHAR(12) NOT NULL DEFAULT 'PENDING',
        requested_by VARCHAR(24),
        admin_note TEXT,
        decided_by VARCHAR(24),
        decided_at TIMESTAMPTZ,
        received_txn_id BIGINT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS nsf_inv_req_status_idx ON nsf_inv_requisitions(status, created_at DESC);
      CREATE TABLE IF NOT EXISTS nsf_inv_log (
        id BIGSERIAL PRIMARY KEY,
        actor_role VARCHAR(24),
        action VARCHAR(60) NOT NULL,
        entity VARCHAR(40),
        entity_id VARCHAR(60),
        details JSONB NOT NULL DEFAULT '{}'::jsonb,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS nsf_inv_log_idx ON nsf_inv_log(created_at DESC);
    `);
  })().catch((e) => { console.error('NSF INVENTORY INIT ERROR:', e.message || e); throw e; });
  ready.catch(() => {});

  const log = (req, action, entity, id, details) =>
    pool.query('INSERT INTO nsf_inv_log(actor_role,action,entity,entity_id,details) VALUES($1,$2,$3,$4,$5::jsonb)',
      [req.userRole || 'system', action, entity, id == null ? null : String(id), JSON.stringify(details || {})]).catch(() => {});

  const wrap = (fn) => async (req, res) => {
    try { await ready; await fn(req, res); }
    catch (e) {
      if (e && e.status) return res.status(e.status).json({ error: e.message });
      console.error('NSF INVENTORY ERROR:', req.method, req.path, e && e.message ? e.message : e);
      res.status(500).json({ error: 'Inventory request could not be completed.' });
    }
  };
  const bad = (status, message) => { const e = new Error(message); e.status = status; return e; };

  /* ---- stock helpers ---- */
  const STOCK_SQL = `
    SELECT i.*,
      COALESCE(s.stock,0)::float8 AS stock, COALESCE(s.in_qty,0)::float8 AS in_qty, COALESCE(s.out_qty,0)::float8 AS out_qty,
      COALESCE(s.avg_rate, i.purchase_rate)::float8 AS avg_rate,
      (COALESCE(s.stock,0) * COALESCE(s.avg_rate, i.purchase_rate))::float8 AS stock_value
    FROM nsf_inv_items i
    LEFT JOIN (
      SELECT item_id,
        SUM(qty*direction) AS stock,
        SUM(CASE WHEN direction=1 THEN qty ELSE 0 END) AS in_qty,
        SUM(CASE WHEN direction=-1 THEN qty ELSE 0 END) AS out_qty,
        SUM(CASE WHEN direction=1 AND rate>0 THEN amount END) / NULLIF(SUM(CASE WHEN direction=1 AND rate>0 THEN qty END),0) AS avg_rate
      FROM nsf_inv_txns WHERE status='POSTED' GROUP BY item_id
    ) s ON s.item_id = i.id`;

  async function itemWithStock(clientOrPool, id) {
    const r = await clientOrPool.query(STOCK_SQL + ' WHERE i.id=$1', [id]);
    return r.rows[0] || null;
  }
  const nextCode = async (c) => { const r = await c.query("SELECT 'ITM-' || lpad(nextval('nsf_inv_item_seq')::text,4,'0') AS c"); return r.rows[0].c; };

  /* post one transaction safely (locks the item, blocks negative stock) */
  async function postTxn(req, t) {
    const type = String(t.type || '').toUpperCase();
    if (!ALL_TYPES.includes(type)) throw bad(400, 'Invalid transaction type.');
    const itemId = Number(t.itemId);
    if (!Number.isSafeInteger(itemId) || itemId < 1) throw bad(400, 'Select an item.');
    const qty = num(t.qty, 3);
    if (!(qty > 0) || qty > 1e9) throw bad(400, 'Quantity must be more than zero.');
    let rate = t.rate === '' || t.rate == null ? 0 : num(t.rate, 2);
    if (!Number.isFinite(rate) || rate < 0 || rate > 1e9) throw bad(400, 'Rate is not valid.');
    const date = t.date || today();
    if (!okDate(date)) throw bad(400, 'Date is not valid.');
    const dir = IN_TYPES.includes(type) ? 1 : -1;
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const it = await client.query('SELECT id,name,unit,active,sale_price,purchase_rate FROM nsf_inv_items WHERE id=$1 FOR UPDATE', [itemId]);
      if (!it.rows.length) throw bad(404, 'Item not found.');
      if (!it.rows[0].active && type !== 'ADJUST_OUT' && type !== 'ADJUST_IN') throw bad(409, 'This item is inactive. Activate it first.');
      if (dir === -1) {
        const st = await client.query("SELECT COALESCE(SUM(qty*direction),0)::float8 AS s FROM nsf_inv_txns WHERE item_id=$1 AND status='POSTED'", [itemId]);
        if (st.rows[0].s + 1e-9 < qty) throw bad(409, `Not enough stock. Available: ${st.rows[0].s} ${it.rows[0].unit}.`);
      }
      if (rate === 0 && type === 'SALE') rate = Number(it.rows[0].sale_price) || 0;
      if (rate === 0 && type === 'PURCHASE') rate = Number(it.rows[0].purchase_rate) || 0;
      const amount = Math.round(qty * rate * 100) / 100;
      const ins = await client.query(
        `INSERT INTO nsf_inv_txns(txn_no,txn_type,direction,item_id,qty,rate,amount,txn_date,party_id,party_name,party_phone,area,purpose,reference_no,payment_mode,authorised_by,remarks,requisition_id,created_by)
         VALUES($1 || to_char(CURRENT_DATE,'YYMM') || '-' || lpad(nextval('nsf_inv_txn_seq')::text,5,'0'),$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
         RETURNING id, txn_no`,
        [PREFIX[type] + '-', type, dir, itemId, qty, rate, amount, date,
          t.partyId ? Number(t.partyId) || null : null, clean(t.partyName, 160) || null, clean(t.partyPhone, 30) || null, clean(t.area, 160) || null,
          clean(t.purpose, 200) || null, clean(t.referenceNo, 120) || null, clean(t.paymentMode, 24) || null, clean(t.authorisedBy, 120) || null,
          clean(t.remarks, 2000) || null, t.requisitionId ? Number(t.requisitionId) || null : null, req.userRole || 'treasurer']);
      await client.query('COMMIT');
      log(req, 'TXN_' + type, 'txn', ins.rows[0].id, { txnNo: ins.rows[0].txn_no, itemId, qty, rate });
      return { id: ins.rows[0].id, txnNo: ins.rows[0].txn_no, amount };
    } catch (e) { try { await client.query('ROLLBACK'); } catch (_) {} throw e; }
    finally { client.release(); }
  }

  /* ---------- meta ---------- */
  app.get('/api/inventory/meta', financeSession, wrap(async (req, res) => {
    const [c, l, p, pu] = await Promise.all([
      pool.query("SELECT DISTINCT category FROM nsf_inv_items WHERE category IS NOT NULL AND category<>'' ORDER BY 1"),
      pool.query("SELECT DISTINCT location FROM nsf_inv_items WHERE location IS NOT NULL AND location<>'' ORDER BY 1"),
      pool.query("SELECT DISTINCT purpose FROM nsf_inv_txns WHERE purpose IS NOT NULL AND purpose<>'' ORDER BY 1 LIMIT 100"),
      pool.query('SELECT id,party_type,name,phone FROM nsf_inv_parties WHERE active ORDER BY name LIMIT 1000')
    ]);
    const cats = Array.from(new Set(DEFAULT_CATEGORIES.concat(c.rows.map((x) => x.category))));
    res.json({ categories: cats, units: DEFAULT_UNITS, locations: l.rows.map((x) => x.location), purposes: p.rows.map((x) => x.purpose), parties: pu.rows, role: req.userRole });
  }));

  /* ---------- dashboard ---------- */
  app.get('/api/inventory/dashboard', financeSession, wrap(async (req, res) => {
    const [items, recent, mv, topIssued, reqs] = await Promise.all([
      pool.query(STOCK_SQL + ' ORDER BY i.name'),
      pool.query(`SELECT t.id,t.txn_no,t.txn_type,t.qty::float8 qty,t.amount::float8 amount,t.txn_date,t.party_name,t.purpose,i.name AS item_name,i.unit
                  FROM nsf_inv_txns t JOIN nsf_inv_items i ON i.id=t.item_id WHERE t.status='POSTED' ORDER BY t.id DESC LIMIT 10`),
      pool.query(`SELECT COALESCE(SUM(CASE WHEN direction=1 THEN amount END),0)::float8 AS in_amt, COALESCE(SUM(CASE WHEN direction=-1 THEN amount END),0)::float8 AS out_amt,
                         COUNT(*) FILTER (WHERE direction=1)::int AS in_cnt, COUNT(*) FILTER (WHERE direction=-1)::int AS out_cnt
                  FROM nsf_inv_txns WHERE status='POSTED' AND txn_date >= date_trunc('month', CURRENT_DATE)::date AND txn_type<>'OPENING'`),
      pool.query(`SELECT i.name,i.unit,SUM(t.qty)::float8 AS qty FROM nsf_inv_txns t JOIN nsf_inv_items i ON i.id=t.item_id
                  WHERE t.status='POSTED' AND t.txn_type='ISSUE' AND t.txn_date >= CURRENT_DATE - 30 GROUP BY i.name,i.unit ORDER BY qty DESC LIMIT 5`),
      pool.query("SELECT status, COUNT(*)::int AS n FROM nsf_inv_requisitions GROUP BY status")
    ]);
    const act = items.rows.filter((x) => x.active);
    const low = act.filter((x) => x.min_stock > 0 && x.stock <= Number(x.min_stock) && x.stock > 0);
    const out = act.filter((x) => x.stock <= 0);
    const byCat = {};
    act.forEach((x) => { const k = x.category || 'Uncategorised'; byCat[k] = (byCat[k] || 0) + x.stock_value; });
    const rq = {}; reqs.rows.forEach((x) => { rq[x.status] = x.n; });
    res.json({
      totals: { items: act.length, inactive: items.rows.length - act.length, stockValue: act.reduce((a, x) => a + x.stock_value, 0), low: low.length, out: out.length },
      month: mv.rows[0],
      lowItems: low.slice(0, 12).map((x) => ({ id: x.id, name: x.name, unit: x.unit, stock: x.stock, min: Number(x.min_stock) })),
      outItems: out.slice(0, 12).map((x) => ({ id: x.id, name: x.name, unit: x.unit })),
      byCategory: Object.keys(byCat).map((k) => ({ category: k, value: byCat[k] })).sort((a, b) => b.value - a.value),
      topIssued: topIssued.rows, recent: recent.rows, requisitions: rq
    });
  }));

  /* ---------- items ---------- */
  app.get('/api/inventory/items', financeSession, wrap(async (req, res) => {
    const q = clean(req.query.q, 80).toLowerCase(), cat = clean(req.query.category, 80), flt = clean(req.query.filter, 12);
    const r = await pool.query(STOCK_SQL + ' ORDER BY i.name LIMIT 5000');
    let rows = r.rows;
    if (q) rows = rows.filter((x) => (x.name + ' ' + x.code + ' ' + (x.category || '') + ' ' + (x.location || '')).toLowerCase().includes(q));
    if (cat) rows = rows.filter((x) => (x.category || '') === cat);
    if (flt === 'low') rows = rows.filter((x) => x.active && x.min_stock > 0 && x.stock <= Number(x.min_stock) && x.stock > 0);
    else if (flt === 'out') rows = rows.filter((x) => x.active && x.stock <= 0);
    else if (flt === 'inactive') rows = rows.filter((x) => !x.active);
    else if (flt !== 'all') rows = rows.filter((x) => x.active);
    res.json({ items: rows });
  }));

  function itemFields(b) {
    const name = clean(b.name, 160);
    if (name.length < 2) throw bad(400, 'Item name is required.');
    const minStock = b.minStock === '' || b.minStock == null ? 0 : num(b.minStock, 3);
    const pr = b.purchaseRate === '' || b.purchaseRate == null ? 0 : num(b.purchaseRate, 2);
    const sp = b.salePrice === '' || b.salePrice == null ? 0 : num(b.salePrice, 2);
    if (![minStock, pr, sp].every((n) => Number.isFinite(n) && n >= 0 && n <= 1e9)) throw bad(400, 'Minimum stock, purchase rate and sale price must be valid numbers.');
    return { name, category: clean(b.category, 80) || null, unit: clean(b.unit, 24) || 'Nos', description: clean(b.description, 2000) || null, location: clean(b.location, 120) || null, minStock, pr, sp };
  }

  app.post('/api/inventory/items', financeSession, wrap(async (req, res) => {
    const f = itemFields(req.body || {});
    const dup = await pool.query('SELECT id FROM nsf_inv_items WHERE lower(name)=lower($1) AND active LIMIT 1', [f.name]);
    if (dup.rows.length) throw bad(409, 'An active item with this name already exists.');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const code = await nextCode(client);
      const r = await client.query(
        `INSERT INTO nsf_inv_items(code,name,category,unit,description,location,min_stock,purchase_rate,sale_price,created_by)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id,code`, [code, f.name, f.category, f.unit, f.description, f.location, f.minStock, f.pr, f.sp, req.userRole]);
      await client.query('COMMIT');
      const opening = num(req.body && req.body.openingQty, 3);
      if (opening > 0) await postTxn(req, { type: 'OPENING', itemId: r.rows[0].id, qty: opening, rate: f.pr, date: today(), remarks: 'Opening stock' });
      log(req, 'ITEM_CREATED', 'item', r.rows[0].id, { name: f.name });
      res.status(201).json({ ok: true, id: r.rows[0].id, code: r.rows[0].code });
    } catch (e) { try { await client.query('ROLLBACK'); } catch (_) {} throw e; }
    finally { client.release(); }
  }));

  app.put('/api/inventory/items/:id', financeSession, wrap(async (req, res) => {
    const id = Number(req.params.id); const f = itemFields(req.body || {});
    const r = await pool.query(
      `UPDATE nsf_inv_items SET name=$2,category=$3,unit=$4,description=$5,location=$6,min_stock=$7,purchase_rate=$8,sale_price=$9,updated_at=NOW() WHERE id=$1 RETURNING id`,
      [id, f.name, f.category, f.unit, f.description, f.location, f.minStock, f.pr, f.sp]);
    if (!r.rows.length) throw bad(404, 'Item not found.');
    log(req, 'ITEM_UPDATED', 'item', id, { name: f.name });
    res.json({ ok: true });
  }));

  app.post('/api/inventory/items/:id/toggle', financeSession, wrap(async (req, res) => {
    const r = await pool.query('UPDATE nsf_inv_items SET active = NOT active, updated_at=NOW() WHERE id=$1 RETURNING id,active', [Number(req.params.id)]);
    if (!r.rows.length) throw bad(404, 'Item not found.');
    log(req, 'ITEM_TOGGLED', 'item', r.rows[0].id, { active: r.rows[0].active });
    res.json({ ok: true, active: r.rows[0].active });
  }));

  app.delete('/api/inventory/items/:id', financeSession, financeAdmin, wrap(async (req, res) => {
    const id = Number(req.params.id);
    const used = await pool.query('SELECT 1 FROM nsf_inv_txns WHERE item_id=$1 LIMIT 1', [id]);
    if (used.rows.length) throw bad(409, 'This item has stock history, so it cannot be deleted. Make it inactive instead.');
    const r = await pool.query('DELETE FROM nsf_inv_items WHERE id=$1 RETURNING id', [id]);
    if (!r.rows.length) throw bad(404, 'Item not found.');
    log(req, 'ITEM_DELETED', 'item', id, {});
    res.json({ ok: true });
  }));

  app.post('/api/inventory/items/import', financeSession, wrap(async (req, res) => {
    const rows = Array.isArray(req.body && req.body.rows) ? req.body.rows.slice(0, 500) : [];
    if (!rows.length) throw bad(400, 'No rows to import.');
    let added = 0, skipped = 0; const errors = [];
    for (let i = 0; i < rows.length; i++) {
      try {
        const f = itemFields({ name: rows[i].name, category: rows[i].category, unit: rows[i].unit, location: rows[i].location, minStock: rows[i].minStock, purchaseRate: rows[i].rate, salePrice: rows[i].salePrice });
        const dup = await pool.query('SELECT id FROM nsf_inv_items WHERE lower(name)=lower($1) AND active LIMIT 1', [f.name]);
        if (dup.rows.length) { skipped++; continue; }
        const code = await nextCode(pool);
        const r = await pool.query('INSERT INTO nsf_inv_items(code,name,category,unit,location,min_stock,purchase_rate,sale_price,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id',
          [code, f.name, f.category, f.unit, f.location, f.minStock, f.pr, f.sp, req.userRole]);
        const q = num(rows[i].qty, 3);
        if (q > 0) await postTxn(req, { type: 'OPENING', itemId: r.rows[0].id, qty: q, rate: f.pr, date: today(), remarks: 'Imported opening stock' });
        added++;
      } catch (e) { errors.push('Row ' + (i + 1) + ': ' + (e.message || 'error')); }
    }
    log(req, 'ITEMS_IMPORTED', 'item', null, { added, skipped });
    res.json({ ok: true, added, skipped, errors: errors.slice(0, 20) });
  }));

  app.get('/api/inventory/items/:id/ledger', financeSession, wrap(async (req, res) => {
    const id = Number(req.params.id);
    const item = await itemWithStock(pool, id);
    if (!item) throw bad(404, 'Item not found.');
    const t = await pool.query(`SELECT id,txn_no,txn_type,direction,qty::float8 qty,rate::float8 rate,amount::float8 amount,txn_date,party_name,area,purpose,reference_no,remarks,status,created_at
                                FROM nsf_inv_txns WHERE item_id=$1 ORDER BY txn_date, id`, [id]);
    let bal = 0;
    const rows = t.rows.map((x) => { if (x.status === 'POSTED') bal += x.direction * x.qty; return Object.assign({}, x, { balance: Math.round(bal * 1000) / 1000 }); });
    res.json({ item, rows: rows.reverse() });
  }));

  /* ---------- transactions ---------- */
  app.get('/api/inventory/txns', financeSession, wrap(async (req, res) => {
    const where = ['1=1']; const p = [];
    const type = clean(req.query.type, 20).toUpperCase();
    if (type === 'IN') { where.push("t.direction=1"); } else if (type === 'OUT') { where.push("t.direction=-1"); } else if (ALL_TYPES.includes(type)) { p.push(type); where.push('t.txn_type=$' + p.length); }
    if (okDate(req.query.from)) { p.push(req.query.from); where.push('t.txn_date>=$' + p.length); }
    if (okDate(req.query.to)) { p.push(req.query.to); where.push('t.txn_date<=$' + p.length); }
    const itemId = Number(req.query.itemId); if (Number.isSafeInteger(itemId) && itemId > 0) { p.push(itemId); where.push('t.item_id=$' + p.length); }
    const q = clean(req.query.q, 80); if (q) { p.push('%' + q.toLowerCase() + '%'); where.push(`lower(coalesce(t.party_name,'') || ' ' || coalesce(t.purpose,'') || ' ' || coalesce(t.reference_no,'') || ' ' || coalesce(t.txn_no,'') || ' ' || coalesce(t.area,'') || ' ' || i.name) LIKE $${p.length}`); }
    if (req.query.status === 'CANCELLED') where.push("t.status='CANCELLED'"); else if (req.query.status !== 'ALL') where.push("t.status='POSTED'");
    const lim = Math.min(2000, Math.max(1, Number(req.query.limit) || 300));
    const r = await pool.query(`SELECT t.id,t.txn_no,t.txn_type,t.direction,t.item_id,i.name AS item_name,i.code AS item_code,i.unit,t.qty::float8 qty,t.rate::float8 rate,t.amount::float8 amount,t.txn_date,
        t.party_name,t.party_phone,t.area,t.purpose,t.reference_no,t.payment_mode,t.authorised_by,t.remarks,t.status,t.cancel_reason,t.created_by,t.created_at
      FROM nsf_inv_txns t JOIN nsf_inv_items i ON i.id=t.item_id WHERE ${where.join(' AND ')} ORDER BY t.txn_date DESC, t.id DESC LIMIT ${lim}`, p);
    res.json({ txns: r.rows });
  }));

  app.get('/api/inventory/txns/:id', financeSession, wrap(async (req, res) => {
    const r = await pool.query(`SELECT t.*,i.name AS item_name,i.code AS item_code,i.unit,t.qty::float8 qty2,t.rate::float8 rate2,t.amount::float8 amount2 FROM nsf_inv_txns t JOIN nsf_inv_items i ON i.id=t.item_id WHERE t.id=$1`, [Number(req.params.id)]);
    if (!r.rows.length) throw bad(404, 'Entry not found.');
    const x = r.rows[0]; x.qty = x.qty2; x.rate = x.rate2; x.amount = x.amount2; delete x.qty2; delete x.rate2; delete x.amount2;
    res.json({ txn: x });
  }));

  app.post('/api/inventory/txns', financeSession, wrap(async (req, res) => {
    const b = req.body || {};
    const type = String(b.type || '').toUpperCase();
    if (type === 'OPENING' && req.userRole !== 'admin') throw bad(403, 'Only Admin can post opening stock after setup.');
    if (type === 'ISSUE' && !clean(b.partyName, 160) && !clean(b.purpose, 200)) throw bad(400, 'Enter the person/organisation receiving the material, or the purpose.');
    if (type === 'SALE' && !clean(b.partyName, 160)) b.partyName = 'Walk-in buyer';
    const out = await postTxn(req, b);
    res.status(201).json(Object.assign({ ok: true }, out));
  }));

  app.post('/api/inventory/txns/:id/cancel', financeSession, wrap(async (req, res) => {
    const id = Number(req.params.id), reason = clean(req.body && req.body.reason, 500);
    if (reason.length < 3) throw bad(400, 'Give a reason for cancelling this entry.');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const t = await client.query("SELECT id,item_id,direction,qty,status,txn_type FROM nsf_inv_txns WHERE id=$1 FOR UPDATE", [id]);
      if (!t.rows.length) throw bad(404, 'Entry not found.');
      if (t.rows[0].status !== 'POSTED') throw bad(409, 'This entry is already cancelled.');
      await client.query('SELECT id FROM nsf_inv_items WHERE id=$1 FOR UPDATE', [t.rows[0].item_id]);
      if (t.rows[0].direction === 1) {
        const st = await client.query("SELECT COALESCE(SUM(qty*direction),0)::float8 AS s FROM nsf_inv_txns WHERE item_id=$1 AND status='POSTED'", [t.rows[0].item_id]);
        if (st.rows[0].s - Number(t.rows[0].qty) < -1e-9) throw bad(409, 'Cancelling this inward entry would make stock negative because some of it was already issued or sold.');
      }
      await client.query("UPDATE nsf_inv_txns SET status='CANCELLED', cancel_reason=$2, cancelled_at=NOW() WHERE id=$1", [id, reason]);
      await client.query('COMMIT');
      log(req, 'TXN_CANCELLED', 'txn', id, { reason });
      res.json({ ok: true });
    } catch (e) { try { await client.query('ROLLBACK'); } catch (_) {} throw e; }
    finally { client.release(); }
  }));

  app.post('/api/inventory/count', financeSession, wrap(async (req, res) => {
    const b = req.body || {}; const itemId = Number(b.itemId); const counted = num(b.counted, 3);
    if (!Number.isSafeInteger(itemId) || !(counted >= 0)) throw bad(400, 'Select an item and enter the counted quantity.');
    const it = await itemWithStock(pool, itemId);
    if (!it) throw bad(404, 'Item not found.');
    const diff = Math.round((counted - it.stock) * 1000) / 1000;
    if (diff === 0) return res.json({ ok: true, difference: 0, message: 'Stock matches. No adjustment needed.' });
    const out = await postTxn(req, { type: diff > 0 ? 'ADJUST_IN' : 'ADJUST_OUT', itemId, qty: Math.abs(diff), rate: it.avg_rate, date: b.date || today(), remarks: 'Physical count: system ' + it.stock + ' / counted ' + counted + (b.remarks ? ' · ' + clean(b.remarks, 300) : '') });
    res.json({ ok: true, difference: diff, txnNo: out.txnNo });
  }));

  /* ---------- parties ---------- */
  app.get('/api/inventory/parties', financeSession, wrap(async (req, res) => {
    const r = await pool.query(`SELECT p.*, (SELECT COUNT(*) FROM nsf_inv_txns t WHERE t.party_id=p.id)::int AS txns FROM nsf_inv_parties p ORDER BY p.active DESC, p.name LIMIT 2000`);
    res.json({ parties: r.rows });
  }));
  app.post('/api/inventory/parties', financeSession, wrap(async (req, res) => {
    const b = req.body || {}; const name = clean(b.name, 160);
    if (name.length < 2) throw bad(400, 'Name is required.');
    const type = ['supplier', 'beneficiary', 'donor', 'buyer', 'other'].includes(b.type) ? b.type : 'supplier';
    const r = await pool.query('INSERT INTO nsf_inv_parties(party_type,name,phone,address,notes,created_by) VALUES($1,$2,$3,$4,$5,$6) RETURNING id', [type, name, clean(b.phone, 30) || null, clean(b.address, 500) || null, clean(b.notes, 1000) || null, req.userRole]);
    log(req, 'PARTY_CREATED', 'party', r.rows[0].id, { name });
    res.status(201).json({ ok: true, id: r.rows[0].id });
  }));
  app.put('/api/inventory/parties/:id', financeSession, wrap(async (req, res) => {
    const b = req.body || {}; const name = clean(b.name, 160);
    if (name.length < 2) throw bad(400, 'Name is required.');
    const type = ['supplier', 'beneficiary', 'donor', 'buyer', 'other'].includes(b.type) ? b.type : 'supplier';
    const r = await pool.query('UPDATE nsf_inv_parties SET party_type=$2,name=$3,phone=$4,address=$5,notes=$6 WHERE id=$1 RETURNING id', [Number(req.params.id), type, name, clean(b.phone, 30) || null, clean(b.address, 500) || null, clean(b.notes, 1000) || null]);
    if (!r.rows.length) throw bad(404, 'Not found.');
    res.json({ ok: true });
  }));
  app.post('/api/inventory/parties/:id/toggle', financeSession, wrap(async (req, res) => {
    const r = await pool.query('UPDATE nsf_inv_parties SET active = NOT active WHERE id=$1 RETURNING active', [Number(req.params.id)]);
    if (!r.rows.length) throw bad(404, 'Not found.');
    res.json({ ok: true, active: r.rows[0].active });
  }));

  /* ---------- purchase requisitions (Admin approves in the Approval module) ---------- */
  app.get('/api/inventory/requisitions', financeSession, wrap(async (req, res) => {
    const r = await pool.query(`SELECT id,req_no,item_id,item_name,qty::float8 qty,unit,est_rate::float8 est_rate,est_amount::float8 est_amount,reason,needed_by,status,requested_by,admin_note,decided_at,received_txn_id,created_at FROM nsf_inv_requisitions ORDER BY id DESC LIMIT 500`);
    res.json({ requisitions: r.rows });
  }));

  function reqFields(b) {
    const itemName = clean(b.itemName, 160); if (itemName.length < 2) throw bad(400, 'Item name is required.');
    const qty = num(b.qty, 3); if (!(qty > 0) || qty > 1e9) throw bad(400, 'Quantity must be more than zero.');
    const rate = b.estRate === '' || b.estRate == null ? 0 : num(b.estRate, 2); if (!Number.isFinite(rate) || rate < 0) throw bad(400, 'Estimated rate is not valid.');
    const needed = b.neededBy && okDate(b.neededBy) ? b.neededBy : null;
    return { itemName, itemId: Number(b.itemId) || null, qty, unit: clean(b.unit, 24) || 'Nos', rate, amount: Math.round(qty * rate * 100) / 100, reason: clean(b.reason, 2000), needed };
  }
  app.post('/api/inventory/requisitions', financeSession, wrap(async (req, res) => {
    const f = reqFields(req.body || {});
    if (f.reason.length < 4) throw bad(400, 'Explain why this purchase is needed.');
    const r = await pool.query(
      `INSERT INTO nsf_inv_requisitions(req_no,item_id,item_name,qty,unit,est_rate,est_amount,reason,needed_by,requested_by)
       VALUES('REQ-' || to_char(CURRENT_DATE,'YYMM') || '-' || lpad(nextval('nsf_inv_req_seq')::text,4,'0'),$1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id,req_no`,
      [f.itemId, f.itemName, f.qty, f.unit, f.rate, f.amount, f.reason, f.needed, req.userRole]);
    log(req, 'REQUISITION_CREATED', 'requisition', r.rows[0].id, { reqNo: r.rows[0].req_no, amount: f.amount });
    res.status(201).json({ ok: true, id: r.rows[0].id, reqNo: r.rows[0].req_no });
  }));
  app.put('/api/inventory/requisitions/:id', financeSession, wrap(async (req, res) => {
    const f = reqFields(req.body || {});
    const r = await pool.query(
      `UPDATE nsf_inv_requisitions SET item_id=$2,item_name=$3,qty=$4,unit=$5,est_rate=$6,est_amount=$7,reason=$8,needed_by=$9,status='PENDING',updated_at=NOW()
       WHERE id=$1 AND status IN ('PENDING','RETURNED') RETURNING id`, [Number(req.params.id), f.itemId, f.itemName, f.qty, f.unit, f.rate, f.amount, f.reason, f.needed]);
    if (!r.rows.length) throw bad(409, 'Only pending or returned requisitions can be edited.');
    log(req, 'REQUISITION_UPDATED', 'requisition', req.params.id, {});
    res.json({ ok: true });
  }));
  app.post('/api/inventory/requisitions/:id/cancel', financeSession, wrap(async (req, res) => {
    const r = await pool.query("UPDATE nsf_inv_requisitions SET status='CANCELLED',updated_at=NOW() WHERE id=$1 AND status IN ('PENDING','RETURNED','APPROVED') RETURNING id", [Number(req.params.id)]);
    if (!r.rows.length) throw bad(409, 'This requisition can no longer be cancelled.');
    res.json({ ok: true });
  }));
  app.post('/api/inventory/requisitions/:id/decision', financeSession, financeAdmin, wrap(async (req, res) => {
    const decision = String((req.body && req.body.decision) || '').toUpperCase(); const note = clean(req.body && req.body.note, 1000);
    if (!['APPROVE', 'REJECT', 'RETURN'].includes(decision)) throw bad(400, 'Decision must be APPROVE, REJECT or RETURN.');
    if (decision !== 'APPROVE' && !note) throw bad(400, 'A note is required when rejecting or sending back.');
    const st = decision === 'APPROVE' ? 'APPROVED' : decision === 'REJECT' ? 'REJECTED' : 'RETURNED';
    const r = await pool.query("UPDATE nsf_inv_requisitions SET status=$2,admin_note=$3,decided_by='admin',decided_at=NOW(),updated_at=NOW() WHERE id=$1 AND status IN ('PENDING','RETURNED') RETURNING id,req_no", [Number(req.params.id), st, note || null]);
    if (!r.rows.length) throw bad(409, 'This requisition is no longer pending.');
    log(req, 'REQUISITION_' + st, 'requisition', r.rows[0].id, { note });
    res.json({ ok: true, status: st });
  }));
  app.delete('/api/inventory/requisitions/:id', financeSession, financeAdmin, wrap(async (req, res) => {
    const r = await pool.query("DELETE FROM nsf_inv_requisitions WHERE id=$1 AND status<>'RECEIVED' RETURNING id", [Number(req.params.id)]);
    if (!r.rows.length) throw bad(409, 'A received requisition cannot be deleted.');
    log(req, 'REQUISITION_DELETED', 'requisition', req.params.id, {});
    res.json({ ok: true });
  }));
  /* approved requisition -> stock received (creates a PURCHASE entry) */
  app.post('/api/inventory/requisitions/:id/receive', financeSession, wrap(async (req, res) => {
    const id = Number(req.params.id); const b = req.body || {};
    const q = await pool.query('SELECT * FROM nsf_inv_requisitions WHERE id=$1', [id]);
    if (!q.rows.length) throw bad(404, 'Requisition not found.');
    const rq = q.rows[0];
    if (rq.status !== 'APPROVED') throw bad(409, 'Only an approved requisition can be received.');
    let itemId = Number(b.itemId) || rq.item_id;
    if (!itemId) {
      const ex = await pool.query('SELECT id FROM nsf_inv_items WHERE lower(name)=lower($1) AND active LIMIT 1', [rq.item_name]);
      if (ex.rows.length) itemId = ex.rows[0].id;
      else {
        const code = await nextCode(pool);
        const ni = await pool.query('INSERT INTO nsf_inv_items(code,name,unit,purchase_rate,created_by) VALUES($1,$2,$3,$4,$5) RETURNING id', [code, rq.item_name, rq.unit || 'Nos', rq.est_rate, req.userRole]);
        itemId = ni.rows[0].id;
      }
    }
    const out = await postTxn(req, { type: 'PURCHASE', itemId, qty: b.qty || rq.qty, rate: b.rate != null && b.rate !== '' ? b.rate : rq.est_rate, date: b.date || today(), partyName: b.partyName, partyPhone: b.partyPhone, referenceNo: b.referenceNo, paymentMode: b.paymentMode, remarks: 'Against ' + rq.req_no + (b.remarks ? ' · ' + b.remarks : ''), requisitionId: id });
    await pool.query("UPDATE nsf_inv_requisitions SET status='RECEIVED', received_txn_id=$2, updated_at=NOW() WHERE id=$1", [id, out.id]);
    res.json({ ok: true, txnNo: out.txnNo });
  }));

  /* ---------- reports ---------- */
  app.get('/api/inventory/reports', financeSession, wrap(async (req, res) => {
    const kind = clean(req.query.kind, 20) || 'stock';
    const from = okDate(req.query.from) ? req.query.from : '1900-01-01';
    const to = okDate(req.query.to) ? req.query.to : '2999-12-31';
    if (kind === 'stock' || kind === 'lowstock' || kind === 'valuation') {
      const r = await pool.query(STOCK_SQL + ' WHERE i.active ORDER BY i.category NULLS LAST, i.name');
      let rows = r.rows;
      if (kind === 'lowstock') rows = rows.filter((x) => x.stock <= Number(x.min_stock));
      return res.json({ kind, rows: rows.map((x) => ({ code: x.code, name: x.name, category: x.category, unit: x.unit, location: x.location, in_qty: x.in_qty, out_qty: x.out_qty, stock: x.stock, min_stock: Number(x.min_stock), avg_rate: x.avg_rate, stock_value: x.stock_value })) });
    }
    if (kind === 'movement') {
      const r = await pool.query(`SELECT i.code,i.name,i.unit,
          COALESCE(SUM(CASE WHEN t.txn_date<$1 THEN t.qty*t.direction END),0)::float8 AS opening,
          COALESCE(SUM(CASE WHEN t.txn_date BETWEEN $1 AND $2 AND t.direction=1 THEN t.qty END),0)::float8 AS in_qty,
          COALESCE(SUM(CASE WHEN t.txn_date BETWEEN $1 AND $2 AND t.direction=-1 THEN t.qty END),0)::float8 AS out_qty,
          COALESCE(SUM(CASE WHEN t.txn_date<=$2 THEN t.qty*t.direction END),0)::float8 AS closing
        FROM nsf_inv_items i LEFT JOIN nsf_inv_txns t ON t.item_id=i.id AND t.status='POSTED' GROUP BY i.id ORDER BY i.name`, [from, to]);
      return res.json({ kind, rows: r.rows });
    }
    if (kind === 'distribution') {
      const r = await pool.query(`SELECT t.txn_date,t.txn_no,i.name AS item,i.unit,t.qty::float8 qty,t.party_name,t.party_phone,t.area,t.purpose,t.authorised_by,t.remarks
        FROM nsf_inv_txns t JOIN nsf_inv_items i ON i.id=t.item_id WHERE t.status='POSTED' AND t.txn_type='ISSUE' AND t.txn_date BETWEEN $1 AND $2 ORDER BY t.txn_date DESC, t.id DESC LIMIT 5000`, [from, to]);
      return res.json({ kind, rows: r.rows });
    }
    if (kind === 'purchase' || kind === 'sales') {
      const types = kind === 'purchase' ? ['PURCHASE', 'RECEIPT'] : ['SALE'];
      const r = await pool.query(`SELECT t.txn_date,t.txn_no,t.txn_type,i.name AS item,i.unit,t.qty::float8 qty,t.rate::float8 rate,t.amount::float8 amount,t.party_name,t.reference_no,t.payment_mode
        FROM nsf_inv_txns t JOIN nsf_inv_items i ON i.id=t.item_id WHERE t.status='POSTED' AND t.txn_type = ANY($3) AND t.txn_date BETWEEN $1 AND $2 ORDER BY t.txn_date DESC, t.id DESC LIMIT 5000`, [from, to, types]);
      return res.json({ kind, rows: r.rows });
    }
    if (kind === 'category') {
      const r = await pool.query(STOCK_SQL + ' WHERE i.active');
      const m = {}; r.rows.forEach((x) => { const k = x.category || 'Uncategorised'; m[k] = m[k] || { category: k, items: 0, stock_value: 0 }; m[k].items++; m[k].stock_value += x.stock_value; });
      return res.json({ kind, rows: Object.values(m).sort((a, b) => b.stock_value - a.stock_value) });
    }
    throw bad(400, 'Unknown report.');
  }));

  app.get('/api/inventory/log', financeSession, wrap(async (req, res) => {
    const r = await pool.query('SELECT id,actor_role,action,entity,entity_id,details,created_at FROM nsf_inv_log ORDER BY id DESC LIMIT 400');
    res.json({ log: r.rows });
  }));

  /* shared with the Admin Approval module */
  global.nsfInventory = { ready, pool };
};
