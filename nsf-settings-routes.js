/* =========================================================
   NSF Website Settings Engine  (additive module — touches no existing table or route)
   Storage : nsf_kv (key 'site_settings')  +  nsf_settings_versions (history)
   Rule    : an EMPTY value always means "use the website's built-in text", so a missing,
             broken or reset setting can never blank the public site.
   Access  : admin (Master Admin) only for every /api/site-settings* route.
   ========================================================= */
const SCHEMA = {
  general: {
    title: 'General', fields: {
      orgName: { t: 'text', max: 120 }, tagline: { t: 'text', max: 200 },
      phone: { t: 'phone' }, whatsapp: { t: 'phone' }, email: { t: 'email' },
      address: { t: 'text', max: 400 }, regNumbers: { t: 'text', max: 300 }
    }
  },
  header: {
    title: 'Header & Navigation', fields: {
      donateLabel: { t: 'text', max: 30 }, adminLabel: { t: 'text', max: 30 }, showAdminButton: { t: 'bool' }
    }
  },
  footer: {
    title: 'Footer', fields: {
      about: { t: 'text', max: 500 }, copyright: { t: 'text', max: 200 }
    }
  },
  social: {
    title: 'Social Media', fields: {
      instagram: { t: 'url' }, facebook: { t: 'url' }, youtube: { t: 'url' }, twitter: { t: 'url' }, linkedin: { t: 'url' }
    }
  },
  seo: {
    title: 'SEO', fields: {
      title: { t: 'text', max: 120 }, description: { t: 'text', max: 320 }, keywords: { t: 'text', max: 300 }, ogImage: { t: 'url' }
    }
  },
  legal: {
    title: 'Legal & Compliance', fields: {
      privacy: { t: 'long', max: 20000 }, terms: { t: 'long', max: 20000 }, refund: { t: 'long', max: 20000 }
    }
  },
  analytics: {
    title: 'Analytics', fields: { gaId: { t: 'gaid' } }
  },
  announcement: {
    title: 'Announcement Banner', fields: {
      enabled: { t: 'bool' }, text: { t: 'text', max: 300 }, linkLabel: { t: 'text', max: 40 }, link: { t: 'url' }
    }
  },
  maintenance: {
    title: 'Maintenance Mode', fields: {
      enabled: { t: 'bool' }, message: { t: 'text', max: 400 }, backAt: { t: 'text', max: 80 }
    }
  }
};
const SENSITIVE_SECTIONS = new Set(['maintenance']);

function cleanValue(def, raw) {
  if (def.t === 'bool') return raw === true || raw === 'true' || raw === 1 || raw === '1';
  let v = typeof raw === 'string' ? raw.replace(/\u0000/g, '').trim() : (raw == null ? '' : String(raw).trim());
  if (!v) return '';
  const max = def.max || 500;
  if (def.t === 'phone') {
    const d = v.replace(/[^\d+]/g, '');
    if (d.replace(/\D/g, '').length < 7 || d.replace(/\D/g, '').length > 15) throw new Error('फ़ोन नंबर सही नहीं है');
    return d.slice(0, 20);
  }
  if (def.t === 'email') {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) || v.length > 160) throw new Error('Email सही नहीं है');
    return v.toLowerCase();
  }
  if (def.t === 'url') {
    if (!/^https:\/\/[^\s<>"']+$/i.test(v) || v.length > 600) throw new Error('लिंक https:// से शुरू होना चाहिए');
    return v;
  }
  if (def.t === 'gaid') {
    v = v.toUpperCase();
    if (!/^(G|GT|AW)-[A-Z0-9]{4,14}$/.test(v) && !/^GTM-[A-Z0-9]{4,10}$/.test(v)) throw new Error('ID सही नहीं है (जैसे G-ABC123XYZ)');
    return v;
  }
  if (def.t === 'long') return v.slice(0, max);
  return v.replace(/[\r\n]+/g, ' ').slice(0, max);
}

function sanitizeSection(section, values) {
  const spec = SCHEMA[section];
  if (!spec) throw new Error('Unknown settings section');
  const out = {};
  for (const [k, def] of Object.entries(spec.fields)) {
    if (!values || !Object.prototype.hasOwnProperty.call(values, k)) continue;
    const label = k;
    try { out[k] = cleanValue(def, values[k]); }
    catch (e) { throw new Error(label + ': ' + e.message); }
  }
  return out;
}


/* Starter text — saved ONCE per section, only if that section has never been saved.
   It never overwrites anything the admin has entered; edit or reset it any time from Website Settings. */
const CONTACT = 'Nisha Seva Foundation, Plot No. 4-5, Vinayak Vihar Colony, near Boys Hostel, Jamwaramgarh, Jaipur, Rajasthan 303109 · Email: nishasevafoundation@gmail.com · Phone: +91 75686 60017';
const SEED = {
  seo: {
    title: 'Nisha Seva Foundation | निशा सेवा फाउंडेशन, Jaipur — Donate, Volunteer, Transparency (12A & 80G)',
    description: 'Nisha Seva Foundation, Jaipur — शिक्षा, स्वास्थ्य, महिला व बाल कल्याण के लिए काम करने वाली पंजीकृत संस्था। सुरक्षित ऑनलाइन दान, 12A/80G, पारदर्शिता और रसीद-जाँच। Donate or volunteer today.',
    keywords: 'Nisha Seva Foundation, NGO Jaipur, निशा सेवा फाउंडेशन, donate online, 80G donation, 12A NGO, volunteer Jaipur, student internship, women and child welfare, education NGO Rajasthan'
  },
  legal: {
    privacy:
`PRIVACY POLICY / गोपनीयता नीति
Nisha Seva Foundation (“हम”, “संस्था”)

हम आपकी जानकारी का सम्मान करते हैं। यह नीति बताती है कि इस वेबसाइट पर हम कौन-सी जानकारी लेते हैं और उसका क्या करते हैं।

1. हम कौन-सी जानकारी लेते हैं
• दान, Volunteer, Membership, Internship, Event Registration, Community Help और Contact फ़ॉर्म में आप जो नाम, मोबाइल, ईमेल, पता और अन्य विवरण स्वयं भरते हैं।
• Internship/Student फ़ॉर्म में फ़ोटो और दस्तावेज़ (जैसे मार्कशीट, पहचान-पत्र), जो आप स्वयं अपलोड करते हैं।
• दान के समय भुगतान की स्थिति (सफल/असफल), राशि और रसीद का विवरण।

2. जानकारी का उपयोग
• आपके आवेदन/दान/पंजीकरण को पूरा करना और रसीद, प्रमाणपत्र, ID कार्ड या पुष्टि भेजना।
• SMS, WhatsApp या ईमेल से ज़रूरी सूचना देना (जैसे पुष्टि, रसीद, कार्यक्रम की जानकारी)।
• संस्था के काम, पारदर्शिता रिपोर्ट और कानूनी/कर संबंधी रिकॉर्ड रखना।

3. भुगतान
ऑनलाइन दान का भुगतान हमारे भुगतान-सहयोगी (Cashfree) के सुरक्षित पेज पर होता है। आपके कार्ड, UPI PIN या बैंक पासवर्ड हमारे पास या हमारी वेबसाइट पर संग्रहित नहीं होते।

4. जानकारी साझा करना
हम आपकी व्यक्तिगत जानकारी बेची या किराये पर नहीं देते। वह केवल इन स्थितियों में साझा हो सकती है: (क) भुगतान/संदेश सेवा देने वाले सेवा-प्रदाताओं के साथ, जितनी सेवा के लिए ज़रूरी हो; (ख) कानून या सरकारी विभाग के वैध आदेश पर।

5. सार्वजनिक रूप से दिखने वाली जानकारी
पारदर्शिता के लिए दाता-सूची या प्रभाव-रिपोर्ट में हम सीमित जानकारी (जैसे पहला नाम, राशि) दिखा सकते हैं। आप चाहें तो नाम छुपाने का अनुरोध कर सकते हैं।

6. सुरक्षा और अवधि
हम जानकारी को सुरक्षित सर्वर पर रखते हैं और केवल अधिकृत पदाधिकारियों को पहुँच देते हैं। कानूनी/कर आवश्यकता के अनुसार रिकॉर्ड ज़रूरी अवधि तक रखे जाते हैं। कोई भी ऑनलाइन प्रणाली 100% सुरक्षित होने की गारंटी नहीं दे सकती, फिर भी हम उचित सावधानी रखते हैं।

7. बच्चे और विद्यार्थी
18 वर्ष से कम आयु के विद्यार्थियों की जानकारी माता-पिता/अभिभावक की जानकारी में ही दी जानी चाहिए।

8. आपके अधिकार
आप अपनी जानकारी देखने, सुधारने या हटवाने का अनुरोध कर सकते हैं (कानूनी रिकॉर्ड को छोड़कर)। इसके लिए नीचे दिए संपर्क पर लिखें।

9. बदलाव
हम यह नीति समय-समय पर बदल सकते हैं। नया संस्करण इसी पेज पर दिखेगा।

संपर्क: ` + CONTACT,
    refund:
`REFUND & DONATION POLICY / दान और धनवापसी नीति
Nisha Seva Foundation

1. दान स्वेच्छा से दिया जाता है
संस्था को दिया गया दान सामान्यतः वापस (refund) नहीं किया जाता, क्योंकि वह जनकल्याण के कार्यों में लगा दिया जाता है।

2. इन स्थितियों में धनवापसी पर विचार किया जाएगा
• एक ही दान दो बार कट गया हो (duplicate payment);
• गलत राशि कट गई हो (तकनीकी गलती से);
• पैसा आपके खाते से कट गया पर दान सफल नहीं दिखा या रसीद नहीं बनी।

3. अनुरोध कैसे करें
भुगतान की तारीख़ से 7 दिन के भीतर नीचे दिए ईमेल/फ़ोन पर अपना नाम, मोबाइल, भुगतान की तारीख़-राशि और Transaction/Order ID बताएँ। जाँच के बाद स्वीकृत धनवापसी उसी माध्यम (कार्ड/UPI/बैंक) में लौटाई जाएगी, जिससे भुगतान हुआ था। आम तौर पर इसमें बैंक के नियमों के अनुसार 7–10 कार्य-दिवस लग सकते हैं।

4. Event Registration शुल्क
यदि किसी कार्यक्रम का पंजीकरण-शुल्क लिया गया है और कार्यक्रम संस्था द्वारा रद्द किया जाता है, तो शुल्क लौटाया जाएगा। आपकी ओर से रद्द करने पर वापसी कार्यक्रम की शर्तों पर निर्भर करेगी।

5. रसीद और 80G
दान की रसीद आपके दिए ईमेल/मोबाइल पर भेजी जाती है। कर-छूट (80G) संबंधी लाभ लागू आयकर नियमों के अनुसार मिलेगा; रसीद के लिए सही PAN/पता देना आपकी ज़िम्मेदारी है।

6. अतिरिक्त शुल्क
Payment gateway या बैंक द्वारा कटे गए शुल्क (यदि कोई हों) धनवापसी में से घट सकते हैं।

संपर्क: ` + CONTACT
  }
};

module.exports = function registerSettings(o) {
  const { app, pool, requireAdmin, getMailTransport, healthInfo } = o;
  const KEY = 'site_settings';
  let cache = { at: 0, value: null };

  const ready = (async () => {
    await pool.query(`CREATE TABLE IF NOT EXISTS nsf_kv (k TEXT PRIMARY KEY, v JSONB NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    await pool.query(`CREATE TABLE IF NOT EXISTS nsf_settings_versions (
      id BIGSERIAL PRIMARY KEY, section VARCHAR(40) NOT NULL, value JSONB NOT NULL DEFAULT '{}',
      version INT NOT NULL, action VARCHAR(20) NOT NULL DEFAULT 'save', changed_by VARCHAR(80), note VARCHAR(200),
      at TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    await pool.query('CREATE INDEX IF NOT EXISTS nsf_settings_versions_sec ON nsf_settings_versions(section, id DESC)');
  })();
  ready.catch((e) => console.error('SETTINGS INIT ERROR', e));

  /* one-time starter text for sections that were never saved (never overwrites) */
  ready.then(async () => {
    const r = await pool.query('SELECT v FROM nsf_kv WHERE k=$1', [KEY]);
    const cur = r.rows[0] && r.rows[0].v && typeof r.rows[0].v === 'object' ? r.rows[0].v : {};
    const fakeReq = { userName: 'system (starter text)', userRole: 'system' };
    for (const [section, values] of Object.entries(SEED)) {
      if (cur[section]) continue;
      const hist = await pool.query('SELECT 1 FROM nsf_settings_versions WHERE section=$1 LIMIT 1', [section]);
      if (hist.rows.length) continue; // admin has already saved/reset this section at some point
      await persist(section, sanitizeSection(section, values), fakeReq, 'seed', 'Starter text (संपादित करें)');
    }
  }).catch((e) => console.error('SETTINGS SEED ERROR', e));

  async function readAll() {
    await ready;
    const r = await pool.query('SELECT v, updated_at FROM nsf_kv WHERE k=$1', [KEY]);
    const v = r.rows[0] && r.rows[0].v && typeof r.rows[0].v === 'object' ? r.rows[0].v : {};
    return { settings: v, updatedAt: r.rows[0] ? r.rows[0].updated_at : null };
  }
  function guard(req, res, next) {
    if (req.userRole !== 'admin') return res.status(403).json({ error: 'सिर्फ़ Master Admin Website Settings बदल सकता है।' });
    next();
  }
  function log(req, action, detail) {
    try { if (global.nsfPanels && global.nsfPanels.logActivity) global.nsfPanels.logActivity(req.userRole, req.userName, action, detail, req, 200); } catch (_) {}
  }
  async function persist(section, values, req, action, note) {
    await ready;
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock(7710231)');
      const cur = await client.query('SELECT v FROM nsf_kv WHERE k=$1', [KEY]);
      const all = cur.rows[0] && cur.rows[0].v && typeof cur.rows[0].v === 'object' ? { ...cur.rows[0].v } : {};
      if (values == null) delete all[section]; else all[section] = values;
      await client.query(
        `INSERT INTO nsf_kv(k,v,updated_at) VALUES($1,$2::jsonb,NOW()) ON CONFLICT (k) DO UPDATE SET v=EXCLUDED.v, updated_at=NOW()`,
        [KEY, JSON.stringify(all)]);
      const ver = await client.query('SELECT COALESCE(MAX(version),0)+1 AS n FROM nsf_settings_versions WHERE section=$1', [section]);
      await client.query(
        'INSERT INTO nsf_settings_versions(section,value,version,action,changed_by,note) VALUES($1,$2::jsonb,$3,$4,$5,$6)',
        [section, JSON.stringify(values || {}), ver.rows[0].n, action, String(req.userName || req.userRole || 'admin').slice(0, 80), note ? String(note).slice(0, 200) : null]);
      await client.query('COMMIT');
      cache = { at: 0, value: null };
      return ver.rows[0].n;
    } catch (e) { try { await client.query('ROLLBACK'); } catch (_) {} throw e; }
    finally { client.release(); }
  }

  /* ---------- public (read-only, no secrets, cached 60s) ---------- */
  app.get('/api/public/site-settings', async (req, res) => {
    try {
      if (!cache.value || Date.now() - cache.at > 60000) {
        const { settings } = await readAll();
        const pub = {};
        for (const [sec, vals] of Object.entries(settings)) if (SCHEMA[sec]) pub[sec] = vals;
        cache = { at: Date.now(), value: pub };
      }
      res.set('Cache-Control', 'public, max-age=30');
      res.json({ ok: true, settings: cache.value });
    } catch (e) {
      console.error('GET /api/public/site-settings:', e.message);
      res.json({ ok: false, settings: {} }); // site silently keeps its built-in text
    }
  });

  /* ---------- admin ---------- */
  app.get('/api/site-settings', requireAdmin, guard, async (req, res) => {
    try {
      const { settings, updatedAt } = await readAll();
      const schema = {};
      for (const [s, spec] of Object.entries(SCHEMA)) schema[s] = { title: spec.title, fields: Object.fromEntries(Object.entries(spec.fields).map(([k, d]) => [k, { t: d.t, max: d.max || null }])), sensitive: SENSITIVE_SECTIONS.has(s) };
      res.set('Cache-Control', 'no-store').json({ ok: true, settings, schema, updatedAt });
    } catch (e) { console.error('GET /api/site-settings:', e); res.status(500).json({ error: 'Settings load नहीं हो सकीं।' }); }
  });

  app.put('/api/site-settings/:section', requireAdmin, guard, async (req, res) => {
    try {
      const section = String(req.params.section);
      if (!SCHEMA[section]) return res.status(404).json({ error: 'Unknown settings section' });
      const clean = sanitizeSection(section, (req.body || {}).values || {});
      const version = await persist(section, clean, req, 'save', (req.body || {}).note);
      log(req, 'Settings saved · ' + section, 'v' + version);
      res.json({ ok: true, section, version, values: clean });
    } catch (e) {
      if (/^[a-zA-Z]+: |Unknown/.test(e.message)) return res.status(400).json({ error: e.message });
      console.error('PUT /api/site-settings:', e); res.status(500).json({ error: 'Settings save नहीं हो सकीं।' });
    }
  });

  app.post('/api/site-settings/:section/reset', requireAdmin, guard, async (req, res) => {
    try {
      const section = String(req.params.section);
      if (!SCHEMA[section]) return res.status(404).json({ error: 'Unknown settings section' });
      const version = await persist(section, null, req, 'reset', 'Default पर लौटाया');
      log(req, 'Settings reset · ' + section, 'v' + version);
      res.json({ ok: true, section, version });
    } catch (e) { console.error('RESET settings:', e); res.status(500).json({ error: 'Reset नहीं हो सका।' }); }
  });

  app.get('/api/site-settings/history', requireAdmin, guard, async (req, res) => {
    try {
      await ready;
      const section = String(req.query.section || '');
      const r = section
        ? await pool.query('SELECT id,section,version,action,changed_by,note,at,value FROM nsf_settings_versions WHERE section=$1 ORDER BY id DESC LIMIT 30', [section])
        : await pool.query('SELECT id,section,version,action,changed_by,note,at,value FROM nsf_settings_versions ORDER BY id DESC LIMIT 60');
      res.set('Cache-Control', 'no-store').json({ ok: true, rows: r.rows });
    } catch (e) { console.error('settings history:', e); res.status(500).json({ error: 'History load नहीं हो सकी।' }); }
  });

  app.post('/api/site-settings/restore/:id', requireAdmin, guard, async (req, res) => {
    try {
      await ready;
      const id = Number(req.params.id);
      if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: 'Invalid version' });
      const r = await pool.query('SELECT section, value, action FROM nsf_settings_versions WHERE id=$1', [id]);
      if (!r.rows.length) return res.status(404).json({ error: 'Version नहीं मिला' });
      const { section, value, action } = r.rows[0];
      if (!SCHEMA[section]) return res.status(400).json({ error: 'Unknown section' });
      const clean = action === 'reset' ? null : sanitizeSection(section, value);
      const version = await persist(section, clean, req, 'restore', 'Version #' + id + ' वापस लगाया');
      log(req, 'Settings restored · ' + section, 'from #' + id);
      res.json({ ok: true, section, version });
    } catch (e) { console.error('restore settings:', e); res.status(500).json({ error: 'Restore नहीं हो सका।' }); }
  });

  /* ---------- System Health (read-only; never returns a secret) ---------- */
  app.get('/api/site-settings/health', requireAdmin, guard, async (req, res) => {
    const out = { ok: true, time: new Date().toISOString(), node: process.version, uptimeMin: Math.round(process.uptime() / 60), memoryMb: Math.round(process.memoryUsage().rss / 1048576), db: { ok: false, ms: null } };
    try { const t = Date.now(); await pool.query('SELECT 1'); out.db = { ok: true, ms: Date.now() - t }; } catch (e) { out.db = { ok: false, ms: null, error: String(e.message || e).slice(0, 120) }; }
    try { out.config = typeof healthInfo === 'function' ? healthInfo() : {}; } catch (_) { out.config = {}; }
    try { const r = await readAll(); out.settingsUpdatedAt = r.updatedAt; } catch (_) {}
    res.set('Cache-Control', 'no-store').json(out);
  });

  /* ---------- Email: status + test mail (password is never returned) ---------- */
  const maskEmail = (e) => { e = String(e || ''); const i = e.indexOf('@'); return i > 1 ? e.slice(0, 2) + '***' + e.slice(i) : (e ? '***' : ''); };
  app.get('/api/site-settings/email-status', requireAdmin, guard, (req, res) => {
    res.set('Cache-Control', 'no-store').json({
      ok: true,
      host: process.env.SMTP_HOST || 'smtp.hostinger.com (default)',
      port: Number(process.env.SMTP_PORT || 465),
      user: maskEmail(process.env.SMTP_USER), userSet: !!process.env.SMTP_USER,
      passSet: !!process.env.SMTP_PASS,
      from: process.env.SMTP_FROM ? maskEmail(String(process.env.SMTP_FROM).replace(/^.*</, '').replace(/>.*$/, '')) : '(SMTP_USER इस्तेमाल होगा)'
    });
  });
  let lastTest = 0;
  app.post('/api/site-settings/email-test', requireAdmin, guard, async (req, res) => {
    try {
      if (typeof getMailTransport !== 'function') return res.status(501).json({ error: 'Mail सेवा उपलब्ध नहीं है।' });
      if (!process.env.SMTP_USER || !process.env.SMTP_PASS) return res.status(400).json({ error: 'SMTP_USER / SMTP_PASS Hostinger environment में सेट नहीं हैं।' });
      if (Date.now() - lastTest < 20000) return res.status(429).json({ error: '20 सेकंड रुककर दोबारा कोशिश करें।' });
      const to = String((req.body || {}).to || process.env.SMTP_USER).trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to) || to.length > 160) return res.status(400).json({ error: 'Email सही नहीं है।' });
      lastTest = Date.now();
      await getMailTransport().sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER, to,
        subject: 'Nisha Seva Foundation — Test Email',
        text: 'यह Nisha Seva Foundation Website Settings से भेजा गया test email है। अगर आपको यह मिला, तो email भेजना ठीक चल रहा है।'
      });
      log(req, 'Test email sent', maskEmail(to));
      res.json({ ok: true, message: 'Test email भेज दिया गया: ' + maskEmail(to) });
    } catch (e) {
      console.error('email-test:', e.message);
      res.status(502).json({ error: 'Email नहीं भेजा जा सका: ' + String(e.message || 'SMTP error').slice(0, 160) });
    }
  });

  app.get('/api/site-settings/export', requireAdmin, guard, async (req, res) => {
    try {
      const { settings } = await readAll();
      res.set('Content-Disposition', 'attachment; filename="nsf-website-settings-' + new Date().toISOString().slice(0, 10) + '.json"');
      res.set('Cache-Control', 'no-store').json({ exportedAt: new Date().toISOString(), settings });
    } catch (e) { console.error('export settings:', e); res.status(500).json({ error: 'Export नहीं हो सका।' }); }
  });
};
module.exports._internals = { SCHEMA, sanitizeSection, cleanValue };
