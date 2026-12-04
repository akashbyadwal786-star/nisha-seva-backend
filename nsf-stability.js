'use strict';
/*
 * Stability layer for Hostinger + Supabase.
 *  1. guard():  every API request gets a 25 s deadline. If the database is too slow the
 *               visitor receives a clean JSON 503 (retryable) instead of Hostinger's
 *               HTML "504 Gateway Timeout", and the hung request can no longer pile up.
 *  2. setupListSidecars(): makes sure the compact "list cache" tables used by the admin
 *               Student Projects / Internships lists exist, are kept in sync by triggers
 *               and are fully back-filled. Big base64 files stay out of list queries.
 *  3. Falls back safely (never a 500) while the side tables are still being prepared.
 */

function guard(app, pool) {
  const SKIP = /(upload|export|download|pdf|receipt|backup|certificate|zip|file|image|photo|broadcast)/i;
  app.use((req, res, next) => {
    if (!req.path.startsWith('/api/') || SKIP.test(req.path) || /multipart/i.test(String(req.headers['content-type'] || ''))) return next();
    const started = Date.now();
    const timer = setTimeout(() => {
      if (res.headersSent) return;
      console.warn(`[API DEADLINE] ${req.method} ${req.path} gave up after ${Date.now() - started}ms poolTotal=${pool.totalCount} poolIdle=${pool.idleCount} poolWaiting=${pool.waitingCount}`);
      try {
        res.status(503).set('Retry-After', '5').json({ error: 'Server थोड़ा busy है (database ने देर से जवाब दिया)। कृपया 5-10 सेकंड बाद दोबारा कोशिश करें।', retryable: true });
      } catch (e) { /* ignore */ }
      // the slow handler may still finish later: make its late writes harmless
      const noop = function () { return res; };
      res.json = noop; res.send = noop; res.status = noop; res.set = noop; res.end = noop; res.setHeader = noop; res.header = noop;
    }, Number(process.env.NSF_API_DEADLINE_MS) || 25000);
    const clear = () => clearTimeout(timer);
    res.once('finish', clear); res.once('close', clear);
    next();
  });
}

const STRIP = (col) => `COALESCE((SELECT jsonb_object_agg(k, CASE WHEN k = 'projectFile' AND jsonb_typeof(v) = 'object' THEN jsonb_strip_nulls(jsonb_build_object('name', v->'name', 'type', v->'type', 'size', v->'size')) ELSE v END) FROM jsonb_each(${col}) AS e(k, v) WHERE NOT (jsonb_typeof(v) = 'string' AND (v #>> '{}') LIKE 'data:%;base64,%')), '{}'::jsonb)`;

const state = { project: false, internship: false, volunteer: false, member: false };
global.nsfSidecar = state;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function ensureOne(pool, label, src, side, trg, fn) {
  const idType = await pool.query("SELECT data_type FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1 AND column_name = 'id'", [src]);
  const dt = idType.rows[0] ? idType.rows[0].data_type : 'integer';
  const colType = dt === 'bigint' ? 'bigint' : dt === 'uuid' ? 'uuid' : /int/.test(dt) ? 'integer' : 'text';
  await pool.query(`CREATE TABLE IF NOT EXISTS ${side} (id ${colType} PRIMARY KEY, created_at timestamptz NOT NULL DEFAULT NOW(), data jsonb NOT NULL DEFAULT '{}'::jsonb)`);
  await pool.query(`CREATE INDEX IF NOT EXISTS ${side}_order_idx ON ${side} (created_at DESC, id DESC)`);
  // add our own sync trigger unless some other cache trigger already maintains this table
  const other = await pool.query(`SELECT 1 FROM pg_trigger t JOIN pg_proc p ON p.oid = t.tgfoid WHERE t.tgrelid = $1::regclass AND NOT t.tgisinternal AND t.tgname <> $2 AND p.proname ILIKE '%cache%' LIMIT 1`, [src, trg]);
  if (!other.rows.length) {
    await pool.query(`CREATE OR REPLACE FUNCTION ${fn}() RETURNS trigger LANGUAGE plpgsql AS $f$
      BEGIN
        IF TG_OP = 'DELETE' THEN DELETE FROM ${side} WHERE id = OLD.id; RETURN OLD; END IF;
        INSERT INTO ${side} (id, created_at, data) VALUES (NEW.id, NEW.created_at, ${STRIP('NEW.data')})
          ON CONFLICT (id) DO UPDATE SET created_at = EXCLUDED.created_at, data = EXCLUDED.data;
        RETURN NEW;
      END $f$`);
    await pool.query(`DROP TRIGGER IF EXISTS ${trg} ON ${src}`);
    await pool.query(`CREATE TRIGGER ${trg} AFTER INSERT OR UPDATE OR DELETE ON ${src} FOR EACH ROW EXECUTE FUNCTION ${fn}()`);
  }
  // back-fill rows that are missing, a few at a time so the database is never starved
  const cnt = async () => {
    const a = await pool.query(`SELECT COUNT(*)::int AS n FROM ${src}`);
    const b = await pool.query(`SELECT COUNT(*)::int AS n FROM ${side}`);
    return [a.rows[0].n, b.rows[0].n];
  };
  let [srcN, sideN] = await cnt();
  let guardLoops = 0;
  while (sideN < srcN && guardLoops++ < 5000) {
    await pool.query(`INSERT INTO ${side} (id, created_at, data) SELECT s.id, s.created_at, ${STRIP('s.data')} FROM ${src} s WHERE NOT EXISTS (SELECT 1 FROM ${side} c WHERE c.id = s.id) ORDER BY s.created_at DESC LIMIT 20 ON CONFLICT (id) DO NOTHING`);
    const after = (await pool.query(`SELECT COUNT(*)::int AS n FROM ${side}`)).rows[0].n;
    if (after <= sideN) break;          // no progress: nothing left to copy
    sideN = after;
    await sleep(120);
  }
  console.log(`[LIST CACHE] ${label}: ready (${sideN}/${srcN} rows)`);
}

function setupListSidecars(pool, waitFor) {
  (async () => {
    try { await waitFor; } catch (e) { return; }
    for (const job of [
      ['project', 'project_submissions', 'nsf_project_submission_list_cache', 'nsf_project_list_cache_trg', 'nsf_sync_project_list_cache'],
      ['internship', 'internships', 'nsf_internship_list_cache', 'nsf_internship_list_cache_trg', 'nsf_sync_internship_list_cache'],
      ['volunteer', 'volunteers', 'nsf_volunteer_list_cache', 'nsf_volunteer_list_cache_trg', 'nsf_sync_volunteer_list_cache'],
      ['member', 'members', 'nsf_member_list_cache', 'nsf_member_list_cache_trg', 'nsf_sync_member_list_cache']
    ]) {
      try { await ensureOne(pool, job[0], job[1], job[2], job[3], job[4]); state[job[0]] = true; }
      catch (e) { state[job[0]] = false; console.error(`[LIST CACHE] ${job[0]} setup failed (falling back to direct queries):`, e.message || e); }
    }
  })();
}

const PROJECT_SUMMARY_SQL = `SELECT id, created_at, ${STRIP('data')} AS data FROM project_submissions ORDER BY created_at DESC, id DESC LIMIT $1 OFFSET $2`;

module.exports = { guard, setupListSidecars, PROJECT_SUMMARY_SQL, STRIP, state };
