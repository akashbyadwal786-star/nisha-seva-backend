'use strict';
/* Nisha Seva Foundation — Impact features
   work updates ("where did my donation go"), village map, scheme finder, fundraiser pages,
   volunteer seva-hours passport, WhatsApp help bot.  Registered from nsf-growth-routes.js */
const crypto = require('crypto');

const DEFAULT_SCHEMES = [
  { id: 'pm-kisan', name: 'PM-KISAN', nameHi: 'पीएम-किसान सम्मान निधि', benefit: 'Yearly income support for farmer families, paid in instalments.', benefitHi: 'किसान परिवारों को साल में तीन किस्तों में आर्थिक सहायता।', url: 'https://pmkisan.gov.in', docs: ['Aadhaar', 'Bank passbook', 'Land records'], docsHi: ['आधार', 'बैंक पासबुक', 'ज़मीन के कागज़'], rules: { occ: ['farmer'], minAge: 18 } },
  { id: 'pm-jay', name: 'Ayushman Bharat (PM-JAY)', nameHi: 'आयुष्मान भारत (पीएम-जय)', benefit: 'Cashless hospital cover for eligible families.', benefitHi: 'पात्र परिवारों को अस्पताल में कैशलेस इलाज का बीमा।', url: 'https://pmjay.gov.in', docs: ['Aadhaar', 'Ration card'], docsHi: ['आधार', 'राशन कार्ड'], rules: { maxBand: 1 } },
  { id: 'e-shram', name: 'e-Shram card', nameHi: 'ई-श्रम कार्ड', benefit: 'Registration for unorganised workers, with access to welfare benefits.', benefitHi: 'असंगठित मज़दूरों का पंजीकरण, जिससे कल्याण योजनाओं का लाभ मिल सकता है।', url: 'https://eshram.gov.in', docs: ['Aadhaar', 'Bank account', 'Mobile linked to Aadhaar'], docsHi: ['आधार', 'बैंक खाता', 'आधार से जुड़ा मोबाइल'], rules: { occ: ['labour', 'farmer', 'homemaker', 'business', 'unemployed'], minAge: 16, maxAge: 59 } },
  { id: 'jan-suraksha', name: 'Jan Suraksha insurance & pension schemes', nameHi: 'जन सुरक्षा बीमा और पेंशन योजनाएँ', benefit: 'Low-cost accident/life insurance and pension schemes through your bank.', benefitHi: 'बैंक के ज़रिए कम खर्च वाली दुर्घटना/जीवन बीमा और पेंशन योजनाएँ।', url: 'https://jansuraksha.gov.in', docs: ['Aadhaar', 'Bank account'], docsHi: ['आधार', 'बैंक खाता'], rules: { minAge: 18, maxAge: 50 } },
  { id: 'sukanya', name: 'Sukanya Samriddhi account', nameHi: 'सुकन्या समृद्धि खाता', benefit: 'Savings account for a girl child, opened at a post office or bank.', benefitHi: 'बेटी के नाम बचत खाता, डाकघर या बैंक में खुलता है।', url: '', docs: ['Girl’s birth certificate', 'Parent ID and address proof'], docsHi: ['बेटी का जन्म प्रमाणपत्र', 'अभिभावक का पहचान व पते का प्रमाण'], rules: { girlChild: true } },
  { id: 'ujjwala', name: 'PM Ujjwala Yojana', nameHi: 'पीएम उज्ज्वला योजना', benefit: 'LPG connection support for women from eligible poor households.', benefitHi: 'पात्र गरीब परिवारों की महिलाओं को एलपीजी कनेक्शन में सहायता।', url: 'https://pmuy.gov.in', docs: ['Aadhaar', 'Ration card', 'Bank account'], docsHi: ['आधार', 'राशन कार्ड', 'बैंक खाता'], rules: { gender: 'female', minAge: 18, maxBand: 1 } },
  { id: 'nsp', name: 'National Scholarship Portal', nameHi: 'राष्ट्रीय छात्रवृत्ति पोर्टल', benefit: 'One place to apply for many central and state scholarships.', benefitHi: 'कई केंद्र और राज्य छात्रवृत्तियों के लिए आवेदन की एक जगह।', url: 'https://scholarships.gov.in', docs: ['Aadhaar', 'Marksheet', 'Income certificate', 'Bank account'], docsHi: ['आधार', 'अंकतालिका', 'आय प्रमाणपत्र', 'बैंक खाता'], rules: { occ: ['student'], maxBand: 1 } },
  { id: 'jan-dhan', name: 'Jan Dhan bank account', nameHi: 'जन धन बैंक खाता', benefit: 'A basic zero-balance bank account.', benefitHi: 'ज़ीरो बैलेंस वाला बुनियादी बैंक खाता।', url: 'https://pmjdy.gov.in', docs: ['Aadhaar or other ID'], docsHi: ['आधार या कोई पहचान-पत्र'], rules: { noBank: true } }
];
const NEEDS = { 1: 'Food', 2: 'Medicine / health', 3: 'Education', 4: 'Work', 5: 'Shelter', 6: 'Documents', 7: 'Emergency', 8: 'Other' };

module.exports = function registerImpact(o) {
  const { app, pool, requireAdmin, publicFormLimiter, ready, clean, esc, fmtDate, waSend, WA, DONATION_SITE_URL } = o;

  const tablesReady = (async () => {
    await ready;
    await pool.query(`CREATE TABLE IF NOT EXISTS nsf_updates (id BIGSERIAL PRIMARY KEY, title VARCHAR(160) NOT NULL, body TEXT NOT NULL, photo_url TEXT, village VARCHAR(100), receipts TEXT[] NOT NULL DEFAULT '{}', published BOOLEAN NOT NULL DEFAULT TRUE, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    await pool.query(`CREATE TABLE IF NOT EXISTS nsf_villages (id BIGSERIAL PRIMARY KEY, name VARCHAR(100) NOT NULL, district VARCHAR(100), lat NUMERIC(9,6) NOT NULL, lng NUMERIC(9,6) NOT NULL, families INT NOT NULL DEFAULT 0, summary TEXT, photo_url TEXT, published BOOLEAN NOT NULL DEFAULT TRUE, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    await pool.query(`CREATE TABLE IF NOT EXISTS nsf_fundraisers (id BIGSERIAL PRIMARY KEY, slug VARCHAR(90) UNIQUE NOT NULL, title VARCHAR(140) NOT NULL, story TEXT NOT NULL, goal NUMERIC(12,2) NOT NULL, owner_name VARCHAR(90) NOT NULL, owner_phone VARCHAR(15) NOT NULL, status VARCHAR(12) NOT NULL DEFAULT 'PENDING', created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    await pool.query(`CREATE TABLE IF NOT EXISTS nsf_vol_hours (id BIGSERIAL PRIMARY KEY, vol_id VARCHAR(40) NOT NULL, vol_name VARCHAR(90) NOT NULL, phone VARCHAR(15) NOT NULL, hours NUMERIC(6,2) NOT NULL CHECK (hours > 0 AND hours <= 24), work VARCHAR(200) NOT NULL, area VARCHAR(60), work_date DATE NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    await pool.query(`CREATE TABLE IF NOT EXISTS nsf_wa_sessions (phone VARCHAR(15) PRIMARY KEY, step VARCHAR(16) NOT NULL, data JSONB NOT NULL DEFAULT '{}', updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    await pool.query('ALTER TABLE donations ADD COLUMN IF NOT EXISTS fundraiser_id BIGINT');
  })();
  tablesReady.catch((e) => console.error('IMPACT INIT ERROR', e));

  const tenDigits = (p) => String(p || '').replace(/\D/g, '').slice(-10);
  const goodPhone = (p) => /^[6-9]\d{9}$/.test(tenDigits(p));
  const url = (u) => { const s = String(u || '').trim().slice(0, 600); return /^(https?:\/\/|\/|uploads\/|data:image\/)/i.test(s) ? s : ''; };
  const publicUrl = (u) => (u && /^https?:|^data:/.test(u) ? u : u ? `${String(o.PUBLIC_BASE_URL || '').replace(/\/$/, '')}/${String(u).replace(/^\//, '')}` : '');
  const maskFirst = (n) => { const p = clean(n, 90).split(' ')[0] || ''; return p; };

  /* ---------------- public: impact feed + villages ---------------- */
  app.get('/api/public/impact', async (req, res) => {
    try {
      const payload = await (global.nsfMemo || ((k, t, f) => f()))('publicImpactFeed', 60000, async () => {
      await tablesReady;
      const [u, v] = await Promise.all([
        pool.query('SELECT id,title,body,photo_url,village,created_at FROM nsf_updates WHERE published=TRUE ORDER BY created_at DESC LIMIT 12'),
        pool.query('SELECT id,name,district,lat,lng,families,summary,photo_url FROM nsf_villages WHERE published=TRUE ORDER BY families DESC, name LIMIT 200')
      ]);
      return ({
        updates: u.rows.map((x) => ({ id: x.id, title: x.title, body: x.body, photo: publicUrl(x.photo_url), village: x.village || '', date: fmtDate(x.created_at) })),
        villages: v.rows.map((x) => ({ id: x.id, name: x.name, district: x.district || '', lat: Number(x.lat), lng: Number(x.lng), families: x.families, summary: x.summary || '', photo: publicUrl(x.photo_url) })),
        stats: { villages: v.rows.length, families: v.rows.reduce((a, x) => a + x.families, 0) }
      });
      });
      res.set('Cache-Control', 'public, max-age=120').json(payload);
    } catch (e) { console.error('IMPACT FEED ERROR', e); res.json({ updates: [], villages: [], stats: { villages: 0, families: 0 } }); }
  });

  /* ---------------- schemes ---------------- */
  function sanitizeSchemes(list) {
    const out = [];
    (Array.isArray(list) ? list : []).slice(0, 60).forEach((s, i) => {
      const name = clean(s && s.name, 120); if (!name) return;
      const r = (s && s.rules) || {}; const rules = {};
      if (Number.isInteger(+r.minAge) && r.minAge !== '' && r.minAge != null) rules.minAge = Math.max(0, Math.min(120, +r.minAge));
      if (Number.isInteger(+r.maxAge) && r.maxAge !== '' && r.maxAge != null) rules.maxAge = Math.max(0, Math.min(120, +r.maxAge));
      if (['male', 'female'].includes(r.gender)) rules.gender = r.gender;
      if (Array.isArray(r.occ)) rules.occ = r.occ.map((x) => clean(x, 20)).filter(Boolean).slice(0, 10);
      if (r.maxBand === 0 || r.maxBand === 1) rules.maxBand = r.maxBand;
      if (r.girlChild === true) rules.girlChild = true;
      if (r.noBank === true) rules.noBank = true;
      const list2 = (a) => (Array.isArray(a) ? a.map((x) => clean(x, 120)).filter(Boolean).slice(0, 12) : []);
      out.push({ id: clean(s.id, 40) || ('s' + (i + 1)), name, nameHi: clean(s.nameHi, 120), benefit: clean(s.benefit, 400), benefitHi: clean(s.benefitHi, 400), url: url(s.url), docs: list2(s.docs), docsHi: list2(s.docsHi), rules });
    });
    return out;
  }
  async function getSchemes() {
    await tablesReady;
    const r = await pool.query("SELECT v,updated_at FROM nsf_kv WHERE k='schemes'");
    if (r.rows.length && Array.isArray(r.rows[0].v)) return { schemes: r.rows[0].v, updated: fmtDate(r.rows[0].updated_at), custom: true };
    return { schemes: DEFAULT_SCHEMES, updated: '', custom: false };
  }
  app.get('/api/public/schemes', async (req, res) => {
    try { const s = await getSchemes(); res.set('Cache-Control', 'public, max-age=300').json(s); } catch (e) { res.json({ schemes: DEFAULT_SCHEMES, updated: '', custom: false }); }
  });
  app.get('/api/admin/schemes', requireAdmin, async (req, res) => { try { res.set('Cache-Control', 'no-store').json(await getSchemes()); } catch (e) { res.status(500).json({ error: 'Could not load schemes.' }); } });
  app.put('/api/admin/schemes', requireAdmin, async (req, res) => {
    try {
      await tablesReady; const s = sanitizeSchemes(req.body && req.body.schemes);
      if (!s.length) return res.status(400).json({ error: 'At least one scheme with a name is required.' });
      await pool.query("INSERT INTO nsf_kv(k,v,updated_at) VALUES('schemes',$1::jsonb,NOW()) ON CONFLICT (k) DO UPDATE SET v=EXCLUDED.v,updated_at=NOW()", [JSON.stringify(s)]);
      res.json(await getSchemes());
    } catch (e) { console.error('SCHEMES SAVE ERROR', e); res.status(500).json({ error: 'Could not save schemes.' }); }
  });

  /* ---------------- admin: updates + villages ---------------- */
  function updateFields(b) {
    const title = clean(b.title, 160), body = String(b.body || '').trim().slice(0, 3000);
    if (title.length < 3 || body.length < 5) return null;
    const receipts = String(b.receipts || '').split(/[\s,;]+/).map((x) => x.trim().toUpperCase()).filter((x) => /^NSF-\d{4}-[A-F0-9]{8}$/.test(x)).slice(0, 200);
    return { title, body, photo: url(b.photoUrl), village: clean(b.village, 100), receipts, published: b.published !== false && b.published !== 'false' };
  }
  app.get('/api/admin/updates', requireAdmin, async (req, res) => {
    try { await tablesReady; const r = await pool.query('SELECT * FROM nsf_updates ORDER BY created_at DESC LIMIT 200'); res.set('Cache-Control', 'no-store').json({ updates: r.rows }); } catch (e) { res.status(500).json({ error: 'Could not load updates.' }); }
  });
  app.post('/api/admin/updates', requireAdmin, async (req, res) => {
    try {
      await tablesReady; const f = updateFields(req.body || {}); if (!f) return res.status(400).json({ error: 'Title (3+ chars) and details are required.' });
      const r = await pool.query('INSERT INTO nsf_updates(title,body,photo_url,village,receipts,published) VALUES($1,$2,$3,$4,$5,$6) RETURNING *', [f.title, f.body, f.photo || null, f.village || null, f.receipts, f.published]);
      res.status(201).json({ update: r.rows[0] });
    } catch (e) { console.error('UPDATE CREATE ERROR', e); res.status(500).json({ error: 'Could not save the update.' }); }
  });
  app.put('/api/admin/updates/:id', requireAdmin, async (req, res) => {
    try {
      await tablesReady; if (!/^\d+$/.test(String(req.params.id))) return res.status(400).json({ error: 'Invalid id.' });
      const f = updateFields(req.body || {}); if (!f) return res.status(400).json({ error: 'Title (3+ chars) and details are required.' });
      const r = await pool.query('UPDATE nsf_updates SET title=$2,body=$3,photo_url=$4,village=$5,receipts=$6,published=$7 WHERE id=$1 RETURNING *', [req.params.id, f.title, f.body, f.photo || null, f.village || null, f.receipts, f.published]);
      if (!r.rows.length) return res.status(404).json({ error: 'Not found.' }); res.json({ update: r.rows[0] });
    } catch (e) { res.status(500).json({ error: 'Could not update.' }); }
  });
  app.delete('/api/admin/updates/:id', requireAdmin, async (req, res) => {
    try { await tablesReady; if (!/^\d+$/.test(String(req.params.id))) return res.status(400).json({ error: 'Invalid id.' }); await pool.query('DELETE FROM nsf_updates WHERE id=$1', [req.params.id]); res.json({ ok: true }); } catch (e) { res.status(500).json({ error: 'Could not delete.' }); }
  });
  app.post('/api/admin/updates/:id/broadcast', requireAdmin, async (req, res) => {
    try {
      await tablesReady; const tpl = process.env.WHATSAPP_UPDATE_TEMPLATE || '';
      if (!WA.token || !WA.phoneId || !tpl) return res.status(400).json({ error: 'WhatsApp is not configured: set WHATSAPP_TOKEN, WHATSAPP_PHONE_ID and WHATSAPP_UPDATE_TEMPLATE in Hostinger.' });
      const u = (await pool.query('SELECT id,title FROM nsf_updates WHERE id=$1 AND published=TRUE', [req.params.id])).rows[0]; if (!u) return res.status(404).json({ error: 'Update not found or not published.' });
      const people = await pool.query("SELECT DISTINCT ON (donor_phone) donor_name,donor_phone FROM donor_pledges WHERE status='ACTIVE' ORDER BY donor_phone");
      let sent = 0, failed = 0; const link = `${String(DONATION_SITE_URL || '').replace(/\/$/, '')}/#work`;
      for (const p of people.rows) { const r = await waSend(p.donor_phone, tpl, [clean(p.donor_name, 40), clean(u.title, 60), link]); if (r.ok) sent++; else failed++; }
      res.json({ sent, failed, total: people.rows.length });
    } catch (e) { console.error('BROADCAST ERROR', e); res.status(500).json({ error: 'Broadcast failed.' }); }
  });
  function villageFields(b) {
    const name = clean(b.name, 100), lat = Number(b.lat), lng = Number(b.lng);
    if (name.length < 2 || !(lat >= 6 && lat <= 38) || !(lng >= 68 && lng <= 98)) return null;
    return { name, district: clean(b.district, 100), lat, lng, families: Math.max(0, Math.min(100000, parseInt(b.families, 10) || 0)), summary: String(b.summary || '').trim().slice(0, 800), photo: url(b.photoUrl), published: b.published !== false && b.published !== 'false' };
  }
  app.get('/api/admin/villages', requireAdmin, async (req, res) => { try { await tablesReady; res.set('Cache-Control', 'no-store').json({ villages: (await pool.query('SELECT * FROM nsf_villages ORDER BY name')).rows }); } catch (e) { res.status(500).json({ error: 'Could not load villages.' }); } });
  app.post('/api/admin/villages', requireAdmin, async (req, res) => {
    try {
      await tablesReady; const f = villageFields(req.body || {}); if (!f) return res.status(400).json({ error: 'Village name and valid India latitude (6–38) / longitude (68–98) are required.' });
      const r = await pool.query('INSERT INTO nsf_villages(name,district,lat,lng,families,summary,photo_url,published) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *', [f.name, f.district || null, f.lat, f.lng, f.families, f.summary || null, f.photo || null, f.published]);
      res.status(201).json({ village: r.rows[0] });
    } catch (e) { res.status(500).json({ error: 'Could not save the village.' }); }
  });
  app.put('/api/admin/villages/:id', requireAdmin, async (req, res) => {
    try {
      await tablesReady; if (!/^\d+$/.test(String(req.params.id))) return res.status(400).json({ error: 'Invalid id.' });
      const f = villageFields(req.body || {}); if (!f) return res.status(400).json({ error: 'Village name and valid India latitude (6–38) / longitude (68–98) are required.' });
      const r = await pool.query('UPDATE nsf_villages SET name=$2,district=$3,lat=$4,lng=$5,families=$6,summary=$7,photo_url=$8,published=$9 WHERE id=$1 RETURNING *', [req.params.id, f.name, f.district || null, f.lat, f.lng, f.families, f.summary || null, f.photo || null, f.published]);
      if (!r.rows.length) return res.status(404).json({ error: 'Not found.' }); res.json({ village: r.rows[0] });
    } catch (e) { res.status(500).json({ error: 'Could not update.' }); }
  });
  app.delete('/api/admin/villages/:id', requireAdmin, async (req, res) => {
    try { await tablesReady; if (!/^\d+$/.test(String(req.params.id))) return res.status(400).json({ error: 'Invalid id.' }); await pool.query('DELETE FROM nsf_villages WHERE id=$1', [req.params.id]); res.json({ ok: true }); } catch (e) { res.status(500).json({ error: 'Could not delete.' }); }
  });

  /* ---------------- fundraiser pages ---------------- */
  const slugify = (t) => clean(t, 60).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'fundraiser';
  app.post('/api/public/fundraisers', publicFormLimiter, async (req, res) => {
    try {
      await tablesReady; const b = req.body || {};
      const name = clean(b.name, 90), title = clean(b.title, 140), story = String(b.story || '').trim().slice(0, 2000), goal = Math.round(Number(b.goal));
      if (name.length < 2 || title.length < 5 || story.length < 20) return res.status(400).json({ error: 'Name, a title (5+ chars) and a story (20+ chars) are required.' });
      if (!goodPhone(b.phone)) return res.status(400).json({ error: 'Enter a valid 10-digit mobile number.' });
      if (!(goal >= 500 && goal <= 5000000)) return res.status(400).json({ error: 'Goal must be between ₹500 and ₹50,00,000.' });
      const pend = await pool.query("SELECT COUNT(*)::int AS n FROM nsf_fundraisers WHERE owner_phone=$1 AND status='PENDING'", [tenDigits(b.phone)]);
      if (pend.rows[0].n >= 3) return res.status(429).json({ error: 'You already have pages waiting for approval. Please wait for them to be reviewed.' });
      const slug = slugify(title) + '-' + crypto.randomBytes(2).toString('hex');
      await pool.query('INSERT INTO nsf_fundraisers(slug,title,story,goal,owner_name,owner_phone) VALUES($1,$2,$3,$4,$5,$6)', [slug, title, story, goal, name, tenDigits(b.phone)]);
      res.status(201).json({ ok: true, message: 'Your page was sent for approval. We will message you on WhatsApp / SMS once it is live.' });
    } catch (e) { console.error('FUNDRAISER CREATE ERROR', e); res.status(500).json({ error: 'Could not submit your page.' }); }
  });
  app.get('/api/public/fundraisers/:slug', async (req, res) => {
    try {
      await tablesReady; const f = (await pool.query("SELECT id,slug,title,story,goal,owner_name,status,created_at FROM nsf_fundraisers WHERE slug=$1 AND status IN ('APPROVED','CLOSED')", [String(req.params.slug || '').slice(0, 90)])).rows[0];
      if (!f) return res.status(404).json({ error: 'This page was not found.' });
      const s = (await pool.query("SELECT COALESCE(SUM(amount),0)::numeric(14,2) AS raised, COUNT(*)::int AS n FROM donations WHERE fundraiser_id=$1 AND payment_status='PAID'", [f.id])).rows[0];
      const w = (await pool.query("SELECT donor_name FROM donations WHERE fundraiser_id=$1 AND payment_status='PAID' AND show_on_wall=TRUE ORDER BY id DESC LIMIT 20", [f.id])).rows;
      res.set('Cache-Control', 'no-store').json({ slug: f.slug, title: f.title, story: f.story, goal: Number(f.goal), owner: maskFirst(f.owner_name), status: f.status, raised: Number(s.raised), donors: s.n, names: w.map((x) => clean(x.donor_name, 60)) });
    } catch (e) { res.status(500).json({ error: 'Could not load this page.' }); }
  });
  app.get('/api/admin/fundraisers', requireAdmin, async (req, res) => {
    try {
      await tablesReady; const r = await pool.query("SELECT f.id,f.slug,f.title,f.story,f.goal,f.owner_name,f.owner_phone,f.status,f.created_at,COALESCE((SELECT SUM(amount) FROM donations d WHERE d.fundraiser_id=f.id AND d.payment_status='PAID'),0) AS raised FROM nsf_fundraisers f ORDER BY (f.status='PENDING') DESC, f.created_at DESC LIMIT 300");
      res.set('Cache-Control', 'no-store').json({ fundraisers: r.rows.map((x) => ({ ...x, goal: Number(x.goal), raised: Number(x.raised) })) });
    } catch (e) { res.status(500).json({ error: 'Could not load fundraisers.' }); }
  });
  app.post('/api/admin/fundraisers/:id/decision', requireAdmin, async (req, res) => {
    try {
      await tablesReady; if (!/^\d+$/.test(String(req.params.id))) return res.status(400).json({ error: 'Invalid id.' });
      const map = { approve: 'APPROVED', reject: 'REJECTED', close: 'CLOSED' }; const to = map[String((req.body || {}).decision || '').toLowerCase()];
      if (!to) return res.status(400).json({ error: 'Decision must be approve, reject or close.' });
      const r = await pool.query('UPDATE nsf_fundraisers SET status=$2 WHERE id=$1 RETURNING slug,title,owner_name,owner_phone,status', [req.params.id, to]);
      if (!r.rows.length) return res.status(404).json({ error: 'Not found.' });
      res.json({ fundraiser: r.rows[0], link: `${String(DONATION_SITE_URL || '').replace(/\/$/, '')}/?f=${r.rows[0].slug}#fundraiser` });
    } catch (e) { res.status(500).json({ error: 'Could not save the decision.' }); }
  });

  /* ---------------- volunteer seva-hours passport ---------------- */
  const BADGES = [[10, 'Seva Starter', 'सेवा आरंभ'], [25, 'Seva Friend', 'सेवा मित्र'], [50, 'Seva Champion', 'सेवा वीर'], [100, 'Seva Ratna', 'सेवा रत्न'], [250, 'Seva Shiromani', 'सेवा शिरोमणि']];
  function badgesFor(total, areas) {
    const b = BADGES.filter((x) => total >= x[0]).map((x) => ({ hours: x[0], en: x[1], hi: x[2] }));
    Object.entries(areas || {}).forEach(([a, h]) => { if (h >= 20) b.push({ hours: h, en: `${a} Specialist`, hi: `${a} विशेषज्ञ` }); });
    return b;
  }
  async function passportOf(volId, phone) {
    const r = await pool.query('SELECT vol_name,hours,work,area,work_date FROM nsf_vol_hours WHERE vol_id=$1' + (phone ? ' AND phone=$2' : '') + ' ORDER BY work_date DESC,id DESC LIMIT 500', phone ? [volId, phone] : [volId]);
    if (!r.rows.length) return null;
    const total = r.rows.reduce((a, x) => a + Number(x.hours), 0), areas = {};
    r.rows.forEach((x) => { if (x.area) areas[x.area] = (areas[x.area] || 0) + Number(x.hours); });
    return { name: r.rows[0].vol_name, total: Math.round(total * 100) / 100, badges: badgesFor(total, areas), entries: r.rows.slice(0, 100).map((x) => ({ hours: Number(x.hours), work: x.work, area: x.area || '', date: fmtDate(x.work_date) })) };
  }
  const volKey = (v) => String(v || '').trim().toUpperCase().replace(/[^A-Z0-9\-_/]/g, '').slice(0, 40);
  app.post('/api/passport', publicFormLimiter, async (req, res) => {
    try {
      await tablesReady; const id = volKey((req.body || {}).volId), ph = tenDigits((req.body || {}).phone);
      if (!id || !goodPhone(ph)) return res.status(400).json({ error: 'Enter your Volunteer ID and the 10-digit mobile number you registered with.' });
      const p = await passportOf(id, ph); if (!p) return res.status(404).json({ error: 'No seva hours found for this ID and mobile number yet.' });
      res.set('Cache-Control', 'no-store').json({ volId: id, ...p, verifyUrl: `${String(DONATION_SITE_URL || '').replace(/\/$/, '')}/?passport=${encodeURIComponent(id)}#passport` });
    } catch (e) { res.status(500).json({ error: 'Could not load the passport.' }); }
  });
  app.get('/api/public/passport-verify/:id', publicFormLimiter, async (req, res) => {
    try {
      await tablesReady; const id = volKey(req.params.id); const p = id && await passportOf(id, null);
      if (!p) return res.status(404).json({ valid: false });
      const parts = p.name.split(' ').filter(Boolean);
      res.set('Cache-Control', 'no-store').json({ valid: true, volId: id, name: parts[0] + (parts[1] ? ' ' + parts[parts.length - 1][0] + '.' : ''), total: p.total, badges: p.badges });
    } catch (e) { res.status(500).json({ valid: false }); }
  });
  app.get('/api/admin/vol-hours', requireAdmin, async (req, res) => { try { await tablesReady; res.set('Cache-Control', 'no-store').json({ hours: (await pool.query('SELECT * FROM nsf_vol_hours ORDER BY created_at DESC LIMIT 300')).rows }); } catch (e) { res.status(500).json({ error: 'Could not load hours.' }); } });
  async function resolveVolId(phone, name) {
    const ph = tenDigits(phone);
    try {
      const v = await pool.query("SELECT id,data FROM volunteers WHERE regexp_replace(coalesce(data->>'phone',data->>'mobile',data->>'mobileNumber',''),'[^0-9]','','g') IN ($1,'91'||$1) ORDER BY id DESC LIMIT 1", [ph]);
      if (v.rows.length) { const d = v.rows[0].data || {}; return volKey(d.volunteerId || ('NSF-V-' + String(v.rows[0].id).padStart(5, '0'))); }
    } catch (e) { /* volunteers table may not exist yet */ }
    const h = await pool.query('SELECT vol_id FROM nsf_vol_hours WHERE phone=$1 ORDER BY id LIMIT 1', [ph]);
    if (h.rows.length) return h.rows[0].vol_id;
    const n = await pool.query("SELECT COUNT(DISTINCT vol_id)::int AS n FROM nsf_vol_hours WHERE vol_id LIKE 'NSF-SV-%'");
    return 'NSF-SV-' + String(n.rows[0].n + 1).padStart(4, '0');
  }
  app.get('/api/admin/volunteer-lookup', requireAdmin, async (req, res) => {
    try {
      const r = await pool.query("SELECT id,data FROM volunteers WHERE lower(coalesce(data->>'status','')) IN ('approved','active','verified') ORDER BY id DESC LIMIT 500");
      res.set('Cache-Control', 'no-store').json({ volunteers: r.rows.map((x) => { const d = x.data || {}; return { volId: volKey(d.volunteerId || ('NSF-V-' + String(x.id).padStart(5, '0'))), name: clean(d.name || d.fullName || d.volunteerName || '', 90), phone: tenDigits(d.phone || d.mobile || d.mobileNumber || '') }; }).filter((x) => x.name) });
    } catch (e) { res.json({ volunteers: [] }); }
  });
  app.post('/api/admin/vol-hours', requireAdmin, async (req, res) => {
    try {
      await tablesReady; const b = req.body || {}; if (!String(b.volId || '').trim() && goodPhone(b.phone)) b.volId = await resolveVolId(b.phone, b.name);
      const id = volKey(b.volId), name = clean(b.name, 90), hours = Number(b.hours), work = clean(b.work, 200), date = /^\d{4}-\d{2}-\d{2}$/.test(String(b.date || '')) ? b.date : null;
      if (!id || name.length < 2 || !goodPhone(b.phone) || !(hours > 0 && hours <= 24) || work.length < 3 || !date) return res.status(400).json({ error: 'Volunteer ID, name, mobile, hours (0–24), work and date are required.' });
      const r = await pool.query('INSERT INTO nsf_vol_hours(vol_id,vol_name,phone,hours,work,area,work_date) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *', [id, name, tenDigits(b.phone), hours, work, clean(b.area, 60) || null, date]);
      res.status(201).json({ entry: r.rows[0] });
    } catch (e) { res.status(500).json({ error: 'Could not save the entry.' }); }
  });
  app.delete('/api/admin/vol-hours/:id', requireAdmin, async (req, res) => { try { await tablesReady; if (!/^\d+$/.test(String(req.params.id))) return res.status(400).json({ error: 'Invalid id.' }); await pool.query('DELETE FROM nsf_vol_hours WHERE id=$1', [req.params.id]); res.json({ ok: true }); } catch (e) { res.status(500).json({ error: 'Could not delete.' }); } });

  /* ---------------- WhatsApp help bot (inbound) ---------------- */
  const MENU = 'नमस्ते 🙏 निशा सेवा फाउंडेशन में आपका स्वागत है।\nआपको किस चीज़ की मदद चाहिए? सिर्फ़ नंबर भेजें:\n1 भोजन\n2 दवा / स्वास्थ्य\n3 पढ़ाई\n4 रोज़गार\n5 घर / आश्रय\n6 पहचान-पत्र / कागज़ात\n7 आपातकाल\n8 कुछ और\n(रद्द करने के लिए 0 भेजें)\n\nHello! Which help do you need? Reply with a number 1–8 (0 to cancel).';
  async function botStep(phone, text) {
    const t = String(text || '').trim();
    const row = (await pool.query("SELECT step,data FROM nsf_wa_sessions WHERE phone=$1 AND updated_at > NOW() - INTERVAL '24 hours'", [phone])).rows[0];
    const save = (step, data) => pool.query('INSERT INTO nsf_wa_sessions(phone,step,data,updated_at) VALUES($1,$2,$3::jsonb,NOW()) ON CONFLICT (phone) DO UPDATE SET step=EXCLUDED.step,data=EXCLUDED.data,updated_at=NOW()', [phone, step, JSON.stringify(data)]);
    if (t === '0' || /^(cancel|रद्द|stop)$/i.test(t)) { await pool.query('DELETE FROM nsf_wa_sessions WHERE phone=$1', [phone]); return 'ठीक है, रद्द कर दिया। फिर से शुरू करने के लिए कोई भी संदेश भेजें। 🙏\nCancelled. Send any message to start again.'; }
    if (!row || row.step === 'done') { await save('need', {}); return MENU; }
    const d = row.data || {};
    if (row.step === 'need') {
      const n = parseInt(t, 10); if (!(n >= 1 && n <= 8)) return 'कृपया 1 से 8 के बीच का नंबर भेजें।\nPlease reply with a number from 1 to 8.';
      await save('name', { need: n });
      return (n === 7 ? '🆘 अगर जान को ख़तरा है तो अभी 112 पर कॉल करें।\n\n' : '') + 'आपका नाम बताइए?\nWhat is your name?';
    }
    if (row.step === 'name') { const name = clean(t, 90); if (name.length < 2) return 'कृपया अपना नाम लिखें।'; await save('area', { ...d, name }); return 'आप किस गाँव / इलाके में रहते हैं?\nWhich village / area are you in?'; }
    if (row.step === 'area') { const area = clean(t, 100); if (area.length < 2) return 'कृपया गाँव या इलाके का नाम लिखें।'; await save('details', { ...d, area }); return 'एक-दो लाइन में बताइए क्या चाहिए। (न बताना हो तो "skip" लिखें)\nTell us in a line or two what you need (or send "skip").'; }
    if (row.step === 'details') {
      const extra = /^(skip|छोड़ें|नहीं)$/i.test(t) ? '' : clean(t, 600);
      const need = NEEDS[d.need] || 'Other';
      const referenceId = 'NSF-' + Date.now().toString(36).toUpperCase() + '-' + crypto.randomBytes(3).toString('hex').toUpperCase();
      const details = `[WhatsApp bot] Need: ${need}.${extra ? ' Note: ' + extra : ''}`;
      await (o.getCommunityReady ? o.getCommunityReady() : Promise.resolve());
      await pool.query('INSERT INTO community_help_requests (reference_id,name,phone,request_type,area,details) VALUES ($1,$2,$3,$4,$5,$6)', [referenceId, d.name, phone, 'help', d.area, details.length >= 10 ? details : details + ' (details not given)']);
      await save('done', {});
      return `धन्यवाद ${d.name} 🙏\nआपका अनुरोध दर्ज हो गया है। संदर्भ संख्या: ${referenceId}\nहमारी टीम जल्द संपर्क करेगी।\n\nThank you. Your request is recorded. Reference: ${referenceId}.`;
    }
    await save('need', {}); return MENU;
  }
  async function waText(to, body) {
    if (!WA.token || !WA.phoneId) return { ok: false };
    try {
      const r = await fetch(`https://graph.facebook.com/v20.0/${encodeURIComponent(WA.phoneId)}/messages`, { method: 'POST', headers: { Authorization: 'Bearer ' + WA.token, 'content-type': 'application/json' }, body: JSON.stringify({ messaging_product: 'whatsapp', to: '91' + to, type: 'text', text: { body: String(body).slice(0, 3800) } }) });
      return { ok: r.ok };
    } catch (e) { return { ok: false }; }
  }
  const verifyKey = () => process.env.WHATSAPP_VERIFY_TOKEN || '';
  const keyOk = (k) => { const v = verifyKey(), a = Buffer.from(String(k || '')), b = Buffer.from(v); return v.length >= 8 && a.length === b.length && crypto.timingSafeEqual(a, b); };
  app.get('/api/whatsapp/webhook/:key', (req, res) => {
    if (keyOk(req.params.key) && req.query['hub.mode'] === 'subscribe' && keyOk(req.query['hub.verify_token'])) return res.status(200).send(String(req.query['hub.challenge'] || ''));
    return res.status(403).send('Forbidden');
  });
  app.post('/api/whatsapp/webhook/:key', async (req, res) => {
    if (!keyOk(req.params.key)) return res.status(403).send('Forbidden');
    res.status(200).json({ ok: true });
    try {
      await tablesReady;
      const msgs = [];
      ((req.body && req.body.entry) || []).forEach((en) => (en.changes || []).forEach((ch) => ((ch.value && ch.value.messages) || []).forEach((m) => msgs.push(m))));
      for (const m of msgs.slice(0, 10)) {
        const phone = tenDigits(m.from); if (!goodPhone(phone)) continue;
        const text = m.type === 'text' ? (m.text && m.text.body) : (m.type === 'button' ? (m.button && m.button.text) : (m.type === 'interactive' ? ((m.interactive && ((m.interactive.button_reply && m.interactive.button_reply.title) || (m.interactive.list_reply && m.interactive.list_reply.title))) || '') : ''));
        const reply = await botStep(phone, text || 'hi'); await waText(phone, reply);
      }
    } catch (e) { console.error('WA BOT ERROR', e); }
  });

  return { botStep, sanitizeSchemes, DEFAULT_SCHEMES, badgesFor, tablesReady };
};
