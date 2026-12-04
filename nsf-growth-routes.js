'use strict';
/* =====================================================================
   NSF GROWTH MODULE
   - Monthly (recurring) giving: pledge + one-tap pay link + reminders
   - Transparency page data (12A / 80G, reports, fund use, impact)
   - Donor dashboard (mobile + receipt no. -> own receipts & 80G statement)
   - WhatsApp notifications (donation, pledge reminder, approvals)
   - Premium 80G donation receipt (HTML, print / save as PDF)
   - AKM-SM approvals summary for the admin menu
   ===================================================================== */
const crypto = require('crypto');
const rateLimit = require('express-rate-limit');

/* ---- Registration facts taken from the Form 10AC orders (12A + 80G) ---- */
const REG = {
  name: 'NISHA SEVA FOUNDATION',
  pan: 'AAKCN9842J',
  cin: 'U96091RJ2025NPL108344',
  nature: 'Charitable',
  address: 'Plot No. 4-5, Vinayak Vihar, Samred Kalan, Jamwaramgarh, Jaipur, Rajasthan - 303109',
  phone: '7568660017',
  email: 'nishasevafoundation@gmail.com',
  reg12a: { urn: 'AAKCN9842JE20251', docId: 'AAKCN9842JE2025101', date: '19-11-2025', ay: 'AY 2026-27 to AY 2028-29', status: 'Provisional registration', section: 'Section 12A(1)(ac)(vi)' },
  reg80g: { urn: 'AAKCN9842JF20251', docId: 'AAKCN9842JF2025101', date: '19-11-2025', ay: 'AY 2026-27 to AY 2028-29', status: 'Provisional approval', section: 'Section 80G(5), first proviso, clause (iv)' }
};

const DEFAULT_TRANSPARENCY = {
  intro: 'हम हर रुपये का हिसाब खुला रखते हैं। / We keep every rupee accountable.',
  documents: [],
  fundUse: [
    { label: 'शिक्षा / Education', pct: 40 },
    { label: 'स्वास्थ्य / Health', pct: 25 },
    { label: 'महिला व बाल कल्याण / Women & Child welfare', pct: 20 },
    { label: 'प्रशासन व संचालन / Administration', pct: 10 },
    { label: 'आपातकालीन सहायता / Emergency relief', pct: 5 }
  ],
  impact: [
    { label: 'बच्चों को शिक्षा सहायता / Children supported', value: '' },
    { label: 'स्वयंसेवक / Volunteers', value: '' },
    { label: 'आयोजित कार्यक्रम / Events held', value: '' }
  ],
  beneficiaries: 'Children and students (education), women, elderly people and underprivileged families served by the Foundation.',
  goal: { title: '', target: 0, since: '' },
  packages: [
    { amount: 251, label: 'एक छोटा सहयोग / A small step' },
    { amount: 501, label: 'किसी ज़रूरतमंद का साथ / Stand with someone' },
    { amount: 1100, label: 'एक परिवार की मदद / Help a family' },
    { amount: 2100, label: 'बड़ा बदलाव / Make a bigger difference' },
    { amount: 5100, label: 'संस्था के साथ भागीदार / Partner in our work' }
  ]
};

function clean(v, max) { return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max || 200); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function isPan(v) { return /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(v); }

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
function below1000(n) { let s = ''; if (n >= 100) { s += ONES[Math.floor(n / 100)] + ' Hundred '; n %= 100; } if (n >= 20) { s += TENS[Math.floor(n / 10)] + ' ' + ONES[n % 10]; } else s += ONES[n]; return s.trim(); }
function rupeesInWords(amount) {
  let n = Math.floor(Number(amount) || 0); const paise = Math.round((Number(amount) - n) * 100);
  if (n === 0 && !paise) return 'Zero';
  const parts = [];
  const cr = Math.floor(n / 10000000); n %= 10000000; const lk = Math.floor(n / 100000); n %= 100000; const th = Math.floor(n / 1000); n %= 1000;
  if (cr) parts.push(below1000(cr) + ' Crore'); if (lk) parts.push(below1000(lk) + ' Lakh'); if (th) parts.push(below1000(th) + ' Thousand'); if (n) parts.push(below1000(n));
  let out = parts.join(' ').trim();
  if (paise) out += (out ? ' and ' : '') + below1000(paise) + ' Paise';
  return out;
}
function fyOf(dateLike) {
  const d = new Date(new Date(dateLike).getTime() + 5.5 * 3600 * 1000); const y = d.getUTCFullYear(), m = d.getUTCMonth();
  const start = m >= 3 ? y : y - 1; return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}
function istDate(d) { const x = new Date((d ? new Date(d) : new Date()).getTime() + 5.5 * 3600 * 1000); return x.toISOString().slice(0, 10); }
function fmtDate(d) { const s = istDate(d); return `${s.slice(8, 10)}-${s.slice(5, 7)}-${s.slice(0, 4)}`; }
function daysInMonth(y, m) { return new Date(Date.UTC(y, m + 1, 0)).getUTCDate(); }
function nextDueFrom(day, fromISO, includeToday) {
  const [Y, M, D] = fromISO.split('-').map(Number);
  let y = Y, m = M - 1;
  const cand = (yy, mm) => `${yy}-${String(mm + 1).padStart(2, '0')}-${String(Math.min(day, daysInMonth(yy, mm))).padStart(2, '0')}`;
  let c = cand(y, m);
  if (c < fromISO || (!includeToday && c === fromISO)) { m += 1; if (m > 11) { m = 0; y += 1; } c = cand(y, m); }
  return c;
}

module.exports = function registerGrowth(opts) {
  const { app, pool, requireAdmin, publicFormLimiter, cashfreeRequest, CASHFREE_BASE, CASHFREE_MODE, PUBLIC_BASE_URL, DONATION_SITE_URL } = opts;
  const ready = (async () => {
    try {
      await opts.donationsTableReady;
      await pool.query(`CREATE TABLE IF NOT EXISTS nsf_kv (k TEXT PRIMARY KEY, v JSONB NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
      await pool.query(`CREATE TABLE IF NOT EXISTS donor_pledges (
        id BIGSERIAL PRIMARY KEY, token VARCHAR(64) UNIQUE NOT NULL, donor_name VARCHAR(120) NOT NULL, donor_phone VARCHAR(20) NOT NULL,
        donor_email VARCHAR(180), donor_pan VARCHAR(10), donor_address TEXT, amount NUMERIC(12,2) NOT NULL, day_of_month INT NOT NULL DEFAULT 5,
        purpose VARCHAR(120), status VARCHAR(16) NOT NULL DEFAULT 'ACTIVE', next_due DATE NOT NULL, last_paid DATE, cycles_paid INT NOT NULL DEFAULT 0,
        last_reminded DATE, reminder_count INT NOT NULL DEFAULT 0, reminder_status VARCHAR(30) NOT NULL DEFAULT 'NONE',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
      for (const col of ['donor_pan VARCHAR(10)', 'donor_address TEXT', 'purpose VARCHAR(120)', 'pledge_id BIGINT', "wa_status VARCHAR(30) NOT NULL DEFAULT 'NOT_SENT'", 'wa_error TEXT', 'show_on_wall BOOLEAN NOT NULL DEFAULT FALSE']) {
        await pool.query(`ALTER TABLE donations ADD COLUMN IF NOT EXISTS ${col}`);
      }
    } catch (e) { console.error('GROWTH INIT ERROR', e); throw e; }
  })();
  ready.catch(() => {});

  /* ---------------- WhatsApp (Meta Cloud API templates) ---------------- */
  const WA = {
    token: process.env.WHATSAPP_TOKEN || '', phoneId: process.env.WHATSAPP_PHONE_ID || '', lang: process.env.WHATSAPP_TEMPLATE_LANG || 'en',
    donation: process.env.WHATSAPP_DONATION_TEMPLATE || '', pledge: process.env.WHATSAPP_PLEDGE_TEMPLATE || '', approval: process.env.WHATSAPP_APPROVAL_TEMPLATE || ''
  };
  function waConfigured(tpl) { return Boolean(WA.token && WA.phoneId && tpl); }
  async function waSend(phone, template, params) {
    if (!waConfigured(template)) return { ok: false, status: 'NOT_CONFIGURED' };
    const to = '91' + String(phone || '').replace(/\D/g, '').slice(-10);
    const payload = { messaging_product: 'whatsapp', to, type: 'template', template: { name: template, language: { code: WA.lang }, components: [{ type: 'body', parameters: params.map((t) => ({ type: 'text', text: String(t).slice(0, 300) })) }] } };
    try {
      const resp = await fetch(`https://graph.facebook.com/v20.0/${encodeURIComponent(WA.phoneId)}/messages`, { method: 'POST', headers: { Authorization: 'Bearer ' + WA.token, 'content-type': 'application/json' }, body: JSON.stringify(payload) });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) return { ok: false, status: 'FAILED', error: String((data.error && data.error.message) || JSON.stringify(data)).slice(0, 500) };
      return { ok: true, status: 'SENT' };
    } catch (e) { return { ok: false, status: 'FAILED', error: String(e.message || e).slice(0, 500) }; }
  }

  const payUrl = (token) => `${PUBLIC_BASE_URL}/api/pledges/pay/${encodeURIComponent(token)}`;
  const receiptLink = (orderId) => `${PUBLIC_BASE_URL}/api/donations/receipt/${encodeURIComponent(orderId)}`;

  /* ---------------- hook called after a donation is confirmed PAID ---------------- */
  async function afterDonation(row) {
    try {
      await ready;
      const r = await waSend(row.donor_phone, WA.donation, [row.donor_name, `Rs. ${Number(row.amount).toFixed(2)}`, row.receipt_no, receiptLink(row.order_id)]);
      await pool.query('UPDATE donations SET wa_status=$2, wa_error=$3 WHERE order_id=$1', [row.order_id, r.status, r.error || null]);
      const pid = row.pledge_id;
      if (pid) {
        const p = (await pool.query('SELECT * FROM donor_pledges WHERE id=$1', [pid])).rows[0];
        if (p) {
          const today = istDate();
          await pool.query("UPDATE donor_pledges SET cycles_paid=cycles_paid+1,last_paid=$2,next_due=$3,reminder_count=0,reminder_status='NONE',updated_at=NOW() WHERE id=$1",
            [pid, today, nextDueFrom(p.day_of_month, today, false)]);
        }
      }
    } catch (e) { console.error('AFTER DONATION HOOK ERROR', e); }
  }

  async function notifyApproval({ phone, name, subject, status }) {
    if (!/^\d{10}$/.test(String(phone || '').replace(/\D/g, '').slice(-10))) return { ok: false, status: 'NO_PHONE' };
    return waSend(phone, WA.approval, [name || 'Friend', subject || 'Your request', status || 'updated']);
  }

  /* ---------------- premium donation receipt (HTML) ---------------- */
  function renderReceipt(d) {
    const paid = d.payment_time || d.created_at;
    const amt = Number(d.amount);
    const amtTxt = amt.toLocaleString('en-IN', { minimumFractionDigits: amt % 1 ? 2 : 0, maximumFractionDigits: 2 });
    const cashWarn = '';
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Donation Receipt ${esc(d.receipt_no)}</title>
<style>
:root{--ink:#14263d;--navy:#0d2942;--gold:#c9962b;--paper:#fffdf6;--mut:#5b6b80}
*{box-sizing:border-box}body{margin:0;background:#e9eef3;font-family:Georgia,'Noto Serif Devanagari','Times New Roman',serif;color:var(--ink);padding:18px}
.sheet{max-width:820px;margin:0 auto;background:var(--paper);border:2px solid var(--navy);border-radius:14px;position:relative;overflow:hidden;box-shadow:0 14px 40px rgba(13,41,66,.18)}
.sheet:before{content:"NISHA SEVA FOUNDATION";position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:64px;font-weight:700;letter-spacing:6px;color:rgba(13,41,66,.045);transform:rotate(-24deg);pointer-events:none;text-align:center;line-height:1.1;padding:20px}
.hd{background:linear-gradient(110deg,var(--navy),#17466b);color:#fff;padding:20px 26px;text-align:center;border-bottom:4px solid var(--gold)}
.hd small{display:block;font:600 11px/1.5 Arial,sans-serif;letter-spacing:.04em;opacity:.9}.hd h1{margin:6px 0 4px;font-size:30px;letter-spacing:2px}
.hd .ad{font:12.5px/1.5 Arial,sans-serif;opacity:.95}
.ti{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:14px 26px 0;flex-wrap:wrap}
.ti b.t{font-size:18px;letter-spacing:.08em;color:var(--navy);border-bottom:2px solid var(--gold);padding-bottom:3px}
.sn{font:700 15px Arial,sans-serif}.sn span{color:#c0392b;font-size:18px;margin-left:6px}
.body{padding:8px 26px 4px;position:relative}
.ln{display:flex;gap:10px;align-items:baseline;padding:9px 0;border-bottom:1.5px dotted var(--gold)}
.ln label{font:700 13px Arial,sans-serif;color:var(--navy);white-space:nowrap}.ln span{font-size:16px;font-weight:600;overflow-wrap:anywhere}
.two{display:grid;grid-template-columns:1fr 1fr;gap:0 24px}
.rs{display:flex;align-items:stretch;border:2px solid var(--navy);border-radius:6px;overflow:hidden;width:max-content;min-width:230px;margin:16px 0 8px}
.rs b{background:var(--navy);color:#fff;padding:10px 14px;font:700 20px Arial,sans-serif}.rs i{font:700 26px Georgia,serif;font-style:normal;padding:6px 18px;align-self:center}
.row2{display:grid;grid-template-columns:1.25fr 1fr;gap:18px;align-items:start}
.box{border:1px solid var(--gold);background:rgba(201,150,43,.06);border-radius:10px;padding:11px 13px;font:12.2px/1.55 Arial,sans-serif}
.box h3{margin:0 0 5px;font:700 13px Georgia,'Noto Serif Devanagari',serif;color:var(--navy)}.box ul{margin:0;padding-left:17px}
.sig{text-align:right;font:13px Arial,sans-serif}.sig b{display:block;color:var(--navy);letter-spacing:.04em;margin-bottom:46px}.sig hr{border:0;border-top:1.5px solid var(--navy);margin:0 0 4px 40%}
.paid{display:inline-block;border:3px solid #14802f;color:#14802f;font:800 22px Arial,sans-serif;padding:3px 14px;border-radius:6px;transform:rotate(-8deg);margin:8px 0 0;letter-spacing:.1em}
.ft{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:10px 26px 16px;font:11.5px/1.5 Arial,sans-serif;color:var(--mut)}
.bar{max-width:820px;margin:14px auto 0;display:flex;gap:10px;justify-content:center;flex-wrap:wrap}
.bar button,.bar a{border:0;border-radius:10px;padding:12px 20px;font:700 15px Arial,sans-serif;background:var(--navy);color:#fff;cursor:pointer;text-decoration:none}.bar a.alt{background:#fff;color:var(--navy);border:2px solid var(--navy)}
@media(max-width:640px){body{padding:8px}.two,.row2{grid-template-columns:1fr}.hd h1{font-size:22px}.sheet:before{font-size:34px}.ln{flex-wrap:wrap}}
@media print{body{background:#fff;padding:0}.bar{display:none}.sheet{box-shadow:none;border-radius:0;max-width:none}}
</style></head><body>
<div class="sheet">
 <div class="hd"><small>Regd. Under Companies Act 2013 · Section 8 · Reg. No. ${esc(REG.cin)}</small><h1>NISHA SEVA FOUNDATION</h1>
  <div class="ad">OFFICE: ${esc(REG.address)}<br>Mob. ${esc(REG.phone)} · Email: ${esc(REG.email)}</div></div>
 <div class="ti"><b class="t">DONATION RECEIPT · दान रसीद</b><div class="sn">S.No.<span>${esc(d.receipt_no)}</span> &nbsp; Date: <b>${esc(fmtDate(paid))}</b></div></div>
 <div class="body">
  <div class="ln"><label>Received with thanks from Ms/Mr/M/s</label><span>${esc(d.donor_name)}</span></div>
  <div class="ln"><label>Address</label><span>${esc(d.donor_address || '')}</span></div>
  <div class="two"><div class="ln"><label>PAN No.</label><span>${esc(d.donor_pan || '')}</span></div><div class="ln"><label>Mobile</label><span>${esc(d.donor_phone)}</span></div></div>
  <div class="ln"><label>The Sum of Rs.</label><span>Rupees ${esc(rupeesInWords(amt))} Only</span></div>
  <div class="ln"><label>By Cash/Cheque/Online/Ref No.</label><span>Online (Cashfree) · ${esc(d.cf_payment_id || d.order_id)}</span></div>
  <div class="ln"><label>On A/c of</label><span>${esc(d.purpose || 'General donation')}</span></div>
  <div class="row2"><div><div class="rs"><b>Rs.</b><i>${esc(amtTxt)}/-</i></div><span class="paid">PAID ✓</span></div>
   <div class="sig"><b>FOR : NISHA SEVA FOUNDATION</b><hr>Authorised Signatory<br><small style="color:#5b6b80">Computer-generated receipt, valid with order ID ${esc(d.order_id)}<br>Verify this receipt: ${esc(DONATION_SITE_URL)}/?verify=${esc(d.receipt_no)}#verify</small></div></div>
  <div class="box" style="margin:12px 0 10px"><h3>80G / 12A विवरण · Tax Exemption Details</h3>
   Donation exempt from Income Tax under Sec 80G of the Income Tax Act, 1961 vide letter No <b>${esc(REG.reg80g.urn)}</b> Dated <b>${esc(REG.reg80g.date)}</b> of the Director of Income Tax (Exemption), Delhi. PAN: <b>${esc(REG.pan)}</b><br>
   80G: ${esc(REG.reg80g.status)} (${esc(REG.reg80g.ay)}) · 12A: URN <b>${esc(REG.reg12a.urn)}</b>, ${esc(REG.reg12a.status)} dated ${esc(REG.reg12a.date)} (${esc(REG.reg12a.ay)}).</div>
  <div class="row2" style="margin-bottom:14px">
   <div class="box"><h3>दानदाता को लाभ · Donor Benefits</h3><ul><li>Eligible for deduction u/s 80G as per the Income-tax Act, 1961 (subject to limits and your tax regime).</li><li>This receipt carries our PAN and 80G URN — keep it for your income-tax return.</li><li>Cash donations above Rs. 2,000 are not eligible for 80G deduction.</li><li>Add your PAN on this receipt to ease your claim.</li></ul></div>
   <div class="box"><h3>लाभार्थी · Beneficiaries</h3>${esc(DEFAULT_TRANSPARENCY.beneficiaries)}<br><br><b>आपका धन्यवाद! / Thank you for standing with us.</b></div></div>
 </div>
 <div class="ft"><span>${esc(REG.name)} · ${esc(REG.email)} · ${esc(REG.phone)}</span><span>Verify: ${esc(receiptLink(d.order_id))}</span></div>
</div>
<div class="bar"><button onclick="window.print()">⬇ Download / Print PDF</button><a class="alt" href="${esc(DONATION_SITE_URL)}">← Back to website</a></div>
</body></html>`;
  }

  /* ---------------- transparency ---------------- */
  async function kvGet(k) { await ready; const r = await pool.query('SELECT v FROM nsf_kv WHERE k=$1', [k]); return r.rows[0] ? r.rows[0].v : null; }
  async function kvSet(k, v) { await ready; await pool.query('INSERT INTO nsf_kv(k,v,updated_at) VALUES($1,$2::jsonb,NOW()) ON CONFLICT (k) DO UPDATE SET v=EXCLUDED.v,updated_at=NOW()', [k, JSON.stringify(v)]); }
  function sanitizeTransparency(b) {
    const out = { intro: clean(b.intro, 400) || DEFAULT_TRANSPARENCY.intro, beneficiaries: clean(b.beneficiaries, 400) || DEFAULT_TRANSPARENCY.beneficiaries, documents: [], fundUse: [], impact: [], packages: [], goal: { title: '', target: 0, since: '' } };
    const g = b.goal || {}; const tg = Math.round(Number(g.target) || 0);
    out.goal = { title: clean(g.title, 140), target: tg >= 0 && tg <= 1e9 ? tg : 0, since: /^\d{4}-\d{2}-\d{2}$/.test(String(g.since || '')) ? String(g.since) : '' };
    (Array.isArray(b.packages) ? b.packages : []).slice(0, 8).forEach((x) => { const a = Math.round(Number(x && x.amount)); if (a >= 1 && a <= 1000000) out.packages.push({ amount: a, label: clean(x.label, 120) }); });
    if (!out.packages.length) out.packages = DEFAULT_TRANSPARENCY.packages.slice();
    (Array.isArray(b.documents) ? b.documents : []).slice(0, 40).forEach((x) => {
      const url = String((x && x.url) || '').trim();
      if (!/^(https:\/\/|\/)/i.test(url) || url.length > 800) return;
      out.documents.push({ title: clean(x.title, 140), url, year: clean(x.year, 12), type: clean(x.type, 40) });
    });
    (Array.isArray(b.fundUse) ? b.fundUse : []).slice(0, 12).forEach((x) => { const pct = Number(x && x.pct); if (x && clean(x.label, 120) && pct >= 0 && pct <= 100) out.fundUse.push({ label: clean(x.label, 120), pct: Math.round(pct * 10) / 10 }); });
    (Array.isArray(b.impact) ? b.impact : []).slice(0, 12).forEach((x) => { if (x && clean(x.label, 120)) out.impact.push({ label: clean(x.label, 120), value: clean(x.value, 40) }); });
    return out;
  }
  app.get('/api/public/transparency', async (req, res) => {
    try {
      const payload = await (global.nsfMemo || ((k, t, f) => f()))('publicTransparency', 60000, async () => {
        await ready;
        // the three independent reads run together, not one after another
        const [savedRaw, dR, pR] = await Promise.all([
          kvGet('transparency'),
          pool.query("SELECT COALESCE(SUM(amount),0)::numeric(14,2) AS total, COUNT(*)::int AS n, COUNT(DISTINCT donor_phone)::int AS donors FROM donations WHERE payment_status='PAID'").catch(() => null),
          pool.query("SELECT COUNT(*)::int AS n FROM donor_pledges WHERE status='ACTIVE'").catch(() => null)
        ]);
        const t = Object.assign({}, DEFAULT_TRANSPARENCY, savedRaw || {});
        let live = {};
        try {
          if (!dR || !pR) throw new Error('live stats unavailable');
          live = { donationsTotal: Number(dR.rows[0].total), donationsCount: dR.rows[0].n, donors: dR.rows[0].donors, monthlyDonors: pR.rows[0].n };
          const gs = t.goal && /^\d{4}-\d{2}-\d{2}$/.test(t.goal.since || '') ? t.goal.since : '1970-01-01';
          const gr = await pool.query("SELECT COALESCE(SUM(amount),0)::numeric(14,2) AS total FROM donations WHERE payment_status='PAID' AND COALESCE(payment_time,created_at) >= $1::date", [gs]);
          live.goalRaised = Number(gr.rows[0].total);
        } catch (e) { live = {}; }
        return { registration: REG, content: t, live };
      });
      res.set('Cache-Control', 'public, max-age=120').json(payload);
    } catch (e) { console.error('TRANSPARENCY ERROR', e); res.status(500).json({ error: 'Transparency data is temporarily unavailable.' }); }
  });
  app.get('/api/admin/transparency', requireAdmin, async (req, res) => {
    try { const saved = (await kvGet('transparency')) || {}; res.set('Cache-Control', 'no-store').json({ content: Object.assign({}, DEFAULT_TRANSPARENCY, saved), registration: REG }); }
    catch (e) { res.status(500).json({ error: 'Could not load transparency settings.' }); }
  });
  app.put('/api/admin/transparency', requireAdmin, async (req, res) => {
    try {
      if (req.userRole && req.userRole !== 'admin') return res.status(403).json({ error: 'Only Admin can edit this page.' });
      const clean_ = sanitizeTransparency(req.body || {});
      await kvSet('transparency', clean_); res.json({ ok: true, content: clean_ });
    } catch (e) { console.error('TRANSPARENCY SAVE ERROR', e); res.status(500).json({ error: 'Could not save.' }); }
  });

  /* ---------------- receipt verification + donor wall ---------------- */
  function maskName(n) {
    const parts = clean(n, 120).split(' ').filter(Boolean);
    if (!parts.length) return '—';
    const first = parts[0], last = parts.length > 1 ? parts[parts.length - 1] : '';
    const mf = first.length <= 2 ? first[0] + '*' : first.slice(0, 2) + '*'.repeat(Math.min(first.length - 2, 5));
    return last ? `${mf} ${last[0].toUpperCase()}.` : mf;
  }
  app.get('/api/public/verify-receipt/:no', publicFormLimiter, async (req, res) => {
    try {
      await ready;
      const no = String(req.params.no || '').trim().toUpperCase();
      if (!/^NSF-\d{4}-[A-F0-9]{8}$/.test(no)) return res.status(400).json({ valid: false, error: 'Receipt number format looks wrong. Example: NSF-2026-AB12CD34' });
      const r = await pool.query("SELECT donor_name,amount,purpose,COALESCE(payment_time,created_at) AS paid_at,payment_status FROM donations WHERE receipt_no=$1 LIMIT 1", [no]);
      if (!r.rows.length || r.rows[0].payment_status !== 'PAID') return res.set('Cache-Control', 'no-store').json({ valid: false });
      const x = r.rows[0];
      res.set('Cache-Control', 'no-store').json({ valid: true, receiptNo: no, donor: maskName(x.donor_name), amount: Number(x.amount), purpose: x.purpose || 'Donation', date: fmtDate(x.paid_at), issuedBy: REG.name, pan: REG.pan });
    } catch (e) { console.error('VERIFY RECEIPT ERROR', e); res.status(500).json({ valid: false, error: 'Verification is temporarily unavailable.' }); }
  });
  app.get('/api/public/donor-wall', async (req, res) => {
    try {
      await ready;
      const r = await pool.query("SELECT donor_name,COALESCE(payment_time,created_at) AS paid_at FROM donations WHERE payment_status='PAID' AND show_on_wall=TRUE ORDER BY COALESCE(payment_time,created_at) DESC LIMIT 40");
      res.set('Cache-Control', 'public, max-age=120').json({ donors: r.rows.map((x) => ({ name: clean(x.donor_name, 60), date: fmtDate(x.paid_at) })) });
    } catch (e) { res.json({ donors: [] }); }
  });

  /* ---------------- monthly pledges ---------------- */
  app.post('/api/pledges', publicFormLimiter, async (req, res) => {
    try {
      await ready;
      const b = req.body || {};
      const name = clean(b.name, 120), phone = String(b.phone || '').replace(/\D/g, ''), email = clean(b.email, 180), amount = Number(b.amount);
      const day = Math.floor(Number(b.day) || 5), pan = clean(b.pan, 10).toUpperCase(), address = clean(b.address, 250), purpose = clean(b.purpose, 120);
      if (name.length < 2) return res.status(400).json({ error: 'Please enter your name.' });
      if (!/^[6-9]\d{9}$/.test(phone)) return res.status(400).json({ error: 'Enter a valid 10-digit Indian mobile number.' });
      if (!Number.isFinite(amount) || amount < 50 || amount > 500000 || Math.round(amount * 100) !== amount * 100) return res.status(400).json({ error: 'Monthly amount must be between Rs. 50 and Rs. 5,00,000.' });
      if (day < 1 || day > 28) return res.status(400).json({ error: 'Choose a day between 1 and 28.' });
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Enter a valid email or leave it blank.' });
      if (pan && !isPan(pan)) return res.status(400).json({ error: 'PAN format looks wrong (example: ABCDE1234F).' });
      const token = crypto.randomBytes(24).toString('hex');
      const today = istDate();
      const ins = await pool.query(`INSERT INTO donor_pledges(token,donor_name,donor_phone,donor_email,donor_pan,donor_address,amount,day_of_month,purpose,next_due)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`, [token, name, phone, email || null, pan || null, address || null, amount, day, purpose || null, today]);
      res.json({ ok: true, id: ins.rows[0].id, payUrl: payUrl(token), token });
    } catch (e) { console.error('PLEDGE CREATE ERROR', e); res.status(500).json({ error: 'Could not start your monthly donation. Please try again.' }); }
  });

  async function pledgeByToken(token) {
    await ready;
    if (!/^[a-f0-9]{48}$/.test(String(token || ''))) return null;
    return (await pool.query('SELECT * FROM donor_pledges WHERE token=$1', [token])).rows[0] || null;
  }

  app.post('/api/pledges/pay/:token/order', publicFormLimiter, async (req, res) => {
    let orderId = null;
    try {
      const p = await pledgeByToken(req.params.token);
      if (!p) return res.status(404).json({ error: 'Pledge not found.' });
      if (p.status === 'CANCELLED') return res.status(409).json({ error: 'This monthly donation was cancelled.' });
      orderId = 'NSFDON_' + Date.now() + '_' + crypto.randomBytes(4).toString('hex');
      const receiptNo = 'NSF-' + new Date().getFullYear() + '-' + crypto.randomBytes(4).toString('hex').toUpperCase();
      await pool.query('INSERT INTO donations(order_id,receipt_no,donor_name,donor_phone,donor_email,amount,donor_pan,donor_address,purpose,pledge_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
        [orderId, receiptNo, p.donor_name, p.donor_phone, p.donor_email, p.amount, p.donor_pan, p.donor_address, p.purpose || 'Monthly donation', p.id]);
      const created = await cashfreeRequest(`${CASHFREE_BASE}/orders`, { method: 'POST', body: JSON.stringify({
        order_id: orderId, order_amount: Number(p.amount), order_currency: 'INR',
        customer_details: { customer_id: 'pledge_' + p.id, customer_name: p.donor_name, customer_email: p.donor_email || undefined, customer_phone: p.donor_phone },
        order_meta: { return_url: `${DONATION_SITE_URL}/?order_id={order_id}#donate`, notify_url: `${PUBLIC_BASE_URL}/api/donations/webhook` },
        order_note: 'Monthly donation to Nisha Seva Foundation' }) });
      res.json({ ok: true, orderId, paymentSessionId: created.payment_session_id, mode: CASHFREE_MODE });
    } catch (e) {
      console.error('PLEDGE ORDER ERROR', e);
      if (orderId) { try { await pool.query("UPDATE donations SET payment_status='FAILED',updated_at=NOW() WHERE order_id=$1 AND payment_status='PENDING'", [orderId]); } catch (x) { /* ignore */ } }
      res.status(502).json({ error: 'Could not start the payment. Please try again.' });
    }
  });

  app.post('/api/pledges/manage/:token', publicFormLimiter, async (req, res) => {
    try {
      const p = await pledgeByToken(req.params.token);
      if (!p) return res.status(404).json({ error: 'Pledge not found.' });
      const action = String((req.body || {}).action || '');
      const map = { cancel: 'CANCELLED', pause: 'PAUSED', resume: 'ACTIVE' };
      if (!map[action]) return res.status(400).json({ error: 'Unknown action.' });
      if (p.status === 'CANCELLED') return res.status(409).json({ error: 'Already cancelled.' });
      await pool.query('UPDATE donor_pledges SET status=$2,updated_at=NOW() WHERE id=$1', [p.id, map[action]]);
      res.json({ ok: true, status: map[action] });
    } catch (e) { res.status(500).json({ error: 'Could not update.' }); }
  });

  app.get('/api/pledges/pay/:token', async (req, res) => {
    try {
      const p = await pledgeByToken(req.params.token);
      res.set('Cache-Control', 'no-store');
      if (!p) return res.status(404).type('html').send('<meta charset="utf-8"><p style="font-family:Arial;padding:24px">Link not found or expired.</p>');
      const t = esc(p.token);
      res.type('html').send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Monthly Donation · Nisha Seva Foundation</title>
<style>body{margin:0;background:#eef3f7;font-family:Arial,'Noto Sans Devanagari',sans-serif;color:#14263d;padding:18px}.c{max-width:460px;margin:24px auto;background:#fff;border-radius:16px;padding:22px;box-shadow:0 12px 34px rgba(13,41,66,.15)}
h1{font-size:20px;margin:0 0 4px;color:#0d2942}.m{color:#5b6b80;font-size:14px}.amt{font-size:34px;font-weight:800;margin:14px 0;color:#0d2942}.b{display:block;width:100%;border:0;border-radius:12px;padding:15px;font-size:17px;font-weight:700;background:#0d2942;color:#fff;cursor:pointer;margin-top:10px}
.b.alt{background:#fff;color:#0d2942;border:2px solid #0d2942;font-size:14px;padding:11px}.s{display:inline-block;padding:3px 10px;border-radius:999px;background:#e1f6ea;color:#0b5c35;font-size:12px;font-weight:700}.s.x{background:#fde8e5;color:#8d2118}.s.p{background:#fff0cf;color:#8a5a00}#msg{margin-top:10px;font-size:14px;color:#8d2118}</style>
<script src="https://sdk.cashfree.com/js/v3/cashfree.js"></script></head><body><div class="c">
<h1>🌿 Nisha Seva Foundation</h1><div class="m">मासिक दान · Monthly donation</div>
<p><b>${esc(p.donor_name)}</b> <span class="s ${p.status === 'ACTIVE' ? '' : p.status === 'PAUSED' ? 'p' : 'x'}" id="st">${esc(p.status)}</span></p>
<div class="amt">₹ ${esc(Number(p.amount).toLocaleString('en-IN'))}</div>
<div class="m">Every month on day ${esc(p.day_of_month)} · Next due: ${esc(fmtDate(p.next_due))} · Payments made: ${esc(p.cycles_paid)}<br>80G receipt is issued after every payment.</div>
<button class="b" id="pay" ${p.status === 'CANCELLED' ? 'disabled' : ''}>Pay ₹${esc(Number(p.amount).toLocaleString('en-IN'))} now · अभी दान करें</button>
<button class="b alt" id="pz">${p.status === 'PAUSED' ? 'Resume monthly donation' : 'Pause monthly donation'}</button>
<button class="b alt" id="cx" ${p.status === 'CANCELLED' ? 'disabled' : ''}>Cancel monthly donation</button><div id="msg"></div></div>
<script>
const T="${t}";const $=id=>document.getElementById(id);
async function post(u,b){const r=await fetch(u,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b||{})});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'Request failed');return j}
$('pay').onclick=async()=>{$('pay').disabled=true;$('msg').textContent='';try{const d=await post('/api/pledges/pay/'+T+'/order');const cf=Cashfree({mode:d.mode==='production'?'production':'sandbox'});await cf.checkout({paymentSessionId:d.paymentSessionId,redirectTarget:'_self'})}catch(e){$('msg').textContent=e.message;$('pay').disabled=false}};
$('pz').onclick=async()=>{try{const paused=$('pz').textContent.startsWith('Resume');await post('/api/pledges/manage/'+T,{action:paused?'resume':'pause'});location.reload()}catch(e){$('msg').textContent=e.message}};
$('cx').onclick=async()=>{if($('cx').dataset.a!=='1'){$('cx').dataset.a='1';$('cx').textContent='Tap again to confirm cancel';return}try{await post('/api/pledges/manage/'+T,{action:'cancel'});location.reload()}catch(e){$('msg').textContent=e.message}};
if(new URLSearchParams(location.search).get('auto')==='1'&&!$('pay').disabled)$('pay').click();
</script></body></html>`);
    } catch (e) { console.error('PLEDGE PAGE ERROR', e); res.status(500).send('Error'); }
  });

  /* monthly reminder cycle */
  async function runCycle() {
    await ready;
    const today = istDate();
    const due = (await pool.query(`SELECT * FROM donor_pledges WHERE status='ACTIVE' AND next_due<=$1 AND cycles_paid>=0
      AND reminder_count<3 AND (last_reminded IS NULL OR last_reminded<=($1::date - INTERVAL '7 days') OR (last_reminded<next_due)) LIMIT 200`, [today])).rows;
    let sent = 0, skipped = 0;
    for (const p of due) {
      // a brand-new pledge (no cycle paid, created today) is paid right away from the page, do not remind it
      if (p.cycles_paid === 0 && istDate(p.created_at) === today) { skipped++; continue; }
      const r = await waSend(p.donor_phone, WA.pledge, [p.donor_name, `Rs. ${Number(p.amount).toFixed(2)}`, fmtDate(p.next_due), payUrl(p.token)]);
      await pool.query('UPDATE donor_pledges SET last_reminded=$2,reminder_count=reminder_count+1,reminder_status=$3,updated_at=NOW() WHERE id=$1', [p.id, today, r.status]);
      if (r.ok) sent++; else skipped++;
    }
    return { due: due.length, sent, skipped };
  }
  const timer = setInterval(() => { runCycle().catch((e) => console.error('PLEDGE CYCLE ERROR', e)); }, 6 * 3600 * 1000);
  if (timer.unref) timer.unref();

  app.get('/api/admin/pledges', requireAdmin, async (req, res) => {
    try {
      await ready;
      const r = await pool.query('SELECT * FROM donor_pledges ORDER BY created_at DESC LIMIT 500');
      const today = istDate();
      res.set('Cache-Control', 'no-store').json({ whatsapp: waConfigured(WA.pledge), pledges: r.rows.map((p) => ({
        id: p.id, name: p.donor_name, phone: p.donor_phone, email: p.donor_email, amount: Number(p.amount), day: p.day_of_month, status: p.status,
        nextDue: String(p.next_due).slice(0, 10), lastPaid: p.last_paid ? String(p.last_paid).slice(0, 10) : null, cyclesPaid: p.cycles_paid,
        reminderStatus: p.reminder_status, reminderCount: p.reminder_count, due: p.status === 'ACTIVE' && String(p.next_due).slice(0, 10) <= today, payUrl: payUrl(p.token), createdAt: p.created_at })) });
    } catch (e) { res.status(500).json({ error: 'Could not load pledges.' }); }
  });
  app.post('/api/admin/pledges/run-cycle', requireAdmin, async (req, res) => { try { res.json(await runCycle()); } catch (e) { res.status(500).json({ error: 'Cycle failed.' }); } });
  app.put('/api/admin/pledges/:id', requireAdmin, async (req, res) => {
    try {
      await ready; const id = Number(req.params.id); const st = String((req.body || {}).status || '').toUpperCase();
      if (!Number.isSafeInteger(id) || !['ACTIVE', 'PAUSED', 'CANCELLED'].includes(st)) return res.status(400).json({ error: 'Invalid request.' });
      const r = await pool.query('UPDATE donor_pledges SET status=$2,updated_at=NOW() WHERE id=$1 RETURNING id', [id, st]);
      if (!r.rows.length) return res.status(404).json({ error: 'Not found.' }); res.json({ ok: true });
    } catch (e) { res.status(500).json({ error: 'Could not update.' }); }
  });

  /* ---------------- donor dashboard ---------------- */
  const SECRET = process.env.DONOR_TOKEN_SECRET || process.env.CASHFREE_SECRET_KEY || crypto.randomBytes(32).toString('hex');
  const sign = (s) => crypto.createHmac('sha256', SECRET).update(s).digest('hex').slice(0, 40);
  function makeToken(phone) { const exp = Date.now() + 45 * 60 * 1000; const body = `${phone}.${exp}`; return `${body}.${sign(body)}`; }
  function readToken(t) {
    const m = String(t || '').match(/^(\d{10})\.(\d{13})\.([a-f0-9]{40})$/); if (!m) return null;
    const exp = Number(m[2]); const a = Buffer.from(sign(`${m[1]}.${m[2]}`)), b = Buffer.from(m[3]);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b) || exp < Date.now()) return null; return m[1];
  }
  const donorLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 12, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many attempts. Please try again after some time.' } });
  app.post('/api/donor/login', donorLimiter, async (req, res) => {
    try {
      await ready;
      const phone = String((req.body || {}).phone || '').replace(/\D/g, '').slice(-10), rc = clean((req.body || {}).receiptNo, 60).toUpperCase();
      if (!/^[6-9]\d{9}$/.test(phone) || rc.length < 6) return res.status(400).json({ error: 'Enter your mobile number and any one receipt number.' });
      const r = await pool.query("SELECT 1 FROM donations WHERE donor_phone=$1 AND UPPER(receipt_no)=$2 AND payment_status='PAID' LIMIT 1", [phone, rc]);
      if (!r.rows.length) return res.status(401).json({ error: 'Mobile number and receipt number do not match.' });
      res.json({ ok: true, token: makeToken(phone) });
    } catch (e) { res.status(500).json({ error: 'Login failed.' }); }
  });
  async function donorData(phone) {
    const d = await pool.query("SELECT order_id,receipt_no,donor_name,amount,purpose,pledge_id,COALESCE(payment_time,created_at) AS paid_at FROM donations WHERE donor_phone=$1 AND payment_status='PAID' ORDER BY COALESCE(payment_time,created_at) DESC LIMIT 500", [phone]);
    const p = await pool.query("SELECT token,amount,day_of_month,status,next_due,cycles_paid FROM donor_pledges WHERE donor_phone=$1 ORDER BY created_at DESC LIMIT 20", [phone]);
    const byFy = {}; let total = 0;
    d.rows.forEach((x) => { const fy = fyOf(x.paid_at); byFy[fy] = (byFy[fy] || 0) + Number(x.amount); total += Number(x.amount); });
    return { name: d.rows[0] ? d.rows[0].donor_name : '', donations: d.rows, pledges: p.rows, byFy, total };
  }
  app.get('/api/donor/me', async (req, res) => {
    try {
      const h = req.headers.authorization || ''; const phone = readToken(h.startsWith('Bearer ') ? h.slice(7) : '');
      if (!phone) return res.status(401).json({ error: 'Session expired. Please log in again.' });
      await ready; const x = await donorData(phone);
      let work = [];
      try { await impact.tablesReady; const nos = x.donations.map((r) => r.receipt_no).filter(Boolean); if (nos.length) { const w = await pool.query("SELECT id,title,body,photo_url,village,created_at,receipts FROM nsf_updates WHERE published=TRUE AND receipts && $1::text[] ORDER BY created_at DESC LIMIT 30", [nos]); work = w.rows.map((u) => ({ id: u.id, title: u.title, body: u.body, photo: u.photo_url && /^https?:|^data:/.test(u.photo_url) ? u.photo_url : (u.photo_url ? `${PUBLIC_BASE_URL}/${String(u.photo_url).replace(/^\//, '')}` : ''), village: u.village || '', date: fmtDate(u.created_at), receipts: u.receipts.filter((n) => nos.includes(n)) })); } } catch (e) { console.error('DONOR WORK ERROR', e.message); }
      res.set('Cache-Control', 'no-store').json({ work, name: x.name, total: x.total, byFy: x.byFy,
        donations: x.donations.map((r) => ({ orderId: r.order_id, receiptNo: r.receipt_no, amount: Number(r.amount), purpose: r.purpose || '', date: fmtDate(r.paid_at), fy: fyOf(r.paid_at), monthly: !!r.pledge_id, receiptUrl: receiptLink(r.order_id) })),
        pledges: x.pledges.map((p) => ({ amount: Number(p.amount), day: p.day_of_month, status: p.status, nextDue: fmtDate(p.next_due), cyclesPaid: p.cycles_paid, manageUrl: payUrl(p.token) })) });
    } catch (e) { res.status(500).json({ error: 'Could not load your donations.' }); }
  });
  app.get('/api/donor/statement', async (req, res) => {
    try {
      const phone = readToken(req.query.token); if (!phone) return res.status(401).send('Session expired. Please log in again.');
      const fy = /^\d{4}-\d{2}$/.test(String(req.query.fy || '')) ? String(req.query.fy) : fyOf(new Date());
      await ready; const x = await donorData(phone); const rows = x.donations.filter((r) => fyOf(r.paid_at) === fy).reverse();
      const sum = rows.reduce((a, r) => a + Number(r.amount), 0);
      res.set('Cache-Control', 'no-store').type('html').send(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>80G Donation Statement ${esc(fy)}</title>
<style>body{font-family:Arial,'Noto Sans Devanagari',sans-serif;margin:0;padding:18px;background:#eef3f7;color:#14263d}.s{max-width:760px;margin:auto;background:#fff;padding:24px;border-radius:12px;border:2px solid #0d2942}h1{margin:0;font-size:22px;color:#0d2942}table{width:100%;border-collapse:collapse;margin:14px 0}td,th{border-bottom:1px solid #dde5ee;padding:8px;text-align:left;font-size:14px}th{background:#f3f7fb}.r{text-align:right}.n{font-size:12px;color:#5b6b80;line-height:1.55}button{margin:14px 0 0;padding:11px 18px;border:0;border-radius:9px;background:#0d2942;color:#fff;font-weight:700}@media print{button{display:none}body{background:#fff;padding:0}}</style></head><body><div class="s">
<h1>${esc(REG.name)}</h1><div class="n">Regd. Under Companies Act 2013 (Section 8) · Reg. No. ${esc(REG.cin)} · PAN ${esc(REG.pan)}<br>80G URN ${esc(REG.reg80g.urn)} (${esc(REG.reg80g.status)}, dated ${esc(REG.reg80g.date)}, ${esc(REG.reg80g.ay)}) · 12A URN ${esc(REG.reg12a.urn)}</div>
<h2 style="font-size:17px;margin:16px 0 2px">Donation statement · FY ${esc(fy)}</h2><div class="n">Donor: <b>${esc(x.name)}</b> · Mobile: ${esc(phone)}</div>
<table><tr><th>Date</th><th>Receipt No.</th><th>On A/c of</th><th class="r">Amount (Rs.)</th></tr>${rows.map((r) => `<tr><td>${esc(fmtDate(r.paid_at))}</td><td>${esc(r.receipt_no)}</td><td>${esc(r.purpose || 'Donation')}</td><td class="r">${esc(Number(r.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 }))}</td></tr>`).join('') || '<tr><td colspan="4">No donations in this financial year.</td></tr>'}
<tr><th colspan="3" class="r">Total</th><th class="r">${esc(sum.toLocaleString('en-IN', { minimumFractionDigits: 2 }))}</th></tr></table>
<div class="n">This statement lists online donations received through our website. Deduction under Section 80G depends on the Income-tax Act, 1961, applicable limits and your tax regime; cash donations above Rs. 2,000 are not eligible. Please consult your tax advisor. Keep the individual receipts for filing.</div>
<button onclick="window.print()">Download / Print PDF</button></div></body></html>`);
    } catch (e) { res.status(500).send('Could not build the statement.'); }
  });

  /* ---------------- WhatsApp status + approval notify (admin) ---------------- */
  app.get('/api/admin/whatsapp-status', requireAdmin, (req, res) => res.json({ configured: Boolean(WA.token && WA.phoneId), donation: !!WA.donation, pledge: !!WA.pledge, approval: !!WA.approval }));
  app.post('/api/admin/notify/approval', requireAdmin, async (req, res) => {
    try { const b = req.body || {}; res.json(await notifyApproval({ phone: b.phone, name: clean(b.name, 80), subject: clean(b.subject, 120), status: clean(b.status, 60) })); }
    catch (e) { res.status(500).json({ error: 'Could not send.' }); }
  });

  /* ---------------- AKM-SM approvals summary ---------------- */
  async function count(sql) { try { const r = await pool.query(sql); return Number(r.rows[0].n); } catch (e) { return null; } }
  let sumCache = null, sumInflight = null;
  global.nsfSummaryBust = () => { sumCache = null; };
  async function loadSummary() {
    if (sumCache && Date.now() - sumCache.at < 30000) return sumCache.value;
    if (sumInflight) return sumInflight;
    sumInflight = (async () => {
      const side = global.nsfSidecar || {};
      const tbl = (t, k, s) => side[k] ? s : t;
      const j = (t) => `SELECT COUNT(*)::int AS n FROM ${t} WHERE LOWER(COALESCE(data->>'status','pending')) IN ('pending','submitted','new','')`;
      // two small batches instead of ten simultaneous queries, so the pool is never starved
      const a = await Promise.all([
        count(j(tbl('volunteers', 'volunteer', 'nsf_volunteer_list_cache'))),
        count(j(tbl('internships', 'internship', 'nsf_internship_list_cache'))),
        count(`SELECT COUNT(*)::int AS n FROM ${tbl('internships', 'internship', 'nsf_internship_list_cache')} WHERE data ? 'pendingFormRevision' AND LOWER(COALESCE(data->>'formRevisionStatus',''))='pending'`),
        count(j(tbl('project_submissions', 'project', 'nsf_project_submission_list_cache'))),
        count("SELECT COUNT(*)::int AS n FROM nsf_finance_expenses WHERE status='PENDING'")
      ]);
      const b = await Promise.all([
        count("SELECT COUNT(*)::int AS n FROM members m LEFT JOIN nsf_sac_member_flags f ON f.member_id=m.id WHERE COALESCE(f.approval, LOWER(COALESCE(m.data->>'status', m.data->>'membershipStatus','pending'))) IN ('pending','submitted','new','')"),
        count("SELECT COUNT(*)::int AS n FROM community_help_requests WHERE LOWER(status)='pending'"),
        count("SELECT COUNT(*)::int AS n FROM nsf_jansamadhan_cases WHERE LOWER(status) IN ('submitted','pending','new')"),
        count("SELECT COUNT(*)::int AS n FROM donor_pledges WHERE status='ACTIVE' AND next_due<=CURRENT_DATE AND cycles_paid>0"),
        count("SELECT COUNT(*)::int AS n FROM nsf_fundraisers WHERE status='PENDING'")
      ]);
      const [vol, intern, internEdit, proj, expenses] = a; const [members, help, jan, pledgesDue, fundr] = b;
      const items = { volunteers: vol, internships: (intern || 0) + (internEdit || 0) || (intern === null ? null : 0), members, projectSubmissions: proj, financeApprovals: expenses, communityRequests: help, jansamadhan: jan, donationPledges: pledgesDue, fundraisers: fundr };
      const total = Object.values(items).reduce((x, v) => x + (v || 0), 0);
      const value = { items, total, detail: { internshipEdits: internEdit } };
      sumCache = { at: Date.now(), value };
      return value;
    })();
    try { return await sumInflight; } finally { sumInflight = null; }
  }
  app.get('/api/akmsm/summary', requireAdmin, async (req, res) => {
    try {
      return res.set('Cache-Control', 'no-store').json(await loadSummary());
    } catch (e) { console.error('AKMSM SUMMARY ERROR', e); return res.status(500).json({ error: 'Could not load summary.' }); }
  });
  app.get('/api/akmsm/summary-legacy', requireAdmin, async (req, res) => {
    try {
      const j = (t) => `SELECT COUNT(*)::int AS n FROM ${t} WHERE LOWER(COALESCE(data->>'status','pending')) IN ('pending','submitted','new','')`;
      const [vol, intern, internEdit, members, proj, expenses, help, jan, pledgesDue, fundr] = await Promise.all([
        count(j('volunteers')),
        count(j('internships')),
        count("SELECT COUNT(*)::int AS n FROM internships WHERE data ? 'pendingFormRevision' AND LOWER(COALESCE(data->>'formRevisionStatus',''))='pending'"),
        count("SELECT COUNT(*)::int AS n FROM members m LEFT JOIN nsf_sac_member_flags f ON f.member_id=m.id WHERE COALESCE(f.approval, LOWER(COALESCE(m.data->>'status', m.data->>'membershipStatus','pending'))) IN ('pending','submitted','new','')"),
        count(j('project_submissions')),
        count("SELECT COUNT(*)::int AS n FROM nsf_finance_expenses WHERE status='PENDING'"),
        count("SELECT COUNT(*)::int AS n FROM community_help_requests WHERE LOWER(status)='pending'"),
        count("SELECT COUNT(*)::int AS n FROM nsf_jansamadhan_cases WHERE LOWER(status) IN ('submitted','pending','new')"),
        count("SELECT COUNT(*)::int AS n FROM donor_pledges WHERE status='ACTIVE' AND next_due<=CURRENT_DATE AND cycles_paid>0"),
        count("SELECT COUNT(*)::int AS n FROM nsf_fundraisers WHERE status='PENDING'")
      ]);
      const items = { volunteers: vol, internships: (intern || 0) + (internEdit || 0) || (intern === null ? null : 0), members, projectSubmissions: proj, financeApprovals: expenses, communityRequests: help, jansamadhan: jan, donationPledges: pledgesDue, fundraisers: fundr };
      const total = Object.values(items).reduce((a, v) => a + (v || 0), 0);
      res.set('Cache-Control', 'no-store').json({ items, total, detail: { internshipEdits: internEdit } });
    } catch (e) { console.error('AKMSM SUMMARY ERROR', e); res.status(500).json({ error: 'Could not load summary.' }); }
  });

  const impact = require('./nsf-impact-routes')({ app, pool, requireAdmin, publicFormLimiter, ready, clean, esc, fmtDate, waSend, WA, DONATION_SITE_URL, PUBLIC_BASE_URL, getCommunityReady: opts.getCommunityReady });
  global.nsfGrowth = { afterDonation, notifyApproval, renderReceipt, runCycle, REG };
  return { REG, rupeesInWords, nextDueFrom, fyOf };
};
module.exports._internals = { rupeesInWords, nextDueFrom, fyOf, REG };
