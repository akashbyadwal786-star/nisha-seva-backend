require('dotenv').config();

const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const crypto = require('crypto');
const fs = require('fs');
const nodemailer = require('nodemailer');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

const {
  readDB,
  readCollection,
  writeDB: rawWriteDB,
  nextId,
  pool
} = require('./db');
const nsfStability = require('./nsf-stability');

// Every successful write of the shared JSON document also drops the in-memory public cache.
async function writeDB(data) {
  const result = await rawWriteDB(data);
  if (global.nsfMemoClear) global.nsfMemoClear();
  return result;
}

const {
  createClient
} = require('@supabase/supabase-js');


/* =========================================================
   REQUIRED SERVER CONFIGURATION
   ========================================================= */
const requiredEnv = [
  'DATABASE_URL',
  'ADMIN_USERNAME',
  'ADMIN_PASSWORD',
  'SUPABASE_URL',
  'SUPABASE_SERVICE_ROLE_KEY'
];
const missingEnv = requiredEnv.filter((key) => !String(process.env[key] || '').trim());
if (missingEnv.length) {
  throw new Error(`Missing required environment variables: ${missingEnv.join(', ')}. Configure them in Hostinger Environment; do not commit secrets.`);
}
if (String(process.env.ADMIN_PASSWORD).length < 12) {
  throw new Error('ADMIN_PASSWORD must be at least 12 characters long.');
}

/* =========================================================
   SUPABASE
   ========================================================= */
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }
);


/* =========================================================
   APP CONFIG
   ========================================================= */

const app = express();

// Hostinger routes requests through one reverse proxy. Trust exactly one hop so
// express-rate-limit can read the forwarded client IP without trusting arbitrary
// client-supplied proxy chains. Keep this before all rate-limit middleware.
app.set('trust proxy', 1);

// 25 s deadline per API request: clean retryable JSON 503 instead of a gateway 504.
nsfStability.guard(app, pool);

// Tiny in-memory cache for public pages (stale-while-revalidate + de-duplicated refresh).
// Slow hosted-DB round trips are paid once per TTL instead of once per visitor.
(() => {
  const m = new Map();
  global.nsfMemo = function nsfMemo(key, ttlMs, fn) {
    const now = Date.now(); let e = m.get(key);
    if (e && e.has && now - e.at < ttlMs) return Promise.resolve(e.val);
    if (e && e.p) return e.has ? Promise.resolve(e.val) : e.p;
    if (!e) { e = {}; m.set(key, e); }
    e.p = fn().then((v) => { e.val = v; e.has = true; e.at = Date.now(); e.p = null; return v; }, (err) => { e.p = null; throw err; });
    e.p.catch(() => {});
    return e.has ? Promise.resolve(e.val) : e.p;
  };
  global.nsfMemoClear = () => m.clear();
})();
// Any successful admin change clears the public cache so edits show up immediately.
app.use('/api/admin', (req, res, next) => {
  if (req.method !== 'GET') res.once('finish', () => { if (res.statusCode < 400 && global.nsfMemoClear) global.nsfMemoClear(); });
  next();
});

// Low-overhead API timing: logs only slow request path + status + duration.
// Query strings, request bodies, tokens and personal data are never logged.
app.use((req, res, next) => {
  if (!req.path.startsWith('/api/')) return next();
  const startedAt = process.hrtime.bigint();
  res.once('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
    if (durationMs >= 750) {
      console.warn(`[API SLOW] ${req.method} ${req.route?.path || req.path} status=${res.statusCode} duration=${durationMs.toFixed(1)}ms poolTotal=${pool.totalCount} poolIdle=${pool.idleCount} poolWaiting=${pool.waitingCount}`);
    }
  });
  next();
});

// Security headers. CSP is disabled because the existing HTML uses inline scripts
// and trusted CDN assets; enable a nonce-based CSP before removing this exception.
app.disable('x-powered-by');
app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many login attempts. Please wait 15 minutes and try again.' }
});
const publicFormLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many requests. Please wait and try again.' }
});

const PORT =
  process.env.PORT || 4000;

const ADMIN_USERNAME = process.env.ADMIN_USERNAME;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;

// Set both values in Hostinger Environment for a separate coordinator account.
const COORDINATOR_USERNAME = process.env.COORDINATOR_USERNAME || '';
const COORDINATOR_PASSWORD = process.env.COORDINATOR_PASSWORD || '';
const SECRETARY_USERNAME = process.env.SECRETARY_USERNAME || '';
const SECRETARY_PASSWORD = process.env.SECRETARY_PASSWORD || '';

// Treasurer username is intentionally fixed as requested; set only the password in Hostinger.
const TREASURER_USERNAME = 'NISHASEVA';
const TREASURER_PASSWORD = process.env.TREASURER_PASSWORD || '';

const PUBLIC_BASE_URL =
  process.env.PUBLIC_BASE_URL ||
  'https://api.nishasevafoundation.org';
   


/* =========================================================
   MIDDLEWARE
   ========================================================= */

// CORS: allow the production website on both apex and www hosts.
// ALLOWED_ORIGINS can add extra trusted origins, but cannot remove these defaults.
const defaultAllowedOrigins = [
  'https://nishasevafoundation.org',
  'https://www.nishasevafoundation.org',
  // The admin panel is also served from this API host (/admin).
  'https://api.nishasevafoundation.org'
];
const configuredAllowedOrigins = String(process.env.ALLOWED_ORIGINS || '')
  .split(',').map(value => value.trim()).filter(Boolean);
const allowedOrigins = [...new Set([...defaultAllowedOrigins, ...configuredAllowedOrigins])];
app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    console.warn('CORS blocked origin:', origin);
    return callback(null, false);
  },
  methods: ['GET','POST','PUT','PATCH','DELETE','OPTIONS'],
  allowedHeaders: ['Content-Type','Authorization'],
  optionsSuccessStatus: 204,
  maxAge: 86400
}));
// Explicit preflight response for browsers sending Authorization headers.
app.options('*', cors({
  origin: (origin, callback) => callback(null, !origin || allowedOrigins.includes(origin)),
  methods: ['GET','POST','PUT','PATCH','DELETE','OPTIONS'],
  allowedHeaders: ['Content-Type','Authorization'],
  optionsSuccessStatus: 204,
  maxAge: 86400
}));

// Lightweight API diagnostic. Does not expose credentials or database contents.
app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    return res.json({ success: true, service: 'nisha-seva-api', database: 'connected' });
  } catch (error) {
    console.error('API HEALTH CHECK ERROR:', error);
    return res.status(503).json({ success: false, service: 'nisha-seva-api', database: 'unavailable' });
  }
});

app.use(
  express.json({
    limit: '30mb',
    verify: (req, res, buf) => { if (req.originalUrl && req.originalUrl.startsWith('/api/donations/webhook')) req.rawBody = Buffer.from(buf); }
  })
);

app.use(
  express.urlencoded({
    extended: true,
    limit: '30mb'
  })
);

app.use((req, res, next) => (global.nsfErrorMW ? global.nsfErrorMW(req, res, next) : next()));

/* Public website data (programs, events, gallery, documents, donors, stats, ...) is served from a short memory cache,
   so the homepage never waits on the database. Any successful write clears it at once. */
const nsfPubCache = new Map();
const NSF_PUB_RE = /^\/api\/(public-impact-stats|programs|events|gallery|documents|donors|public\/(members|transparency|donor-wall|impact|site-settings|schemes|fundraisers))(\?|$)/;
app.use('/api', (req, res, next) => {
  if (req.method !== 'GET' || req.headers.authorization || !NSF_PUB_RE.test(req.originalUrl)) return next();
  const key = req.originalUrl, hit = nsfPubCache.get(key);
  res.set('Cache-Control', 'public, max-age=15, stale-while-revalidate=120');
  if (hit && !req.headers['x-nsf-warm'] && Date.now() - hit.at < 300000) { res.set('X-Cache', 'HIT'); return res.status(200).type('application/json').send(hit.body); }
  const origJson = res.json.bind(res);
  res.json = (b) => {
    try { if (res.statusCode === 200) { nsfPubCache.set(key, { at: Date.now(), body: JSON.stringify(b) }); if (nsfPubCache.size > 200) nsfPubCache.delete(nsfPubCache.keys().next().value); } } catch (_) {}
    return origJson(b);
  };
  next();
});

/* Any successful write (POST/PUT/PATCH/DELETE) on /api invalidates the admin list cache,
   so a record that was just saved never reappears with old data on the next admin refresh. */
app.use('/api', (req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS') {
    res.on('finish', () => {
      if (res.statusCode < 400) { try { nsfClearAdminListCache(); } catch (_) {} try { if (global.nsfSummaryBust) global.nsfSummaryBust(); } catch (_) {} try { nsfVolPhotoCache.clear(); } catch (_) {} try { nsfPubCache.clear(); } catch (_) {} }
    });
  }
  next();
});



/* =========================================================
   LOCAL UPLOADS
   ========================================================= */

const uploadsDir =
  path.join(
    __dirname,
    'uploads'
  );

if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(
    uploadsDir,
    {
      recursive: true
    }
  );
}


/* =========================================================
   FAST STATIC DELIVERY (gzip / brotli, ETag, cache headers)
   The public page (/) and admin files are large text files; sending them uncompressed made the site slow.
   Compressed copies are built once, kept in memory and re-built only when the file changes.
   ========================================================= */
const nsfZlib = require('zlib');
const nsfFastCache = new Map();
const NSF_FAST_TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
async function nsfFastSend(req, res, filePath, cacheControl) {
  const fsp = require('fs').promises;
  const st = await fsp.stat(filePath);
  if (!st.isFile() || st.size > 12 * 1024 * 1024) { const e = new Error('not servable'); e.code = 'ENOENT'; throw e; }
  const ext = require('path').extname(filePath).toLowerCase();
  const type = NSF_FAST_TYPES[ext] || 'application/octet-stream';
  const etag = '"' + st.size.toString(16) + '-' + Math.floor(st.mtimeMs).toString(16) + '"';
  res.set({ 'Content-Type': type, 'ETag': etag, 'Cache-Control': cacheControl || 'public, max-age=0, must-revalidate', 'Vary': 'Accept-Encoding', 'X-Content-Type-Options': 'nosniff' });
  if (req.headers['if-none-match'] === etag || String(req.headers['if-none-match'] || '').split(',').map((x) => x.trim()).includes(etag)) return res.status(304).end();
  const ae = String(req.headers['accept-encoding'] || '');
  const enc = /\bbr\b/.test(ae) ? 'br' : (/\bgzip\b/.test(ae) ? 'gzip' : 'identity');
  let ent = nsfFastCache.get(filePath);
  if (!ent || ent.etag !== etag) {
    ent = { etag, raw: await fsp.readFile(filePath), gz: null, br: null };
    nsfFastCache.set(filePath, ent);
  }
  let body = ent.raw;
  if (enc === 'br') {
    if (!ent.br) ent.br = await new Promise((ok, bad) => nsfZlib.brotliCompress(ent.raw, { params: { [nsfZlib.constants.BROTLI_PARAM_QUALITY]: 8, [nsfZlib.constants.BROTLI_PARAM_SIZE_HINT]: ent.raw.length } }, (e, b) => e ? bad(e) : ok(b)));
    body = ent.br;
  } else if (enc === 'gzip') {
    if (!ent.gz) ent.gz = await new Promise((ok, bad) => nsfZlib.gzip(ent.raw, { level: 7 }, (e, b) => e ? bad(e) : ok(b)));
    body = ent.gz;
  }
  if (enc !== 'identity') res.set('Content-Encoding', enc);
  res.set('Content-Length', String(body.length));
  return req.method === 'HEAD' ? res.end() : res.end(body);
}
global.nsfFastSend = nsfFastSend;
/* admin files (index.html, sac/sac-module.js, ...) are sent compressed and revalidated with ETag */
app.use('/admin', (req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  try {
    const rel = decodeURIComponent(req.path || '/');
    if (rel.includes('\0') || rel.includes('..')) return next();
    const base = require('path').join(__dirname, 'admin');
    let target = require('path').join(base, rel === '/' || rel === '' ? 'index.html' : rel);
    if (!target.startsWith(base)) return next();
    const ext = require('path').extname(target).toLowerCase();
    if (!NSF_FAST_TYPES[ext]) return next();
    if (rel.startsWith('/sac/')) res.set('Cross-Origin-Resource-Policy', 'cross-origin');
    nsfFastSend(req, res, target, ext === '.html' ? 'no-cache' : 'public, max-age=300, must-revalidate').catch(() => next());
  } catch (_) { next(); }
});

app.use(
  '/uploads',
  express.static(uploadsDir)
);

/* AK-SAC: allow the admin page to load /admin/sac/sac-module.js even from another origin (helmet defaults to same-origin) */
app.use('/admin/sac', (req, res, next) => { res.set('Cross-Origin-Resource-Policy', 'cross-origin'); next(); });

app.use(
  '/admin',
  express.static(
    path.join(
      __dirname,
      'admin'
    )
  )
);

// Student Portal is hosted with the public website. When this backend/API
// subdomain receives the same page URL, send the browser to the canonical
// public-site page and preserve QR profile query strings.
app.get('/student-portal.html', (req, res) => {
  const queryIndex = String(req.originalUrl || '').indexOf('?');
  const query = queryIndex >= 0 ? req.originalUrl.slice(queryIndex) : '';
  return res.redirect(302, `https://nishasevafoundation.org/student-portal.html${query}`);
});


/* =========================================================
   ADMIN AUTH
   ========================================================= */

const sessions =
  new Map();

const SESSION_TTL_MS =
  12 * 60 * 60 * 1000;


function requireAdmin(
  req,
  res,
  next
) {

  const header =
    req.headers.authorization || '';

  const token =
    header.startsWith('Bearer ')
      ? header.slice(7)
      : null;

  const session = token && sessions.get(token);

  if (!session || session.expiresAt < Date.now()) {
    if (token) sessions.delete(token);
    return res.status(401).json({ error: 'Unauthorized' });
  }

  // Master Admin can switch any panel off: a disabled panel's sessions stop working at once.
  if (global.nsfPanels && !global.nsfPanels.isEnabled(session.role)) {
    sessions.delete(token);
    return res.status(403).json({ error: 'यह पैनल मास्टर एडमिन ने बंद किया है। / This panel is disabled by the Master Admin.', panelDisabled: true });
  }

  const coordShared = /^\/api\/coord\//.test(req.path) ||
    (req.path === '/api/secretary/records' && ['GET','POST'].includes(req.method)) ||
    (req.path === '/api/secretary/documents' && req.method === 'GET') ||
    /^\/api\/secretary\/documents\/\d+\/download$/.test(req.path);

  // Education panel: student / internship / certificate / project work + its own programs.
  if (session.role === 'education' && !(
    /^\/api\/internships(?:\/|$)/.test(req.path) ||
    req.path === '/api/admin/logout' ||
    req.path === '/api/student/accounts' ||
    /^\/api\/projectSubmissions(?:\/|$)/.test(req.path) ||
    /^\/api\/certificates(?:\/|$)/.test(req.path) ||
    /^\/api\/admin\/student-impact(?:\/|$)/.test(req.path) ||
    /^\/api\/sac\/(?:free-documents|free-meta|assets)(?:\/|$)/.test(req.path) ||
    /^\/api\/edu\//.test(req.path) ||
    (req.path === '/api/coord/reports' && req.method === 'POST')
  )) {
    return res.status(403).json({ error: 'Forbidden: Education panel access is limited to education work.' });
  }

  // Coordinator can access internship endpoints plus the coordination workspace.
  if (session.role === 'coordinator' && !(
    coordShared ||
    /^\/api\/internships(?:\/|$)/.test(req.path) ||
    req.path === '/api/admin/logout' ||
    req.path === '/api/student/accounts' ||
    /^\/api\/projectSubmissions(?:\/|$)/.test(req.path) ||
    /^\/api\/certificates(?:\/|$)/.test(req.path) ||
    /^\/api\/admin\/student-impact(?:\/|$)/.test(req.path) ||
    /^\/api\/sac\/(?:free-documents|free-meta|assets)(?:\/|$)/.test(req.path) // internship certificate studio
  )) {
    return res.status(403).json({ error: 'Forbidden: coordinator access is limited to internship management' });
  }

  if (session.role === 'secretary') {
    const allowedPath = (req.path === '/api/coord/reports' && req.method === 'POST') || new Set(['/api/admin/logout','/api/members','/api/volunteers','/api/secretary/records','/api/secretary/member-requests','/api/secretary/documents']).has(req.path) ||
      /^\/api\/secretary\/documents\/\d+\/download$/.test(req.path) ||
      /^\/api\/volunteers\/\d+\/photo$/.test(req.path) ||
      /^\/api\/sac(?:\/|$)/.test(req.path); // AK-SAC Module (admin + secretary only; checked again inside the module)
    if (!allowedPath) return res.status(403).json({ error: 'Forbidden: General Secretary access is limited to Secretariat functions.' });
    if ((req.path === '/api/members' || req.path === '/api/volunteers') && req.method !== 'GET') return res.status(403).json({ error: 'General Secretary can only view applications and records.' });
    if (req.path === '/api/secretary/records' && !['GET','POST'].includes(req.method)) return res.status(403).json({ error: 'This Secretariat action is not permitted.' });
    if (req.path === '/api/secretary/member-requests' && req.method !== 'POST') return res.status(403).json({ error: 'This Secretariat action is not permitted.' });
  }

  if (!['admin','coordinator','treasurer','secretary','education'].includes(session.role) || (session.role === 'treasurer' && req.path !== '/api/admin/logout')) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  req.userRole = session.role;
  req.userName = session.user || session.role;
  if (global.nsfPanels) global.nsfPanels.afterRequest(req, res);
  next();
}

/* =========================================================
   STUDENT IMPACT SUITE ROUTES
   ========================================================= */
// Register after requireAdmin is defined so all admin routes use the same session auth.
require('./nsf-panels-routes')({
  app, pool, requireAdmin, authLimiter, sessions, SESSION_TTL_MS, ADMIN_PASSWORD,
  envCreds: {
    coordinator: { u: COORDINATOR_USERNAME, p: COORDINATOR_PASSWORD },
    secretary: { u: SECRETARY_USERNAME, p: SECRETARY_PASSWORD },
    treasurer: { u: TREASURER_USERNAME, p: TREASURER_PASSWORD }
  }
});
const registerStudentImpactRoutes = require('./student-impact-routes');
registerStudentImpactRoutes({ app, pool, requireAdmin, publicFormLimiter });


/* =========================================================
   ADMIN LOGIN
   ========================================================= */

app.post(
  '/api/admin/login',
  authLimiter,
  async (req, res) => {

    const {
      username,
      password
    } = req.body || {};

    if (
      username === ADMIN_USERNAME &&
      password === ADMIN_PASSWORD
    ) {

      /* 2-step verification (only when the Master Admin has switched it on) */
      try {
        if (global.nsfSec && await global.nsfSec.needs2fa()) {
          res.locals.nsf2fa = true;
          return res.json({ need2fa: true, challenge: global.nsfSec.makeChallenge(username) });
        }
      } catch (twoFaError) { console.error('2FA gate error:', twoFaError.message); }

      const token =
        crypto.randomBytes(24)
          .toString('hex');

      sessions.set(token, { expiresAt: Date.now() + SESSION_TTL_MS, role: 'admin', user: String(ADMIN_USERNAME) });

      return res.json({ token, role: 'admin' });

    }

    res.status(401).json({
      error:
        'Invalid username or password'
    });

  }
);


/* Coordinator / Secretary / Treasurer / Education logins now live in nsf-panels-routes.js (/api/panel/login + legacy paths). */

/* =========================================================
   ADMIN LOGOUT
   ========================================================= */

app.post(
  '/api/admin/logout',
  requireAdmin,
  (req, res) => {

    const header =
      req.headers.authorization || '';

    const token =
      header.startsWith('Bearer ')
        ? header.slice(7)
        : null;

    if (token) {
      sessions.delete(token);
    }

    res.json({
      ok: true
    });

  }
);


/* =========================================================
   IMAGE UPLOAD
   SUPABASE STORAGE
   ========================================================= */

const upload =
  multer({

    storage:
      multer.memoryStorage(),

    limits: {
      fileSize:
        5 * 1024 * 1024
    },

    fileFilter:
      (req, file, cb) => {

        const allowedTypes = [
          'image/jpeg',
          'image/png',
          'image/webp',
          'image/gif'
        ];

        if (
          allowedTypes.includes(
            file.mimetype
          )
        ) {

          cb(null, true);

        } else {

          cb(
            new Error(
              'Only JPG, PNG, WEBP and GIF images are allowed'
            )
          );

        }

      }

  });


/* =========================================================
   UPLOAD API
   ========================================================= */

app.post(
  '/api/upload',
  requireAdmin,
  upload.single('file'),
  async (req, res) => {

    let uploadedFileName =
      null;

    try {

      if (!req.file) {

        return res.status(400).json({
          error:
            'No file uploaded'
        });

      }


      /*
       * Get extension
       */

      let ext =
        path.extname(
          req.file.originalname
        )
        .replace(
          '.',
          ''
        )
        .toLowerCase();

      if (!ext) {

        ext =
          req.file.mimetype
            .split('/')
            .pop() || 'jpg';

      }


      /*
       * Safe unique file name
       */

      uploadedFileName =
        `gallery/${Date.now()}-${crypto.randomUUID()}.${ext}`;


      /*
       * Upload to Supabase
       */

      /*
       * Upload to the dedicated Supabase Storage bucket.
       * If the bucket is missing, create it once and retry.
       * This requires SUPABASE_SERVICE_ROLE_KEY on the backend.
       */
      const bucketName = 'gallery';
      const uploadOptions = {
        contentType: req.file.mimetype,
        cacheControl: '3600',
        upsert: false
      };

      let uploadResponse = await supabase.storage
        .from(bucketName)
        .upload(uploadedFileName, req.file.buffer, uploadOptions);

      if (uploadResponse.error && /bucket not found|not found/i.test(uploadResponse.error.message || '')) {
        const createResponse = await supabase.storage.createBucket(bucketName, {
          public: true,
          fileSizeLimit: 5 * 1024 * 1024,
          allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
        });

        // Ignore an already-existing bucket response; report other setup errors.
        if (createResponse.error && !/already exists|duplicate/i.test(createResponse.error.message || '')) {
          console.error('Supabase bucket creation error:', createResponse.error);
          return res.status(500).json({
            error: 'Supabase Storage bucket setup failed',
            details: createResponse.error.message
          });
        }

        uploadResponse = await supabase.storage
          .from(bucketName)
          .upload(uploadedFileName, req.file.buffer, uploadOptions);
      }

      if (uploadResponse.error) {
        console.error('Supabase upload error:', uploadResponse.error);
        const message = uploadResponse.error.message || 'Unknown Supabase Storage error';
        const likelySetupIssue = /permission|unauthorized|forbidden|invalid.*key|jwt/i.test(message);
        return res.status(500).json({
          error: 'Image upload failed',
          details: message,
          hint: likelySetupIssue
            ? 'Hostinger environment variables में SUPABASE_URL और SUPABASE_SERVICE_ROLE_KEY जाँचें।'
            : 'Supabase Dashboard → Storage में gallery bucket और उसकी settings जाँचें।'
        });
      }


      /*
       * Generate public URL
       */

      const {
        data: publicUrlData
      } =
        supabase.storage
          .from('gallery')
          .getPublicUrl(
            uploadedFileName
          );


      const imageUrl =
        publicUrlData &&
        publicUrlData.publicUrl
          ? publicUrlData.publicUrl
          : null;


      if (!imageUrl) {

        /*
         * Cleanup if URL was not generated
         */

        await supabase.storage
          .from('gallery')
          .remove([
            uploadedFileName
          ]);

        return res.status(500).json({
          error:
            'Could not generate image URL'
        });

      }


      /*
       * Return URL to Admin Panel
       */

      return res.json({

        ok: true,

        url:
          imageUrl,

        image:
          imageUrl,

        path:
          uploadedFileName

      });


    } catch (error) {

      console.error(
        'POST /api/upload:',
        error
      );


      /*
       * Cleanup uploaded file
       * if something failed afterwards
       */

      if (uploadedFileName) {

        try {

          await supabase.storage
            .from('gallery')
            .remove([
              uploadedFileName
            ]);

        } catch (
          cleanupError
        ) {

          console.error(
            'Upload cleanup error:',
            cleanupError
          );

        }

      }


      return res.status(500).json({
        error:
          error.message ||
          'Upload failed'
      });

    }

  }
);



/* =========================================================
   PRIVATE-ADMIN PDF UPLOADS FOR COMMUNITY CONTENT
   Dedicated bucket keeps PDF rules separate from image uploads.
   ========================================================= */
const pdfUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const isPdf = file.mimetype === 'application/pdf' && /\.pdf$/i.test(file.originalname || '');
    if (!isPdf) return cb(new Error('Only PDF documents are allowed.'));
    cb(null, true);
  }
});

app.post('/api/upload-document', requireAdmin, pdfUpload.single('file'), async (req, res) => {
  let uploadedPath = null;
  try {
    if (!req.file) return res.status(400).json({ error: 'No PDF document uploaded.' });
    const bucketName = 'resource-documents';
    uploadedPath = `community/${Date.now()}-${crypto.randomUUID()}.pdf`;
    const uploadOptions = { contentType: 'application/pdf', cacheControl: '3600', upsert: false };
    let result = await supabase.storage.from(bucketName).upload(uploadedPath, req.file.buffer, uploadOptions);
    if (result.error && /bucket not found|not found/i.test(result.error.message || '')) {
      const created = await supabase.storage.createBucket(bucketName, {
        public: true,
        fileSizeLimit: 15 * 1024 * 1024,
        allowedMimeTypes: ['application/pdf']
      });
      if (created.error && !/already exists|duplicate/i.test(created.error.message || '')) {
        console.error('PDF bucket creation error:', created.error);
        return res.status(500).json({ error: 'PDF Storage bucket setup failed', details: created.error.message });
      }
      result = await supabase.storage.from(bucketName).upload(uploadedPath, req.file.buffer, uploadOptions);
    }
    if (result.error) {
      console.error('PDF upload error:', result.error);
      return res.status(500).json({ error: 'PDF upload failed', details: result.error.message, hint: 'Supabase Storage में resource-documents bucket की settings जाँचें।' });
    }
    const { data } = supabase.storage.from(bucketName).getPublicUrl(uploadedPath);
    const url = data?.publicUrl || '';
    if (!url) {
      await supabase.storage.from(bucketName).remove([uploadedPath]);
      return res.status(500).json({ error: 'Could not generate PDF URL.' });
    }
    return res.json({ ok: true, url, path: uploadedPath, name: req.file.originalname, type: 'application/pdf' });
  } catch (error) {
    if (uploadedPath) {
      try { await supabase.storage.from('resource-documents').remove([uploadedPath]); } catch (cleanupError) { console.error('PDF cleanup error:', cleanupError); }
    }
    console.error('POST /api/upload-document:', error);
    return res.status(500).json({ error: error.message || 'PDF upload failed.' });
  }
});

/* =========================================================
   GENERIC CRUD ROUTES
   ========================================================= */

function crudRoutes(name) {


  /* -------------------------------------------------------
     PUBLIC READ
     ------------------------------------------------------- */

  app.get(
    `/api/${name}`,
    async (req, res) => {

      try {

        // public pages are served from a short in-memory cache (cleared on every admin save)
        let items = await (global.nsfMemo ? global.nsfMemo('coll:' + name, 20000, () => readCollection(name)) : readCollection(name));


        /*
         * Gallery compatibility:
         *
         * Old records may contain:
         * image
         * imageUrl
         * url
         * photo
         *
         * Normalize everything to image.
         */

        if (
          name === 'gallery'
        ) {

          items =
            items.map(
              item => {

                const image =
                  item.image ||
                  item.imageUrl ||
                  item.url ||
                  item.photo ||
                  '';

                return {
                  ...item,
                  image
                };

              }
            );

        }


        res.json(items);

      } catch (error) {

        console.error(
          `GET /api/${name}`,
          error
        );

        res.status(500).json({
          error:
            'Database error'
        });

      }

    }
  );


  /* -------------------------------------------------------
     ADMIN CREATE
     ------------------------------------------------------- */

  app.post(
    `/api/${name}`,
    publicFormLimiter,
    requireAdmin,
    async (req, res) => {

      try {

        const db =
          await readDB();


        if (
          !Array.isArray(
            db[name]
          )
        ) {

          db[name] = [];

        }


        let body =
          {
            ...(req.body || {})
          };


        /*
         * Gallery image normalization
         */

        if (
          name === 'gallery'
        ) {

          const image =
            body.image ||
            body.imageUrl ||
            body.url ||
            body.photo ||
            '';

          body.image =
            image;

        }


        const item = {

          ...body,

          id: nextId(db[name])

        };


        db[name].push(
          item
        );


        await writeDB(db);


        res.status(201).json(
          item
        );


      } catch (error) {

        console.error(
          `POST /api/${name}`,
          error
        );

        res.status(500).json({
          error:
            'Database error'
        });

      }

    }
  );


  /* -------------------------------------------------------
     ADMIN UPDATE
     ------------------------------------------------------- */

  app.put(
    `/api/${name}/:id`,
    requireAdmin,
    async (req, res) => {

      try {

        const db =
          await readDB();

        const id =
          Number(
            req.params.id
          );


        if (
          !Array.isArray(
            db[name]
          )
        ) {

          db[name] = [];

        }


        const idx =
          db[name].findIndex(
            item =>
              Number(
                item.id
              ) === id
          );


        if (idx === -1) {

          return res.status(404)
            .json({
              error:
                'Not found'
            });

        }


        let body =
          {
            ...(req.body || {})
          };


        /*
         * Gallery normalization
         */

        if (
          name === 'gallery'
        ) {

          const image =
            body.image ||
            body.imageUrl ||
            body.url ||
            body.photo ||
            db[name][idx].image ||
            '';

          body.image =
            image;

        }


        db[name][idx] = {

          ...db[name][idx],

          ...body,

          id

        };


        await writeDB(db);


        res.json(
          db[name][idx]
        );


      } catch (error) {

        console.error(
          `PUT /api/${name}`,
          error
        );

        res.status(500).json({
          error:
            'Database error'
        });

      }

    }
  );


  /* -------------------------------------------------------
     ADMIN DELETE
     ------------------------------------------------------- */

  app.delete(
    `/api/${name}/:id`,
    requireAdmin,
    async (req, res) => {

      try {

        const db =
          await readDB();

        const id =
          Number(
            req.params.id
          );


        if (
          !Array.isArray(
            db[name]
          )
        ) {

          db[name] = [];

        }


        const existing =
          db[name].find(
            item =>
              Number(
                item.id
              ) === id
          );


        /*
         * If Gallery item has a Supabase
         * image path, delete image too.
         */

        if (
          name === 'gallery' &&
          existing
        ) {

          try {

            const imagePath =
              existing.path ||
              extractSupabaseGalleryPath(
                existing.image ||
                existing.imageUrl ||
                existing.url ||
                existing.photo ||
                ''
              );


            if (imagePath) {

              await supabase
                .storage
                .from('gallery')
                .remove([
                  imagePath
                ]);

            }

          } catch (
            storageError
          ) {

            console.error(
              'Gallery storage delete error:',
              storageError
            );

          }

        }


        db[name] =
          db[name].filter(
            item =>
              Number(
                item.id
              ) !== id
          );


        await writeDB(db);


        res.json({
          ok: true
        });


      } catch (error) {

        console.error(
          `DELETE /api/${name}`,
          error
        );

        res.status(500).json({
          error:
            'Database error'
        });

      }

    }
  );

}


/* =========================================================
   SUPABASE GALLERY PATH HELPER
   ========================================================= */

function extractSupabaseGalleryPath(
  url
) {

  if (
    !url ||
    typeof url !== 'string'
  ) {

    return null;

  }


  try {

    const marker =
      '/storage/v1/object/public/gallery/';


    const index =
      url.indexOf(marker);


    if (
      index === -1
    ) {

      return null;

    }


    return decodeURIComponent(
      url.slice(
        index +
        marker.length
      )
    );

  } catch (error) {

    return null;

  }

}


/* =========================================================
   ADMIN COLLECTIONS
   ========================================================= */

[
  'programs',
  'events',
  'gallery',
  'documents',
  'donors',
  'impactLocations', 'missions', 'impactStories', 'communityEvents', 'knowledgeLibrary'

].forEach(
  crudRoutes
);

// Certificate records are private to admins. Public visitors can only verify one ID.
app.get('/api/certificates', requireAdmin, async (req, res) => {
  try { const records = await readCollection('certificates'); res.set('Cache-Control', 'no-store'); res.json(records); }
  catch (e) { console.error('GET /api/certificates', e); res.status(500).json({error:'Database error'}); }
});
app.post('/api/certificates', requireAdmin, async (req, res) => {
  try {
    // Wait for both certificate dependencies' table initialization before querying.
    await internshipTableReady;
    await projectSubmissionTableReady;
    const db = await readDB(); db.certificates = Array.isArray(db.certificates) ? db.certificates : [];
    const body = req.body || {}; const applicationId = Number(body.applicationId);
    if (!Number.isSafeInteger(applicationId) || applicationId < 1) return res.status(400).json({error:'Valid applicationId required.'});
    // Certificate issuance is now an admin-authorized action without attendance/project eligibility gates.
    // Keep the internship lookup for validating the application exists.
    const appRow = await pool.query('SELECT id FROM internships WHERE id=$1 LIMIT 1',[applicationId]);
    if (!appRow.rows.length) return res.status(404).json({error:'Internship application not found.'});
    const item = {...body, id: nextId(db.certificates)}; db.certificates.push(item); await writeDB(db); res.status(201).json(item);
  } catch(e) {
    console.error('POST /api/certificates DATABASE/PROCESS ERROR:', e?.code || '', e?.message || e, e?.detail || '', e?.hint || '');
    res.status(500).json({error:'Certificate database operation failed. Check backend logs for POST /api/certificates.'});
  }
});
app.put('/api/certificates/:id', requireAdmin, async (req, res) => {
  try { const db=await readDB(); db.certificates=Array.isArray(db.certificates)?db.certificates:[]; const id=Number(req.params.id); const i=db.certificates.findIndex(x=>Number(x.id)===id); if(i<0)return res.status(404).json({error:'Not found'}); const body=req.body||{}; db.certificates[i]={...db.certificates[i],...body,id}; await writeDB(db); res.json(db.certificates[i]);
  } catch(e) { console.error('PUT /api/certificates',e); res.status(500).json({error:'Database error'}); }
});
app.delete('/api/certificates/:id', requireAdmin, async (req, res) => {
  try { const db=await readDB(); db.certificates=Array.isArray(db.certificates)?db.certificates:[]; const id=Number(req.params.id); const before=db.certificates.length; db.certificates=db.certificates.filter(x=>Number(x.id)!==id); if(before===db.certificates.length)return res.status(404).json({error:'Not found'}); await writeDB(db); res.json({ok:true}); }
  catch(e) { console.error('DELETE /api/certificates',e); res.status(500).json({error:'Database error'}); }
});

// Public, read-only certificate verification page for QR scans.
app.get('/certificate-verification/:certificateId', (req, res) => {
  const certificateId = String(req.params.certificateId || '').trim().slice(0, 100);
  res.set('Cache-Control', 'no-store');
  res.type('html').send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Certificate Verification | Nisha Seva Foundation</title><style>
  *{box-sizing:border-box}body{margin:0;padding:22px;background:#f2f5f8;color:#1c2b3a;font-family:Arial,sans-serif}.card{max-width:900px;margin:24px auto;background:#fff;border:1px solid #dce5ec;border-radius:18px;padding:26px;box-shadow:0 12px 35px #102a4312}.brand{text-align:center;color:#155b47;border-bottom:2px solid #e5bd63;padding-bottom:16px}.brand h1{font-size:22px;margin:0}.brand p{color:#64748b;margin:7px 0 0}.valid{display:inline-block;background:#e3f6eb;color:#11633f;padding:7px 12px;border-radius:20px;font-weight:700;margin:18px 0}.invalid{background:#fde8e8;color:#a3222b}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.field{padding:12px;background:#f7f9fb;border:1px solid #e7edf2;border-radius:10px}.field small{display:block;color:#718096;margin-bottom:5px}.field strong{overflow-wrap:anywhere}.section{margin-top:22px}.section h2{font-size:17px;color:#173e62;border-bottom:1px solid #e6edf2;padding-bottom:8px}table{width:100%;border-collapse:collapse;font-size:13px}th,td{padding:9px;border-bottom:1px solid #e8edf1;text-align:left}th{background:#f4f7fa;color:#526477}.present{color:#08764f;font-weight:700}.absent{color:#b42332;font-weight:700}.foot{text-align:center;color:#748295;font-size:12px;margin-top:22px}@media(max-width:600px){body{padding:8px}.card{padding:16px;margin:8px auto}.grid{grid-template-columns:1fr}table{font-size:12px}}
  </style></head><body><main class="card"><header class="brand"><h1>NISHA SEVA FOUNDATION</h1><p>Official Internship Certificate Verification</p></header><div id="result">Verifying certificate…</div><p class="foot">This is an online verification record. If any detail appears incorrect, contact the issuing institute.</p></main><script>
  const id=${JSON.stringify(certificateId)};
  const root=document.getElementById('result');
  const addField=(grid,label,value)=>{const d=document.createElement('div');d.className='field';const s=document.createElement('small');s.textContent=label;const b=document.createElement('strong');b.textContent=value||'—';d.append(s,b);grid.append(d);};
  (async()=>{try{const r=await fetch('/api/certificate-verify/'+encodeURIComponent(id),{cache:'no-store'});const j=await r.json();if(!j.valid){root.textContent=j.message||'Certificate not valid.';return;}const c=j.certificate||{};const badge=document.createElement('div');badge.className='valid';badge.textContent='✓ VALID CERTIFICATE';root.append(badge);const grid=document.createElement('div');grid.className='grid';root.append(grid);
  if(c.photo){const photo=document.createElement('img');photo.src=c.photo;photo.alt='Student Photo';photo.loading='lazy';photo.referrerPolicy='no-referrer';photo.style.cssText='display:block;width:112px;height:140px;object-fit:cover;border:2px solid #d5ad52;border-radius:12px;margin:14px auto';photo.onerror=()=>photo.remove();root.insertBefore(photo,grid);}
  [['Certificate No.',c.certificateId],['Student Name',c.name],['Parent Name',c.fatherName],['College / Institute',c.college],['University',c.university],['Course',c.course],['Semester',c.semester],['Roll / Enrollment No.',c.rollNumber],['Academic Year',c.academicYear],['Internship Organization',c.internshipOrganization],['Internship Period',(c.internshipStartDate||'—')+' to '+(c.internshipEndDate||'—')],['Issue Date',c.issueDate],['Verified Hours',String(c.hoursCompleted||0)],['Attendance',String(c.attendance?.presentDays||0)+' / '+String(c.attendance?.totalDays||0)+' days ('+String(c.attendance?.percentage||0)+'%)'],['Approved Project',c.projectApproved?'Yes':'No']].forEach(x=>addField(grid,x[0],String(x[1]||'')));
  const sec=document.createElement('section');sec.className='section';const h=document.createElement('h2');h.textContent='Day-wise Attendance Record';sec.append(h);const table=document.createElement('table');const thead=document.createElement('thead');thead.innerHTML='<tr><th>Day</th><th>Date</th><th>Status</th></tr>';table.append(thead);const tb=document.createElement('tbody');(Array.isArray(c.attendance?.days)?c.attendance.days:[]).forEach(d=>{const tr=document.createElement('tr');[String(d.day||''),String(d.date||'—'),String(d.status||'Absent')].forEach((v,i)=>{const td=document.createElement('td');td.textContent=v;if(i===2)td.className=String(d.status||'').toLowerCase()==='present'?'present':'absent';tr.append(td);});tb.append(tr);});table.append(tb);sec.append(table);root.append(sec);
  }catch(e){root.textContent='Verification service is temporarily unavailable. Please try again later.';}})();
  </script></body></html>`);
});

app.get('/api/certificate-verify/:certificateId', async (req, res) => {
  try {
    const wanted=String(req.params.certificateId||'').trim().toLowerCase();
    if(!wanted || wanted.length>100) return res.status(400).json({valid:false,error:'Invalid certificate ID'});
    const db=await readDB(); const list=Array.isArray(db.certificates)?db.certificates:[];
    const item=list.find(x=>String(x.certificateId||x.certificate_id||'').trim().toLowerCase()===wanted);
    if(!item || String(item.status||'active').toLowerCase()==='revoked') return res.json({valid:false,message:'Certificate not found or revoked'});
    const attendance = item.attendance && typeof item.attendance === 'object' ? item.attendance : {};
    const projects = Array.isArray(item.projects) ? item.projects : [];
    let certificatePhoto = nsfGetStudentPhoto(item);
    if (!certificatePhoto && Number.isSafeInteger(Number(item.applicationId)) && Number(item.applicationId) > 0) {
      await internshipTableReady;
      const sourceApp = await pool.query('SELECT data FROM internships WHERE id=$1 LIMIT 1', [Number(item.applicationId)]);
      certificatePhoto = nsfGetStudentPhoto(sourceApp.rows[0]?.data || {});
    }
    res.set('Cache-Control','no-store');
    res.json({valid:true,certificate:{
      photo:certificatePhoto,
      certificateId:item.certificateId||item.certificate_id,
      name:item.name||item.studentName||'',
      fatherName:item.fatherName||item.parentName||'',
      college:item.college||item.collegeName||'',
      university:item.university||'',
      course:item.course||item.program||'',
      semester:item.semester||'',
      rollNumber:item.rollNumber||'',
      academicYear:item.academicYear||'',
      internshipOrganization:item.internshipOrganization||'Nisha Seva Foundation',
      internshipStartDate:item.internshipStartDate||'',
      internshipEndDate:item.internshipEndDate||'',
      internshipDuration:item.internshipDuration||'',
      workDescription:item.workDescription||'',
      internshipId:item.internshipId||'',
      referenceNo:item.referenceNo||item.internshipId||'',
      issueDate:item.issueDate||item.issuedAt||'',
      attendance:{
        presentDays:Number(attendance.presentDays||0),
        totalDays:Number(attendance.totalDays||0),
        absentDays:Number(attendance.absentDays||0),
        percentage:Number(attendance.percentage||0),
        days:Array.isArray(attendance.days)?attendance.days.map((d,i)=>({
          day:Number(d.day||i+1),
          date:String(d.date||''),
          status:String(d.status||'absent').toLowerCase()==='present'?'Present':'Absent'
        })):[]
      },
      hoursCompleted:120,verifiedHours:120,
      projectWork:projects.some(p=>String(p.status||'').toLowerCase()==='approved')?'Yes':'No',
      projectApproved:projects.some(p=>String(p.status||'').toLowerCase()==='approved'),
      projectTitles:projects.map(p=>String(p.title||p.projectTitle||'')).filter(Boolean).slice(0,10),
      issuer:'Nisha Seva Foundation',
      status:'Valid'
    }});
  } catch(e) { console.error('GET /api/certificate-verify',e); res.status(500).json({valid:false,error:'Verification unavailable'}); }
});


/* =========================================================
   SUBMISSION TABLES
   ========================================================= */

const submissionTables = {

  volunteers:
    'volunteers',

  members:
    'members',

  contactMessages:
    'contact_messages',

  newsletter:
    'newsletter',

  internships:
    'internships'

};


// Admin list optimization: strip inline data URLs from summary-only responses.
function nsfStripInlinePayload(value) {
  if (Array.isArray(value)) return value.map(nsfStripInlinePayload);
  if (!value || typeof value !== 'object') {
    if (typeof value === 'string' && /^data:[^;,]+;base64,/i.test(value)) return undefined;
    return value;
  }
  const out = {};
  for (const [key, child] of Object.entries(value)) {
    if (typeof child === 'string' && /^data:[^;,]+;base64,/i.test(child)) {
      // Keep metadata around uploaded files while omitting the large payload.
      if (key === 'data') continue;
      out[key] = '[file payload omitted from list view]';
      continue;
    }
    const clean = nsfStripInlinePayload(child);
    if (clean !== undefined) out[key] = clean;
  }
  return out;
}

const nsfVolPhotoCache = new Map();
const nsfAdminListCache = new Map();
const nsfAdminListInflight = new Map();
let nsfAdminListGeneration = 0;
const NSF_ADMIN_LIST_CACHE_TTL_MS = 60000;

function nsfGetCachedList(key) {
  const entry = nsfAdminListCache.get(key);
  if (!entry || Date.now() - entry.at > NSF_ADMIN_LIST_CACHE_TTL_MS) {
    nsfAdminListCache.delete(key);
    return null;
  }
  return entry.value;
}
function nsfSetCachedList(key, value) {
  nsfAdminListCache.set(key, { at: Date.now(), value });
  if (nsfAdminListCache.size > 30) nsfAdminListCache.delete(nsfAdminListCache.keys().next().value);
}
async function nsfLoadCachedList(key, loader) {
  const cached = nsfGetCachedList(key);
  if (cached !== null) return { value: cached, cache: 'HIT' };
  const pending = nsfAdminListInflight.get(key);
  if (pending) return { value: await pending, cache: 'WAIT' };
  const generation = nsfAdminListGeneration;
  const request = Promise.resolve().then(loader);
  nsfAdminListInflight.set(key, request);
  try {
    const value = await request;
    if (generation === nsfAdminListGeneration) nsfSetCachedList(key, value);
    return { value, cache: 'MISS' };
  } finally {
    if (nsfAdminListInflight.get(key) === request) nsfAdminListInflight.delete(key);
  }
}
function nsfClearAdminListCache() {
  nsfAdminListGeneration++;
  nsfAdminListCache.clear();
  nsfAdminListInflight.clear();
}

/* =========================================================
   SUBMISSION ROUTES
   ========================================================= */

function submissionRoutes(
  name
) {

  const table =
    submissionTables[name];


  if (!table) {

    console.error(
      `Unknown submission collection: ${name}`
    );

    return;

  }


  /* -------------------------------------------------------
     PUBLIC FORM SUBMISSION
     ------------------------------------------------------- */

  app.post(
    `/api/${name}`,
    publicFormLimiter,
    async (req, res) => {

      try {

        if (name === 'internships') {
          await internshipTableReady;
        }

        const submissionData =
          {
            ...(req.body || {})
          };


        /*
         * Volunteer applications
         * always start as pending.
         */

        if (
          name === 'volunteers'
        ) {

          submissionData.status =
            'pending';

          submissionData.volunteerId =
            null;

          submissionData.verificationCode =
            null;

          submissionData.verificationUrl =
            null;

          submissionData.approvedAt =
            null;

          submissionData.issuedAt =
            null;

          submissionData.revokedAt =
            null;

          submissionData.rejectedAt =
            null;

        }

        /*
         * Student Internship applications
         * always start as pending.
         * System-controlled approval fields are
         * overwritten here so a public form cannot
         * self-approve or issue an Internship ID.
         */
        if (
          name === 'internships'
        ) {

          submissionData.status =
            'pending';

          // Permanent public token is created for EVERY application at submission.
          // It is random, non-sequential and contains no personal information.
          submissionData.publicProfileId = crypto.randomBytes(18).toString('hex');
          submissionData.internshipId = null;

          submissionData.approvedAt =
            null;

          submissionData.issuedAt =
            null;

          submissionData.revokedAt =
            null;

          submissionData.rejectedAt =
            null;

        }


        let result;

        if (name === 'internships') {
          // One internship application per normalized email OR mobile number.
          // Transaction-level advisory lock prevents concurrent duplicate submissions.
          const email = String(submissionData.email || submissionData.gmail || '').trim().toLowerCase();
          const rawPhone = String(submissionData.mobile || submissionData.phone || submissionData.mobileNumber || '').trim();
          let phone = rawPhone.replace(/\D/g, '');
          if (phone.length === 12 && phone.startsWith('91')) phone = phone.slice(2);
          if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return res.status(400).json({ error: 'कृपया सही Email दर्ज करें।' });
          }
          if (!/^\d{10}$/.test(phone)) {
            return res.status(400).json({ error: 'कृपया 10 अंकों का सही मोबाइल नंबर दर्ज करें।' });
          }
          submissionData.email = email;
          submissionData.mobile = phone;
          const client = await pool.connect();
          try {
            await client.query('BEGIN');
            await client.query('SELECT pg_advisory_xact_lock($1)', [847261904]);
            // The predicates below intentionally match the existing expression
            // indexes: idx_internships_email_normalized and idx_internships_mobile.
            // Compare both 10-digit and legacy +91-prefixed phone forms.
            const duplicate = await client.query(
              `SELECT id,
                      lower(trim(coalesce(data->>'email', data->>'gmail', ''))) AS email,
                      regexp_replace(
                        coalesce(data->>'mobile', data->>'phone', data->>'mobileNumber', ''),
                        '[^0-9]', '', 'g'
                      ) AS phone_digits
                 FROM internships
                WHERE lower(trim(coalesce(data->>'email', data->>'gmail', ''))) = $1
                   OR regexp_replace(
                        coalesce(data->>'mobile', data->>'phone', data->>'mobileNumber', ''),
                        '[^0-9]', '', 'g'
                      ) IN ($2, '91' || $2)
                LIMIT 1`,
              [email, phone]
            );
            if (duplicate.rows.length) {
              const old = duplicate.rows[0];
              await client.query('ROLLBACK');
              if (String(old.email || '').toLowerCase() === email) {
                return res.status(409).json({ error: 'इस Email से Internship Form पहले ही जमा हो चुका है। एक Email से केवल एक आवेदन स्वीकार होगा।', code: 'DUPLICATE_EMAIL' });
              }
              if (String(old.phone_digits || '').replace(/^91(?=\d{10}$)/, '') === phone) {
                return res.status(409).json({ error: 'इस मोबाइल नंबर से Internship Form पहले ही जमा हो चुका है। एक मोबाइल नंबर से केवल एक आवेदन स्वीकार होगा।', code: 'DUPLICATE_PHONE' });
              }
              return res.status(409).json({ error: 'इस Email या मोबाइल नंबर से आवेदन पहले ही जमा हो चुका है।', code: 'DUPLICATE_INTERNSHIP' });
            }
            result = await client.query(
              `INSERT INTO internships (data) VALUES ($1::jsonb) RETURNING id, data, created_at`,
              [JSON.stringify(submissionData)]
            );
            await client.query('COMMIT');
          } catch (internshipError) {
            try { await client.query('ROLLBACK'); } catch (_) {}
            throw internshipError;
          } finally {
            client.release();
          }
        } else if (name === 'volunteers') {
          // Normalize identifiers consistently so +91, spaces and hyphens
          // cannot be used to submit the same volunteer application again.
          const email = String(submissionData.email || submissionData.gmail || '')
            .trim().toLowerCase();
          const rawPhone = String(
            submissionData.phone || submissionData.mobile || submissionData.mobileNumber || ''
          ).trim();
          let phone = rawPhone.replace(/\D/g, '');
          if (phone.length === 12 && phone.startsWith('91')) phone = phone.slice(2);

          if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return res.status(400).json({ error: 'कृपया सही Email/Gmail दर्ज करें।' });
          }
          if (!/^\d{10}$/.test(phone)) {
            return res.status(400).json({ error: 'कृपया 10 अंकों का सही मोबाइल नंबर दर्ज करें।' });
          }

          submissionData.email = email;
          submissionData.phone = phone;
          if (submissionData.photoUrl) {
            const photoMatch = /^data:image\/(?:jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/i.exec(String(submissionData.photoUrl));
            if (!photoMatch) return res.status(400).json({ error: 'Volunteer photo का format सही नहीं है। JPG/JPEG/PNG/WEBP इस्तेमाल करें।' });
            const photoBytes = Math.floor(photoMatch[1].length * 3 / 4) - (photoMatch[1].endsWith('==') ? 2 : photoMatch[1].endsWith('=') ? 1 : 0);
            if (photoBytes > 100 * 1024) return res.status(413).json({ error: 'Volunteer photo अधिकतम 100 KB की होनी चाहिए।' });
          }

          // A transaction-level advisory lock serializes volunteer submissions;
          // this closes the race where two identical requests arrive together.
          const client = await pool.connect();
          try {
            // one round-trip instead of two (BEGIN + advisory lock)
            await client.query('BEGIN; SELECT pg_advisory_xact_lock(847261903)');

            // Keep the SQL expressions identical to the matching expression indexes.
            // Legacy +91-prefixed values are checked alongside normalized 10-digit values.
            // The photos live inside volunteers.data, so scanning that table has to read every
            // photo (slow). The side table keeps the same fields WITHOUT the photos, so the
            // duplicate check reads a few KB instead of hundreds of MB.
            const volSrc = (global.nsfSidecar && global.nsfSidecar.volunteer) ? 'nsf_volunteer_list_cache' : 'volunteers';
            const duplicate = await client.query(
              `SELECT id,
                      lower(trim(coalesce(data->>'email', data->>'gmail', ''))) AS email,
                      regexp_replace(
                        coalesce(data->>'phone', data->>'mobile', data->>'mobileNumber', ''),
                        '[^0-9]', '', 'g'
                      ) AS phone_digits
                 FROM ${volSrc}
                WHERE lower(trim(coalesce(data->>'email', data->>'gmail', ''))) = $1
                   OR regexp_replace(
                        coalesce(data->>'phone', data->>'mobile', data->>'mobileNumber', ''),
                        '[^0-9]', '', 'g'
                      ) IN ($2, '91' || $2)
                LIMIT 1`,
              [email, phone]
            );

            if (duplicate.rows.length) {
              const oldEmail = String(duplicate.rows[0].email || '').trim().toLowerCase();
              const oldPhone = String(duplicate.rows[0].phone_digits || '').replace(/^91(?=\d{10}$)/, '');
              await client.query('ROLLBACK');
              if (oldEmail === email) {
                return res.status(409).json({ error: 'इस Email/Gmail से Volunteer Form पहले ही जमा हो चुका है। एक Email से केवल एक आवेदन स्वीकार होगा।', code: 'DUPLICATE_EMAIL' });
              }
              if (oldPhone === phone) {
                return res.status(409).json({ error: 'इस मोबाइल नंबर से Volunteer Form पहले ही जमा हो चुका है। एक मोबाइल नंबर से केवल एक आवेदन स्वीकार होगा।', code: 'DUPLICATE_PHONE' });
              }
              return res.status(409).json({ error: 'इस Email या मोबाइल नंबर से आवेदन पहले ही जमा हो चुका है।', code: 'DUPLICATE_VOLUNTEER' });
            }

            result = await client.query(
              `INSERT INTO volunteers (data) VALUES ($1::jsonb)
               RETURNING id, created_at`,
              [JSON.stringify(submissionData)]
            );
            await client.query('COMMIT');
          } catch (volunteerError) {
            try { await client.query('ROLLBACK'); } catch (_) {}
            throw volunteerError;
          } finally {
            client.release();
          }
        } else {
          result = await pool.query(
            `INSERT INTO ${table} (data)
             VALUES ($1::jsonb)
             RETURNING id, data, created_at`,
            [JSON.stringify(submissionData)]
          );
        }


        nsfClearAdminListCache();
        const row = result.rows[0];
        let referenceNo = null;
        if (name === 'internships') {
          referenceNo = `NSF-INT-${row.id}`;
          const publicProfileUrl = `${(process.env.PUBLIC_STUDENT_VERIFY_BASE || 'https://nishasevafoundation.org/student-verification.html').replace(/\/$/, '')}?id=${encodeURIComponent((row.data || {}).publicProfileId)}`;
          const updatedData = { ...(row.data || {}), referenceNo, applicationReference: referenceNo, studentId: `NSF-STU-${String(row.id).padStart(6,'0')}`, publicProfileUrl };
          await pool.query('UPDATE internships SET data=$1::jsonb WHERE id=$2', [JSON.stringify(updatedData), row.id]);
        }

        const savedRow = name === 'internships' ? (await pool.query('SELECT data FROM internships WHERE id=$1', [row.id])).rows[0]?.data || {} : {};
        res.status(201).json({
          ok: true,
          id: row.id,
          referenceNo,
          publicProfileId: savedRow.publicProfileId || null,
          publicProfileUrl: savedRow.publicProfileUrl || null,
          studentId: savedRow.studentId || null
        });


      } catch (error) {

        console.error(
          `POST /api/${name}`,
          error
        );

        res.status(500).json({

          error:
            'Database error'

        });

      }

    }
  );


  /* -------------------------------------------------------
     ADMIN READ
     ------------------------------------------------------- */

  app.get(
    `/api/${name}`,
    requireAdmin,
    async (req, res) => {

      try {

        if (name === 'internships') {
          await internshipTableReady;
        }

        const summaryOnly = req.query.summary === '1';
        // Keep the existing array response for Admin Panel compatibility, while
        // bounding the two high-volume internship list modes. offset is optional
        // and can be used by a future UI pager without changing this response shape.
        const boundedInternshipList = name === 'internships';
        const requestedLimit = Number.parseInt(req.query.limit || '1000', 10);
        const listLimit = boundedInternshipList
          ? Math.min(2000, Math.max(1, Number.isFinite(requestedLimit) ? requestedLimit : 1000))
          : null;
        const requestedOffset = Number.parseInt(req.query.offset || '0', 10);
        const listOffset = boundedInternshipList
          ? Math.min(1000000, Math.max(0, Number.isFinite(requestedOffset) ? requestedOffset : 0))
          : 0;
        const cacheKey = `admin-list:${name}:${summaryOnly ? 'summary' : 'full'}:${listLimit || 'all'}:${listOffset}`;

        const loadRows = async () => {
          // V8 summary reads use compact sidecar tables maintained by PostgreSQL
          // triggers. This avoids repeatedly detoasting large JSONB records that
          // contain base64 photos/signatures. Full mode remains available and bounded.
          const queryStarted = process.hrtime.bigint();
          let result;
          if (summaryOnly && name === 'internships' && nsfStability.state.internship) {
            try {
              result = await pool.query(
                `SELECT id, created_at, data
                 FROM nsf_internship_list_cache
                 ORDER BY created_at DESC, id DESC
                 LIMIT $1 OFFSET $2`,
                [listLimit, listOffset]
              );
            } catch (sidecarError) {
              if (sidecarError && sidecarError.code === '42P01') nsfStability.state.internship = false; else throw sidecarError;
            }
          }
          const sideTbl = summaryOnly && !boundedInternshipList && ({ volunteers: ['volunteer', 'nsf_volunteer_list_cache'], members: ['member', 'nsf_member_list_cache'] })[name];
          if (!result && sideTbl && nsfStability.state[sideTbl[0]]) {
            try {
              result = await pool.query(`SELECT id, created_at, data FROM ${sideTbl[1]} ORDER BY created_at DESC, id DESC`);
            } catch (sidecarError) {
              if (sidecarError && sidecarError.code === '42P01') nsfStability.state[sideTbl[0]] = false; else throw sidecarError;
            }
          }
          if (!result) {
            const pagingSql = boundedInternshipList ? ' LIMIT $1 OFFSET $2' : '';
            const sql = summaryOnly
              ? `SELECT id, created_at,
                   COALESCE((SELECT jsonb_object_agg(k, v)
                     FROM jsonb_each(data) AS e(k, v)
                     WHERE NOT (jsonb_typeof(v) = 'string'
                       AND (v #>> '{}') LIKE 'data:%;base64,%')), '{}'::jsonb) AS data
                 FROM ${table} ORDER BY created_at DESC${pagingSql}`
              : `SELECT id, data, created_at FROM ${table} ORDER BY created_at DESC${pagingSql}`;
            result = await pool.query(sql, boundedInternshipList ? [listLimit, listOffset] : []);
          }
          const queryMs = Number(process.hrtime.bigint() - queryStarted) / 1e6;
          const rows = result.rows.map(row => ({
            id: row.id,
            submittedAt: row.created_at,
            ...(summaryOnly ? nsfStripInlinePayload(row.data || {}) : (row.data || {}))
          }));
          return { rows, queryMs };
        };

        if (summaryOnly) {
          const loaded = await nsfLoadCachedList(cacheKey, loadRows);
          res.set('X-NSF-Cache', loaded.cache);
          res.set('X-NSF-DB-Query-Ms', loaded.cache === 'MISS' ? 'measured' : 'cached');
          if (boundedInternshipList) { res.set('X-NSF-Page-Limit', String(listLimit)); res.set('X-NSF-Page-Offset', String(listOffset)); }
          res.set('Cache-Control', 'private, no-store');
          return res.json(loaded.value.rows);
        }

        const loaded = await loadRows();
        res.set('X-NSF-DB-Query-Ms', loaded.queryMs.toFixed(1));
        if (boundedInternshipList) { res.set('X-NSF-Page-Limit', String(listLimit)); res.set('X-NSF-Page-Offset', String(listOffset)); }
        res.set('Cache-Control', 'private, no-store');
        return res.json(loaded.rows);


      } catch (error) {

        console.error(
          `GET /api/${name}`,
          error
        );

        res.status(500).json({

          error:
            'Database error'

        });

      }

    }
  );


  /* -------------------------------------------------------
     ADMIN DELETE
     ------------------------------------------------------- */

  app.delete(
    `/api/${name}/:id`,
    requireAdmin,
    async (req, res) => {

      try {

        if (name === 'internships') {
          await internshipTableReady;
        }

        const id =
          Number(
            req.params.id
          );


        if (
          !Number.isInteger(id)
        ) {

          return res.status(400)
            .json({

              error:
                'Invalid ID'

            });

        }


        await pool.query(

          `DELETE FROM ${table}
           WHERE id = $1`,

          [id]

        );
        nsfClearAdminListCache();

        res.json({
          ok: true
        });


      } catch (error) {

        console.error(
          `DELETE /api/${name}`,
          error
        );

        res.status(500).json({

          error:
            'Database error'

        });

      }

    }
  );

}


/* =========================================================
   REGISTER SUBMISSION ROUTES
   ========================================================= */

[
  'volunteers',
  'members',
  'contactMessages',
  'newsletter',
  'internships'
].forEach(
  submissionRoutes
);


// Return only the selected student's photo field. This keeps summary list responses
// lightweight while allowing Admin cards, ID cards and certificates to load the image.
function nsfGetStudentPhoto(data) {
  const d = data && typeof data === 'object' ? data : {};
  let value = d.studentPhoto || d.studentPhotoUrl || d.photoUrl || d.photoDataUrl ||
    d.passportPhoto || d.profilePhoto || d.profileImage || d.uploadedPhoto ||
    d.photo || d.imageUrl || d.image || d.picture || d.studentImage ||
    d.student_photo || d.student_photo_url || d.profile_picture || null;
  if (value && typeof value === 'object') {
    value = value.dataUrl || value.dataURL || value.url || value.src ||
      value.preview || value.publicUrl || value.public_url || value.downloadUrl ||
      value.fileUrl || value.file_url || value.path || null;
  }
  if (typeof value !== 'string') return null;
  value = value.trim();
  if (/^data:image\/(?:png|jpeg|jpg|webp);base64,/i.test(value) || /^https:\/\//i.test(value)) return value;
  return null;
}

app.get('/api/internships/:id/photo', requireAdmin, async (req, res) => {
  try {
    await internshipTableReady;
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: 'Invalid application ID.' });
    const result = await pool.query('SELECT data FROM internships WHERE id=$1 LIMIT 1', [id]);
    if (!result.rows.length) return res.status(404).json({ error: 'Application not found.' });
    const photo = nsfGetStudentPhoto(result.rows[0].data || {});
    res.set('Cache-Control', 'private, no-store');
    return res.json({ ok: true, photo });
  } catch (error) {
    console.error('GET /api/internships/:id/photo:', error);
    return res.status(500).json({ error: 'Student photo could not be loaded.' });
  }
});

// Full single record (with documents/photo/signatures) for the PDF download. The list view is summary-only.
app.get('/api/internships/:id/full', requireAdmin, async (req, res) => {
  try {
    await internshipTableReady;
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: 'Invalid application ID.' });
    const result = await pool.query('SELECT id, data, created_at FROM internships WHERE id=$1 LIMIT 1', [id]);
    if (!result.rows.length) return res.status(404).json({ error: 'Application not found.' });
    res.set('Cache-Control', 'private, no-store');
    return res.json({ id: result.rows[0].id, ...(result.rows[0].data || {}), submittedAt: result.rows[0].created_at });
  } catch (error) {
    console.error('GET /api/internships/:id/full:', error);
    return res.status(500).json({ error: 'Full application could not be loaded.' });
  }
});

// Public QR verification for every submitted internship application.
// Only deliberately selected basic fields are returned; no contact details or documents.
app.get('/api/student/verify/:publicId', publicFormLimiter, async (req, res) => {
  try {
    await internshipTableReady;
    const token = String(req.params.publicId || '');
    if (!/^[a-f0-9]{36}$/i.test(token)) return res.status(404).json({ error: 'Student profile not found.' });
    const result = await pool.query(
      `SELECT id, data, created_at FROM internships WHERE data->>'publicProfileId'=$1 LIMIT 1`, [token]
    );
    if (!result.rows.length) return res.status(404).json({ error: 'Student profile not found.' });
    const row=result.rows[0], d=row.data||{};
    // Accept the photo field aliases already used by the Admin Panel and forms.
    // Only image data URLs or HTTPS URLs are exposed on this public verification profile.
    let photoValue = nsfGetStudentPhoto(d);
    if (photoValue && typeof photoValue === 'object') {
      photoValue = photoValue.dataUrl || photoValue.url || photoValue.src ||
        photoValue.preview || photoValue.publicUrl || photoValue.downloadUrl || null;
    }
    const safePhoto = typeof photoValue === 'string' &&
      (/^data:image\/(?:png|jpeg|jpg|webp);base64,/i.test(photoValue) || /^https:\/\//i.test(photoValue))
      ? photoValue : null;
    const safe = {
      studentId: d.studentId || `NSF-STU-${String(row.id).padStart(6,'0')}`,
      applicationId: row.id,
      studentName: d.studentName || d.name || 'Student',
      photo: safePhoto,
      college: d.collegeName || d.educationCollege || null,
      university: d.university || null,
      course: d.className || d.program || 'Student Internship',
      yearSemester: d.yearSemester || null,
      programme: d.program || 'Student Internship',
      duration: d.duration || null,
      interests: Array.isArray(d.interests) ? d.interests : (d.interests ? [String(d.interests)] : []),
      internshipId: d.internshipId || null,
      applicationStatus: d.status || 'pending',
      submittedOn: d.applicationDate || row.created_at,
      verificationStatus: ['revoked','rejected'].includes(String(d.status||'').toLowerCase()) ? 'Not Valid' : 'Record Found',
      hoursCompleted: 120,
      verifiedHours: 120
    };
    res.set('Cache-Control','no-store');
    return res.json({ success:true, profile:safe });
  } catch (error) {
    console.error('STUDENT VERIFY ERROR:', error);
    return res.status(500).json({ error:'Student verification is temporarily unavailable.' });
  }
});

// Admin-only migration helper: issue a permanent public QR token to older applications.
app.post('/api/internships/:id/ensure-public-id', requireAdmin, async (req,res) => {
  try {
    await internshipTableReady;
    const id=Number(req.params.id);
    if(!Number.isSafeInteger(id)||id<1) return res.status(400).json({error:'Invalid application ID.'});
    const found=await pool.query('SELECT data FROM internships WHERE id=$1 LIMIT 1',[id]);
    if(!found.rows.length) return res.status(404).json({error:'Application not found.'});
    const d=found.rows[0].data||{};
    if(!d.publicProfileId) d.publicProfileId=crypto.randomBytes(18).toString('hex');
    if(!d.studentId) d.studentId=`NSF-STU-${String(id).padStart(6,'0')}`;
    d.publicProfileUrl=`${(process.env.PUBLIC_STUDENT_VERIFY_BASE || 'https://nishasevafoundation.org/student-verification.html').replace(/\/$/, '')}?id=${encodeURIComponent(d.publicProfileId)}`;
    await pool.query('UPDATE internships SET data=$1::jsonb WHERE id=$2',[JSON.stringify(d),id]);
    return res.json({success:true,studentId:d.studentId,publicProfileId:d.publicProfileId,publicProfileUrl:d.publicProfileUrl,application:d});
  } catch(error) {
    console.error('ENSURE STUDENT QR ERROR:',error);
    return res.status(500).json({error:'Could not prepare student ID card.'});
  }
});


/* =========================================================
   SERIALIZED DATABASE SCHEMA INITIALIZATION
   Avoid opening many Supabase session-pool connections at startup.
   ========================================================= */
let schemaInitQueue = Promise.resolve();
function initializeTable(sql, label) {
  const operation = schemaInitQueue.then(() => pool.query(sql));
  // Keep the queue usable after an individual initialization fails;
  // the returned operation still rejects and startup reports the failure.
  schemaInitQueue = operation.then(() => undefined, () => undefined);
  return operation.catch((error) => {
    console.error(`${label} TABLE INIT ERROR:`, error.message || error);
    throw error;
  });
}

/* =========================================================
   STUDENT INTERNSHIP APPROVAL SYSTEM
   ========================================================= */

/*
 * Create the internships table automatically if it does not
 * already exist. The rest of this server stores submission
 * payloads in JSONB, so this follows the same pattern.
 */

/* =========================================================
   GENERAL SECRETARY WORKSPACE
   ========================================================= */
const secretaryTableReady = initializeTable(`
  CREATE TABLE IF NOT EXISTS nsf_secretary_records (
    id BIGSERIAL PRIMARY KEY,
    category VARCHAR(60) NOT NULL,
    data JSONB NOT NULL DEFAULT '{}'::jsonb,
    status VARCHAR(40) NOT NULL DEFAULT 'draft',
    created_by VARCHAR(80) NOT NULL DEFAULT 'secretary',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  CREATE INDEX IF NOT EXISTS nsf_secretary_records_category_idx ON nsf_secretary_records(category, created_at DESC);
`, 'SECRETARY');

const secretaryPrivateDir = path.join(__dirname, 'secretary-private-documents');
if (!fs.existsSync(secretaryPrivateDir)) fs.mkdirSync(secretaryPrivateDir, { recursive: true });

const secretaryDocumentUpload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, secretaryPrivateDir),
    filename: (req, file, cb) => cb(null, `nsf-secretary-${Date.now()}-${crypto.randomUUID()}${path.extname(file.originalname || '').toLowerCase()}`)
  }),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = new Set(['application/pdf','image/jpeg','image/png','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document']);
    cb(allowed.has(file.mimetype) ? null : new Error('Only PDF, JPG, PNG, DOC and DOCX files are allowed.'), allowed.has(file.mimetype));
  }
});
const secretaryAllowedCategories = new Set(['meeting','meeting_notice','meeting_minutes','attendance','proposal','official_letter','program_report','annual_report','office_bearer','office_bearer_request','pending_task','president_report']);

app.get('/api/secretary/records', requireAdmin, async (req,res) => {
  try {
    await secretaryTableReady;
    const category=String(req.query.category||'').trim();
    const result=category
      ? await pool.query('SELECT id,category,data,status,created_by,created_at,updated_at FROM nsf_secretary_records WHERE category=$1 ORDER BY created_at DESC LIMIT 500',[category])
      : await pool.query('SELECT id,category,data,status,created_by,created_at,updated_at FROM nsf_secretary_records ORDER BY created_at DESC LIMIT 500');
    res.set('Cache-Control','no-store');
    return res.json(result.rows.map(r=>({id:r.id,category:r.category,...(r.data||{}),status:r.status,createdBy:r.created_by,createdAt:r.created_at,updatedAt:r.updated_at})));
  } catch(error) { console.error('SECRETARY RECORD LIST ERROR:',error); return res.status(500).json({error:'Secretariat records could not be loaded.'}); }
});

app.post('/api/secretary/records', requireAdmin, async (req,res) => {
  try {
    await secretaryTableReady;
    const body=req.body||{}, category=String(body.category||'').trim(), title=String(body.title||'').trim().slice(0,180), content=String(body.content||'').trim().slice(0,12000);
    const status=['draft','pending','in_progress','completed'].includes(String(body.status||''))?String(body.status):'draft';
    if(!secretaryAllowedCategories.has(category)||!title||!content) return res.status(400).json({error:'A valid category, title and description are required.'});
    const data={title,content,date:String(body.date||'').slice(0,10),location:String(body.location||'').trim().slice(0,220)};
    const result=await pool.query(`INSERT INTO nsf_secretary_records(category,data,status,created_by) VALUES($1,$2::jsonb,$3,$4) RETURNING id,category,data,status,created_at`,[category,JSON.stringify(data),status,req.userRole||'secretary']);
    const r=result.rows[0]; return res.status(201).json({id:r.id,category:r.category,...(r.data||{}),status:r.status,createdAt:r.created_at});
  } catch(error) { console.error('SECRETARY RECORD SAVE ERROR:',error); return res.status(500).json({error:'Secretariat record could not be saved.'}); }
});

app.put('/api/secretary/records/:id', requireAdmin, async (req,res) => {
  try {
    await secretaryTableReady;
    if(!/^\d+$/.test(String(req.params.id))) return res.status(400).json({error:'Invalid record.'});
    const body=req.body||{}, title=String(body.title||'').trim().slice(0,180), content=String(body.content||'').trim().slice(0,12000);
    const status=['draft','pending','in_progress','completed'].includes(String(body.status||''))?String(body.status):null;
    if(!title||!content||!status) return res.status(400).json({error:'Title, description and a valid status are required.'});
    const cur=await pool.query('SELECT data FROM nsf_secretary_records WHERE id=$1',[req.params.id]);
    if(!cur.rows.length) return res.status(404).json({error:'Record not found.'});
    const data=Object.assign({}, cur.rows[0].data||{}, {title,content,date:String(body.date||'').slice(0,10),location:String(body.location||'').trim().slice(0,220)});
    const r=await pool.query('UPDATE nsf_secretary_records SET data=$2::jsonb,status=$3,updated_at=NOW() WHERE id=$1 RETURNING id,category,data,status,created_at,updated_at',[req.params.id,JSON.stringify(data),status]);
    const x=r.rows[0]; return res.json({id:x.id,category:x.category,...(x.data||{}),status:x.status,createdAt:x.created_at,updatedAt:x.updated_at});
  } catch(error) { console.error('SECRETARY RECORD UPDATE ERROR:',error); return res.status(500).json({error:'Secretariat record could not be updated.'}); }
});

app.post('/api/secretary/member-requests', requireAdmin, async (req,res) => {
  try {
    await secretaryTableReady;
    const body=req.body||{}, name=String(body.name||'').trim().slice(0,140), phone=String(body.phone||'').replace(/\D/g,'').slice(-10), email=String(body.email||'').trim().toLowerCase().slice(0,180);
    if(!name||!/^\d{10}$/.test(phone)) return res.status(400).json({error:'Member name and a 10-digit mobile number are required.'});
    if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({error:'Email address is invalid.'});
    const data={name,phone,email,address:String(body.address||'').trim().slice(0,300),reason:String(body.reason||'').trim().slice(0,3000),
      designation:String(body.designation||'').trim().slice(0,120),area:String(body.area||'').trim().slice(0,120),bio:String(body.bio||'').trim().slice(0,600)};
    const photo=String(body.photo||'');
    if(photo){ if(!/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(photo)||photo.length>600000) return res.status(400).json({error:'Photo must be a JPG, PNG or WebP image (under about 400 KB).'}); data.photo=photo; }
    const result=await pool.query(`INSERT INTO nsf_secretary_records(category,data,status,created_by) VALUES('member_add_request',$1::jsonb,'pending_approval','secretary') RETURNING id,created_at`,[JSON.stringify(data)]);
    return res.status(201).json({ok:true,id:result.rows[0].id,status:'pending_approval',createdAt:result.rows[0].created_at});
  } catch(error) { console.error('SECRETARY MEMBER REQUEST ERROR:',error); return res.status(500).json({error:'Membership request could not be saved.'}); }
});

// Only Admin/President can view and approve pending secretary member requests.
app.get('/api/secretary/member-requests', requireAdmin, async (req,res) => {
  try {
    if(req.userRole!=='admin') return res.status(403).json({error:'Only Admin/President can view this list.'});
    await secretaryTableReady;
    const result=await pool.query(`SELECT id,data,status,created_at FROM nsf_secretary_records WHERE category='member_add_request' ORDER BY created_at DESC LIMIT 300`);
    return res.json(result.rows.map(r=>({id:r.id,...(r.data||{}),status:r.status,createdAt:r.created_at})));
  } catch(error) { console.error('SECRETARY MEMBER REQUEST LIST ERROR:',error); return res.status(500).json({error:'Member requests could not be loaded.'}); }
});

// Final member activation is restricted to Admin/President.
app.post('/api/secretary/member-requests/:id/approve', requireAdmin, async (req,res) => {
  try {
    if(req.userRole!=='admin') return res.status(403).json({error:'Only Admin/President can grant final approval.'});
    await secretaryTableReady;
    const id=Number(req.params.id), found=await pool.query(`SELECT data,status FROM nsf_secretary_records WHERE id=$1 AND category='member_add_request'`,[id]);
    if(!found.rows.length) return res.status(404).json({error:'Membership request was not found.'});
    if(found.rows[0].status==='approved') return res.status(409).json({error:'This request has already been approved.'});
    const d=found.rows[0].data||{}, memberData={...d,status:'active',approvedBy:'admin',approvedAt:new Date().toISOString(),source:'secretary_request'};
    const member=await pool.query('INSERT INTO members(data) VALUES($1::jsonb) RETURNING id',[JSON.stringify(memberData)]);
    await pool.query(`UPDATE nsf_secretary_records SET status='approved',updated_at=NOW() WHERE id=$1`,[id]);
    return res.json({ok:true,memberId:member.rows[0].id});
  } catch(error) { console.error('SECRETARY MEMBER APPROVAL ERROR:',error); return res.status(500).json({error:'Membership request could not be approved.'}); }
});


// Secretary-issued membership document metadata persistence (protected by existing admin authentication).
app.post('/api/secretary/membership-documents', requireAdmin, async (req,res)=>{
 try{
  await secretaryTableReady; const b=req.body||{};
  const name=String(b.name||'').trim().slice(0,140), memberId=String(b.memberId||'').trim().slice(0,100), documentType=String(b.documentType||'').trim().slice(0,80);
  if(!name||!memberId||!documentType)return res.status(400).json({error:'Name, member ID and document type are required.'});
  const data={documentType,theme:String(b.theme||'').slice(0,120),name,memberId,designation:String(b.designation||'').slice(0,160),validity:String(b.validity||'').slice(0,120),mobile:String(b.mobile||'').slice(0,30),email:String(b.email||'').slice(0,180),amountPaymentMode:String(b.amountPaymentMode||'').slice(0,120),extraDetails:String(b.extraDetails||'').slice(0,1500),photoUrl:String(b.photoUrl||'').slice(0,1000),createdAt:new Date().toISOString()};
  const result=await pool.query(`INSERT INTO nsf_secretary_records(category,data,status,created_by) VALUES('membership_document',$1::jsonb,'issued',$2) RETURNING id,created_at`,[JSON.stringify(data),req.userRole||'secretary']);
  res.status(201).json({ok:true,id:result.rows[0].id,createdAt:result.rows[0].created_at});
 }catch(e){console.error('SECRETARY MEMBERSHIP DOCUMENT SAVE ERROR',e);res.status(500).json({error:'Membership document record could not be saved.'});}
});

app.post('/api/secretary/documents', requireAdmin, secretaryDocumentUpload.single('file'), async (req,res) => {
  try {
    await secretaryTableReady;
    if(!req.file) return res.status(400).json({error:'Please select a document.'});
    const title=String(req.body.title||req.file.originalname||'Document').trim().slice(0,180);
    const data={title,fileName:path.basename(req.file.originalname||'document'),storedName:path.basename(req.file.filename),size:req.file.size,mimeType:req.file.mimetype};
    const saved=await pool.query(`INSERT INTO nsf_secretary_records(category,data,status,created_by) VALUES('document',$1::jsonb,'uploaded',$2) RETURNING id`,[JSON.stringify(data),req.userRole||'secretary']);
    return res.status(201).json({ok:true,id:saved.rows[0].id,title,fileName:data.fileName});
  } catch(error) { if(req.file?.path){try{fs.unlinkSync(req.file.path)}catch(_){}} console.error('SECRETARY DOCUMENT UPLOAD ERROR:',error); return res.status(500).json({error:'Document upload failed.'}); }
});

app.get('/api/secretary/documents/:id/download', requireAdmin, async (req,res) => {
  try {
    await secretaryTableReady;
    const id=Number(req.params.id), found=await pool.query(`SELECT data FROM nsf_secretary_records WHERE id=$1 AND category='document'`,[id]);
    if(!found.rows.length) return res.status(404).json({error:'Document was not found.'});
    const data=found.rows[0].data||{}, stored=path.basename(String(data.storedName||'')), fullPath=path.join(secretaryPrivateDir,stored);
    if(!stored||!fs.existsSync(fullPath)) return res.status(404).json({error:'The file is not available on the server.'});
    return res.download(fullPath,path.basename(String(data.fileName||'NSF-document')));
  } catch(error) { console.error('SECRETARY DOCUMENT DOWNLOAD ERROR:',error); return res.status(500).json({error:'Document download failed.'}); }
});

/* =========================================================
   AK-SAC MODULE — members directory, ID cards, appointment letters,
   certificates, receipts, themes and QR verification (see sac-module-routes.js)
   ========================================================= */
require('./sac-module-routes')({
  app, pool, requireAdmin, publicFormLimiter, initializeTable,
  publicBaseUrl: PUBLIC_BASE_URL, baseDir: __dirname
});

const internshipTableReady = initializeTable(`
    CREATE TABLE IF NOT EXISTS internships (
      id SERIAL PRIMARY KEY,
      data JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `, 'INTERNSHIP');


/* ---------------------------------------------------------
   EDIT INTERNSHIP APPLICATION — staged until explicit approval
   --------------------------------------------------------- */
const INTERNSHIP_SYSTEM_FIELDS = new Set([
  'id', 'status', 'studentId', 'internshipId', 'approvedAt', 'issuedAt',
  'rejectedAt', 'revokedAt', 'publicProfileId', 'studentAccount',
  'pendingFormRevision', 'formRevisionStatus',
  'formRevisionSubmittedAt', 'formRevisionApprovedAt'
]);

app.put('/api/internships/:id', requireAdmin, async (req, res) => {
  try {
    await internshipTableReady;
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) {
      return res.status(400).json({ error: 'Invalid internship application ID' });
    }
    const incoming = req.body?.pendingFormRevision;
    if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
      return res.status(400).json({ error: 'pendingFormRevision object is required' });
    }
    const result = await pool.query(
      'SELECT id, data, created_at FROM internships WHERE id = $1 LIMIT 1',
      [id]
    );
    if (!result.rows.length) return res.status(404).json({ error: 'Internship application not found' });

    const revision = {};
    for (const [key, value] of Object.entries(incoming)) {
      if (INTERNSHIP_SYSTEM_FIELDS.has(key)) continue;
      if (typeof key !== 'string' || key.length > 100) continue;
      if (typeof value === 'string') revision[key] = value.slice(0, 5000);
      else if (Array.isArray(value)) revision[key] = value.slice(0, 100).map(v => String(v).slice(0, 500));
      else if (value === null || typeof value === 'number' || typeof value === 'boolean') revision[key] = value;
    }

    const current = result.rows[0].data || {};
    const updated = {
      ...current,
      pendingFormRevision: revision,
      formRevisionStatus: 'pending_approval',
      formRevisionSubmittedAt: new Date().toISOString(),
      formRevisionApprovedAt: null
    };
    const saved = await pool.query(
      'UPDATE internships SET data = $1::jsonb WHERE id = $2 RETURNING id, data, created_at',
      [JSON.stringify(updated), id]
    );
    return res.json({ id, ...(saved.rows[0].data || {}), submittedAt: saved.rows[0].created_at });
  } catch (error) {
    console.error('PUT /api/internships/:id:', error);
    return res.status(500).json({ error: 'Could not save edited application for approval.' });
  }
});

app.put('/api/internships/:id/photo', requireAdmin, async (req, res) => {
  try {
    await internshipTableReady;
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: 'Invalid internship application ID' });
    const photo = typeof req.body?.photo === 'string' ? req.body.photo.trim() : '';
    if (!/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(photo)) {
      return res.status(400).json({ error: 'Photo PNG, JPG या WEBP format में होनी चाहिए।' });
    }
    if (photo.length > 400000) return res.status(413).json({ error: 'Photo बहुत बड़ी है। कृपया छोटी photo चुनें।' });
    /* atomic merge: only photo keys change, so a parallel edit/approval can't be overwritten */
    const patch = { studentPhoto: photo, photoUpdatedAt: new Date().toISOString(), photoUpdatedBy: req.userRole || 'admin' };
    const oldKeys = ['studentPhotoUrl', 'photoUrl', 'photoDataUrl', 'passportPhoto', 'profilePhoto', 'profileImage', 'uploadedPhoto', 'photo', 'imageUrl', 'image', 'picture', 'studentImage', 'student_photo', 'student_photo_url', 'profile_picture'];
    const upd = await pool.query('UPDATE internships SET data = (COALESCE(data, \'{}\'::jsonb) - $3::text[]) || $1::jsonb WHERE id = $2 RETURNING id', [JSON.stringify(patch), id, oldKeys]);
    if (!upd.rows.length) return res.status(404).json({ error: 'Internship application not found' });
    return res.json({ ok: true, id, photo });
  } catch (error) {
    console.error('PUT /api/internships/:id/photo:', error);
    return res.status(500).json({ error: 'Photo save नहीं हो सकी।' });
  }
});

app.post('/api/internships/:id/approve-edit', requireAdmin, async (req, res) => {
  try {
    await internshipTableReady;
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) {
      return res.status(400).json({ error: 'Invalid internship application ID' });
    }
    const result = await pool.query(
      'SELECT id, data, created_at FROM internships WHERE id = $1 LIMIT 1',
      [id]
    );
    if (!result.rows.length) return res.status(404).json({ error: 'Internship application not found' });
    const current = result.rows[0].data || {};
    const revision = current.pendingFormRevision;
    if (!revision || typeof revision !== 'object' || Array.isArray(revision) || current.formRevisionStatus !== 'pending_approval') {
      return res.status(409).json({ error: 'No edited application is waiting for approval.' });
    }
    const approved = { ...current };
    for (const [key, value] of Object.entries(revision)) {
      if (!INTERNSHIP_SYSTEM_FIELDS.has(key)) approved[key] = value;
    }
    approved.pendingFormRevision = null;
    approved.formRevisionStatus = 'approved';
    approved.formRevisionApprovedAt = new Date().toISOString();
    const saved = await pool.query(
      'UPDATE internships SET data = $1::jsonb WHERE id = $2 RETURNING id, data, created_at',
      [JSON.stringify(approved), id]
    );
    return res.json({ id, ...(saved.rows[0].data || {}), submittedAt: saved.rows[0].created_at });
  } catch (error) {
    console.error('POST /api/internships/:id/approve-edit:', error);
    return res.status(500).json({ error: 'Could not approve edited application.' });
  }
});

/* ---------------------------------------------------------
   ADMIN ATTENDANCE UPDATE
   --------------------------------------------------------- */
app.put('/api/internships/:id/attendance', requireAdmin, async (req, res) => {
  try {
    await internshipTableReady;
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: 'Invalid internship application ID.' });
    const result = await pool.query('SELECT id FROM internships WHERE id=$1 LIMIT 1', [id]);
    if (!result.rows.length) return res.status(404).json({ error: 'Internship application not found' });
    const totalDays = Math.min(21, Math.max(1, Number(req.body?.totalDays) || 21));
    let days;
    if (Array.isArray(req.body?.days)) {
      days = req.body.days.slice(0, 21).map((d, index) => ({
        day: index + 1,
        date: String(d?.date || '').slice(0, 10),
        status: d?.status === 'present' ? 'present' : 'absent'
      }));
      while (days.length < totalDays) days.push({ day: days.length + 1, date: '', status: 'absent' });
    } else {
      const presentDays = Number(req.body?.presentDays);
      if (!Number.isInteger(presentDays) || presentDays < 0 || presentDays > totalDays) {
        return res.status(400).json({ error: 'Attendance सही दर्ज करें।' });
      }
      const oldDates = Array.isArray(req.body?.dates) ? req.body.dates : [];
      days = Array.from({length: totalDays}, (_, i) => ({
        day: i + 1, date: String(oldDates[i] || '').slice(0, 10),
        status: i < presentDays ? 'present' : 'absent'
      }));
    }
    const presentDays = days.filter(d => d.status === 'present').length;
    const attendance = {
      presentDays, totalDays, absentDays: totalDays - presentDays,
      percentage: Number((presentDays / totalDays * 100).toFixed(1)),
      dates: days.filter(d => d.status === 'present').map(d => d.date).filter(Boolean),
      days, updatedAt: new Date().toISOString(), updatedByRole: req.userRole || 'admin'
    };
    // one query on the photo-free side table (the real table holds up to 20 MB per file)
    const projSrc = (global.nsfSidecar && global.nsfSidecar.project) ? 'nsf_project_submission_list_cache' : 'project_submissions';
    const pc = await pool.query(
      `SELECT COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE lower(COALESCE(data->>'status','submitted')) = 'approved')::int AS approved
         FROM ${projSrc} WHERE (data->>'applicationId') = $1`, [String(id)]);
    const projectApproved = Number(pc.rows[0]?.approved || 0) > 0;
    const projectSubmitted = Number(pc.rows[0]?.total || 0) > 0;
    const completionEligible = presentDays === 21 && projectApproved;
    // merge only what changed (not the whole application row with its photos) and answer with just that
    const patch = { attendance, projectSubmitted, projectApproved, completionEligible };
    const saved = await pool.query('UPDATE internships SET data = data || $1::jsonb WHERE id=$2 RETURNING id, created_at', [JSON.stringify(patch), id]);
    return res.json({ id, ...patch, submittedAt: saved.rows[0].created_at });
  } catch (error) {
    console.error('PUT /api/internships/:id/attendance:', error);
    return res.status(500).json({ error: 'Attendance save नहीं हो सकी।' });
  }
});

/* ---------------------------------------------------------
   ADMIN APPROVE ATTENDANCE — persisted in internship JSONB
   --------------------------------------------------------- */
app.post('/api/internships/:id/attendance/approve', requireAdmin, async (req, res) => {
  try {
    await internshipTableReady;
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: 'Invalid internship application ID.' });
    const found = await pool.query("SELECT id, data->'attendance' AS att FROM internships WHERE id=$1 LIMIT 1", [id]);
    if (!found.rows.length) return res.status(404).json({ error: 'Internship application not found.' });
    const attendance = found.rows[0].att || {};
    if (!Array.isArray(attendance.days) || attendance.days.length !== 21 || Number(attendance.totalDays) !== 21) {
      return res.status(409).json({ error: 'पहले 21-day attendance रिकॉर्ड सेव करें।' });
    }
    const approvedAttendance = { ...attendance, approved: true, approvalStatus: 'approved', approvedAt: new Date().toISOString(), approvedByRole: req.userRole || 'admin' };
    const saved = await pool.query('UPDATE internships SET data = data || $1::jsonb WHERE id=$2 RETURNING id,created_at', [JSON.stringify({ attendance: approvedAttendance }), id]);
    nsfClearAdminListCache();
    return res.json({ id, attendance: approvedAttendance, submittedAt: saved.rows[0].created_at });
  } catch (error) {
    console.error('POST /api/internships/:id/attendance/approve:', error);
    return res.status(500).json({ error: 'Attendance approval नहीं हो सकी।' });
  }
});

/* ---------------------------------------------------------
   APPROVE STUDENT INTERNSHIP
   --------------------------------------------------------- */

app.post(
  '/api/internships/:id/approve',
  requireAdmin,
  async (req, res) => {

    try {

      await internshipTableReady;

      const id =
        Number(
          req.params.id
        );

      if (
        !Number.isInteger(id)
      ) {

        return res.status(400)
          .json({
            error:
              'Invalid internship application ID'
          });

      }

      const result =
        await pool.query(
          `SELECT id, data, created_at
           FROM internships
           WHERE id = $1
           LIMIT 1`,
          [id]
        );

      if (
        !result.rows.length
      ) {

        return res.status(404)
          .json({
            error:
              'Internship application not found'
          });

      }

      const row =
        result.rows[0];

      const data = {
        ...(row.data || {})
      };

      /*
       * Keep an already-issued ID stable when an admin
       * opens Approve again. Otherwise generate a new
       * official ID based on the database application ID.
       */
      const internshipId =
        data.internshipId ||
        `NSF-INT-${new Date().getFullYear()}-${String(id).padStart(4, '0')}`;

      const now =
        new Date().toISOString();

      data.status =
        'active';

      data.internshipId =
        internshipId;

      data.approvedAt =
        data.approvedAt ||
        now;

      data.issuedAt =
        data.issuedAt ||
        now;

      data.rejectedAt =
        null;

      data.revokedAt =
        null;

      const updated =
        await pool.query(
          `UPDATE internships
           SET data = $1::jsonb
           WHERE id = $2
           RETURNING id, data, created_at`,
          [
            JSON.stringify(
              data
            ),
            id
          ]
        );

      const updatedRow =
        updated.rows[0];

      if (global.nsfGrowth) global.nsfGrowth.notifyApproval({ phone: data.phone || data.mobile || data.whatsapp, name: data.fullName || data.name || data.studentName, subject: 'Internship application', status: 'Approved' }).catch(() => {});
      res.json({

        ok: true,

        message:
          'Internship approved and Offer Letter enabled',

        id,

        internshipId,

        internship: {

          id:
            updatedRow.id,

          submittedAt:
            updatedRow.created_at,

          ...(updatedRow.data || {})

        }

      });

    } catch (error) {

      console.error(
        'APPROVE INTERNSHIP ERROR:',
        error
      );

      res.status(500)
        .json({
          error:
            'Could not approve internship application'
        });

    }

  }
);


/* ---------------------------------------------------------
   REJECT STUDENT INTERNSHIP
   --------------------------------------------------------- */

app.post(
  '/api/internships/:id/reject',
  requireAdmin,
  async (req, res) => {

    try {

      await internshipTableReady;

      const id =
        Number(
          req.params.id
        );

      if (
        !Number.isInteger(id)
      ) {

        return res.status(400)
          .json({
            error:
              'Invalid internship application ID'
          });

      }

      const result =
        await pool.query(
          `SELECT id, data, created_at
           FROM internships
           WHERE id = $1
           LIMIT 1`,
          [id]
        );

      if (
        !result.rows.length
      ) {

        return res.status(404)
          .json({
            error:
              'Internship application not found'
          });

      }

      const data = {
        ...(result.rows[0].data || {})
      };

      data.status =
        'rejected';

      data.rejectedAt =
        new Date().toISOString();

      data.revokedAt =
        null;

      const updated =
        await pool.query(
          `UPDATE internships
           SET data = $1::jsonb
           WHERE id = $2
           RETURNING id, data, created_at`,
          [
            JSON.stringify(
              data
            ),
            id
          ]
        );

      const row =
        updated.rows[0];

      res.json({

        ok: true,

        message:
          'Internship application rejected',

        internship: {

          id:
            row.id,

          submittedAt:
            row.created_at,

          ...(row.data || {})

        }

      });

    } catch (error) {

      console.error(
        'REJECT INTERNSHIP ERROR:',
        error
      );

      res.status(500)
        .json({
          error:
            'Could not reject internship application'
        });

    }

  }
);


/* ---------------------------------------------------------
   REVOKE STUDENT INTERNSHIP APPROVAL
   --------------------------------------------------------- */

app.post(
  '/api/internships/:id/revoke',
  requireAdmin,
  async (req, res) => {

    try {

      await internshipTableReady;

      const id =
        Number(
          req.params.id
        );

      if (
        !Number.isInteger(id)
      ) {

        return res.status(400)
          .json({
            error:
              'Invalid internship application ID'
          });

      }

      const result =
        await pool.query(
          `SELECT id, data, created_at
           FROM internships
           WHERE id = $1
           LIMIT 1`,
          [id]
        );

      if (
        !result.rows.length
      ) {

        return res.status(404)
          .json({
            error:
              'Internship application not found'
          });

      }

      const data = {
        ...(result.rows[0].data || {})
      };

      data.status =
        'revoked';

      data.revokedAt =
        new Date().toISOString();

      const updated =
        await pool.query(
          `UPDATE internships
           SET data = $1::jsonb
           WHERE id = $2
           RETURNING id, data, created_at`,
          [
            JSON.stringify(
              data
            ),
            id
          ]
        );

      const row =
        updated.rows[0];

      res.json({

        ok: true,

        message:
          'Internship approval revoked',

        internship: {

          id:
            row.id,

          submittedAt:
            row.created_at,

          ...(row.data || {})

        }

      });

    } catch (error) {

      console.error(
        'REVOKE INTERNSHIP ERROR:',
        error
      );

      res.status(500)
        .json({
          error:
            'Could not revoke internship approval'
        });

    }

  }
);


/* =========================================================
   VOLUNTEER ID SYSTEM
   ========================================================= */


/* ---------------------------------------------------------
   APPROVE VOLUNTEER
   --------------------------------------------------------- */

/* ---------------------------------------------------------
   EDIT VOLUNTEER (admin only): every form field + photo
   --------------------------------------------------------- */
const VOLUNTEER_SYSTEM_FIELDS = new Set(['id','status','volunteerId','verificationCode','verificationUrl','approvedAt','issuedAt','rejectedAt','revokedAt']);
app.get('/api/volunteers/:id/photo', requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'Invalid volunteer ID' });
    res.set('Cache-Control', 'private, max-age=600');
    if (nsfVolPhotoCache.has(id)) return res.json({ photoUrl: nsfVolPhotoCache.get(id) });
    const r = await pool.query("SELECT data->>'photoUrl' AS photo FROM volunteers WHERE id=$1 LIMIT 1", [id]);
    if (!r.rows.length) return res.status(404).json({ error: 'Volunteer not found' });
    const photo = r.rows[0].photo || '';
    if (photo.length < 600000) { nsfVolPhotoCache.set(id, photo); if (nsfVolPhotoCache.size > 60) nsfVolPhotoCache.delete(nsfVolPhotoCache.keys().next().value); }
    return res.json({ photoUrl: photo });
  } catch (error) {
    console.error('GET /api/volunteers/:id/photo:', error);
    return res.status(500).json({ error: 'Photo load नहीं हो सकी।' });
  }
});

app.put('/api/volunteers/:id', requireAdmin, async (req, res) => {
  try {
    if (req.userRole !== 'admin') return res.status(403).json({ error: 'Only Admin can edit volunteer records.' });
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'Invalid volunteer ID' });
    const incoming = req.body && req.body.fields;
    if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) return res.status(400).json({ error: 'fields object is required' });
    const found = await pool.query('SELECT id, data, created_at FROM volunteers WHERE id=$1 LIMIT 1', [id]);
    if (!found.rows.length) return res.status(404).json({ error: 'Volunteer not found' });
    const data = { ...(found.rows[0].data || {}) };
    for (const [key, value] of Object.entries(incoming)) {
      if (typeof key !== 'string' || key.length > 100 || key === '__proto__' || key === 'constructor' || VOLUNTEER_SYSTEM_FIELDS.has(key)) continue;
      if (value === '[file payload omitted from list view]') continue;
      if (key === 'photoUrl') {
        if (value === '' || value === null) { delete data.photoUrl; continue; }
        const m = /^data:image\/(?:jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/i.exec(String(value));
        if (!m) return res.status(400).json({ error: 'Photo का format सही नहीं है। JPG/PNG/WEBP इस्तेमाल करें।' });
        const bytes = Math.floor(m[1].length * 3 / 4) - (m[1].endsWith('==') ? 2 : m[1].endsWith('=') ? 1 : 0);
        if (bytes > 150 * 1024) return res.status(413).json({ error: 'Photo बहुत बड़ी है (अधिकतम 150 KB)।' });
        data.photoUrl = String(value);
        continue;
      }
      if (typeof value === 'string') data[key] = value.slice(0, 5000);
      else if (Array.isArray(value)) data[key] = value.slice(0, 100).map((v) => String(v).slice(0, 500));
      else if (value === null || typeof value === 'number' || typeof value === 'boolean') data[key] = value;
    }
    if (Object.prototype.hasOwnProperty.call(incoming, 'email') || Object.prototype.hasOwnProperty.call(incoming, 'phone')) {
      const email = String(data.email || data.gmail || '').trim().toLowerCase();
      let phone = String(data.phone || data.mobile || data.mobileNumber || '').replace(/\D/g, '');
      if (phone.length === 12 && phone.startsWith('91')) phone = phone.slice(2);
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'सही Email दर्ज करें।' });
      if (!/^\d{10}$/.test(phone)) return res.status(400).json({ error: '10 अंकों का सही मोबाइल नंबर दर्ज करें।' });
      data.email = email; data.phone = phone;
      const dup = await pool.query(
        `SELECT id FROM volunteers WHERE id <> $3 AND (
           lower(trim(coalesce(data->>'email', data->>'gmail', ''))) = $1
           OR regexp_replace(coalesce(data->>'phone', data->>'mobile', data->>'mobileNumber', ''), '[^0-9]', '', 'g') IN ($2, '91' || $2)
         ) LIMIT 1`, [email, phone, id]);
      if (dup.rows.length) return res.status(409).json({ error: 'यह Email या मोबाइल नंबर किसी दूसरे volunteer के पास पहले से है।' });
    }
    const saved = await pool.query('UPDATE volunteers SET data=$1::jsonb WHERE id=$2 RETURNING id, data, created_at', [JSON.stringify(data), id]);
    nsfClearAdminListCache();
    return res.json({ ok: true, id, ...(saved.rows[0].data || {}), submittedAt: saved.rows[0].created_at });
  } catch (error) {
    console.error('PUT /api/volunteers/:id:', error);
    return res.status(500).json({ error: 'Volunteer record save नहीं हो सका।' });
  }
});

/* ---------------------------------------------------------
   EDIT members / contact messages / newsletter records (admin only, flat body like the CRUD collections)
   --------------------------------------------------------- */
['members', 'contactMessages', 'newsletter'].forEach((name) => {
  const table = submissionTables[name];
  app.put(`/api/${name}/:id`, requireAdmin, async (req, res) => {
    try {
      if (req.userRole !== 'admin') return res.status(403).json({ error: 'Only Admin can edit this record.' });
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'Invalid record ID' });
      const body = req.body;
      if (!body || typeof body !== 'object' || Array.isArray(body)) return res.status(400).json({ error: 'Record fields are required' });
      const found = await pool.query(`SELECT id, data, created_at FROM ${table} WHERE id=$1 LIMIT 1`, [id]);
      if (!found.rows.length) return res.status(404).json({ error: 'Record not found' });
      const data = { ...(found.rows[0].data || {}) };
      for (const [key, value] of Object.entries(body)) {
        if (typeof key !== 'string' || key.length > 100 || ['id', 'createdAt', 'submittedAt', '__proto__', 'constructor', 'prototype'].includes(key)) continue;
        if (value === '[file payload omitted from list view]') continue;
        if (typeof value === 'string') {
          if (/^data:/i.test(value)) {
            const m = /^data:image\/(?:jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/i.exec(value);
            if (!m) return res.status(400).json({ error: `${key}: केवल JPG/PNG/WEBP फोटो मान्य है।` });
            if (Math.floor(m[1].length * 3 / 4) > 400 * 1024) return res.status(413).json({ error: `${key}: फोटो बहुत बड़ी है (अधिकतम 400 KB)।` });
            data[key] = value;
          } else data[key] = value.slice(0, 5000);
        } else if (Array.isArray(value)) data[key] = value.slice(0, 100).map((v) => String(v).slice(0, 500));
        else if (value === null || typeof value === 'number' || typeof value === 'boolean') data[key] = value;
        else if (typeof value === 'object') { const t = JSON.stringify(value); if (t.length <= 20000 && !/"__proto__"/.test(t)) data[key] = JSON.parse(t); }
      }
      const saved = await pool.query(`UPDATE ${table} SET data=$1::jsonb WHERE id=$2 RETURNING id, data, created_at`, [JSON.stringify(data), id]);
      nsfClearAdminListCache();
      return res.json({ ok: true, id, ...(saved.rows[0].data || {}), submittedAt: saved.rows[0].created_at });
    } catch (error) {
      if (error && error.code === '23505') return res.status(409).json({ error: 'यह जानकारी किसी दूसरे record में पहले से है।' });
      console.error(`PUT /api/${name}/:id:`, error);
      return res.status(500).json({ error: 'Record save नहीं हो सका।' });
    }
  });
});

app.post(
  '/api/volunteers/:id/approve',
  requireAdmin,
  async (req, res) => {

    try {

      const id =
        Number(
          req.params.id
        );


      if (
        !Number.isInteger(id)
      ) {

        return res.status(400)
          .json({

            error:
              'Invalid volunteer ID'

          });

      }


      const result =
        await pool.query(

          `SELECT id, data, created_at
           FROM volunteers
           WHERE id = $1
           LIMIT 1`,

          [id]

        );


      if (
        !result.rows.length
      ) {

        return res.status(404)
          .json({

            error:
              'Volunteer application not found'

          });

      }


      const row =
        result.rows[0];


      const data = {
        ...(row.data || {})
      };


      const volunteerId =
        data.volunteerId ||
        `NSF-V-${String(
          row.id
        ).padStart(
          5,
          '0'
        )}`;


      const verificationCode =
        data.verificationCode ||
        crypto
          .randomBytes(16)
          .toString('hex');


      const verificationUrl =
        `${PUBLIC_BASE_URL.replace(
          /\/$/,
          ''
        )}/verify/volunteer/${verificationCode}`;


      const now =
        new Date()
          .toISOString();


      data.status =
        'active';

      data.volunteerId =
        volunteerId;

      data.verificationCode =
        verificationCode;

      data.verificationUrl =
        verificationUrl;

      data.approvedAt =
        data.approvedAt ||
        now;

      data.issuedAt =
        data.issuedAt ||
        now;

      data.rejectedAt =
        null;

      data.revokedAt =
        null;


      const updated =
        await pool.query(

          `UPDATE volunteers
           SET data = $1::jsonb
           WHERE id = $2
           RETURNING id, data, created_at`,

          [
            JSON.stringify(
              data
            ),
            id
          ]

        );


      const updatedRow =
        updated.rows[0];


      if (global.nsfGrowth) global.nsfGrowth.notifyApproval({ phone: data.phone || data.mobile || data.whatsapp, name: data.fullName || data.name, subject: 'Volunteer application', status: 'Approved' }).catch(() => {});
      res.json({

        ok: true,

        message:
          'Volunteer approved and ID issued',

        volunteerId,

        verificationCode,

        verificationUrl,

        volunteer: {

          id:
            updatedRow.id,

          submittedAt:
            updatedRow.created_at,

          ...(updatedRow.data || {})

        }

      });


    } catch (error) {

      console.error(
        'APPROVE VOLUNTEER ERROR:',
        error
      );

      res.status(500).json({

        error:
          'Could not approve volunteer'

      });

    }

  }
);


/* ---------------------------------------------------------
   REJECT VOLUNTEER
   --------------------------------------------------------- */

app.post(
  '/api/volunteers/:id/reject',
  requireAdmin,
  async (req, res) => {

    try {

      const id =
        Number(
          req.params.id
        );


      if (
        !Number.isInteger(id)
      ) {

        return res.status(400)
          .json({

            error:
              'Invalid volunteer ID'

          });

      }


      const result =
        await pool.query(

          `SELECT id, data, created_at
           FROM volunteers
           WHERE id = $1
           LIMIT 1`,

          [id]

        );


      if (
        !result.rows.length
      ) {

        return res.status(404)
          .json({

            error:
              'Volunteer application not found'

          });

      }


      const data = {
        ...(result.rows[0].data || {})
      };


      data.status =
        'rejected';

      data.rejectedAt =
        new Date()
          .toISOString();

      data.revokedAt =
        null;


      const updated =
        await pool.query(

          `UPDATE volunteers
           SET data = $1::jsonb
           WHERE id = $2
           RETURNING id, data, created_at`,

          [
            JSON.stringify(
              data
            ),
            id
          ]

        );


      const row =
        updated.rows[0];


      res.json({

        ok: true,

        message:
          'Volunteer application rejected',

        volunteer: {

          id:
            row.id,

          submittedAt:
            row.created_at,

          ...(row.data || {})

        }

      });


    } catch (error) {

      console.error(
        'REJECT VOLUNTEER ERROR:',
        error
      );

      res.status(500).json({

        error:
          'Could not reject volunteer'

      });

    }

  }
);


/* =========================================================
   REVOKE VOLUNTEER
   ========================================================= */

app.post(
  '/api/volunteers/:id/revoke',
  requireAdmin,
  async (req, res) => {

    try {

      const id =
        Number(
          req.params.id
        );


      if (
        !Number.isInteger(id)
      ) {

        return res.status(400)
          .json({

            error:
              'Invalid volunteer ID'

          });

      }


      const result =
        await pool.query(

          `SELECT id, data, created_at
           FROM volunteers
           WHERE id = $1
           LIMIT 1`,

          [id]

        );


      if (
        !result.rows.length
      ) {

        return res.status(404)
          .json({

            error:
              'Volunteer application not found'

          });

      }


      const data = {
        ...(result.rows[0].data || {})
      };


      data.status =
        'revoked';

      data.revokedAt =
        new Date()
          .toISOString();


      const updated =
        await pool.query(

          `UPDATE volunteers
           SET data = $1::jsonb
           WHERE id = $2
           RETURNING id, data, created_at`,

          [
            JSON.stringify(
              data
            ),
            id
          ]

        );


      const row =
        updated.rows[0];


      res.json({

        ok: true,

        message:
          'Volunteer ID revoked',

        volunteer: {

          id:
            row.id,

          submittedAt:
            row.created_at,

          ...(row.data || {})

        }

      });


    } catch (error) {

      console.error(
        'REVOKE VOLUNTEER ERROR:',
        error
      );

      res.status(500).json({

        error:
          'Could not revoke volunteer'

      });

    }

  }
);


/* =========================================================
   VOLUNTEER VERIFICATION API
   ========================================================= */

app.get(
  '/api/volunteers/verify/:code',
  async (req, res) => {

    try {

      const code =
        String(
          req.params.code || ''
        ).trim();


      if (!code) {

        return res.status(400)
          .json({

            verified:
              false,

            status:
              'INVALID'

          });

      }


      const result =
        await pool.query(

          `SELECT id, data, created_at
           FROM volunteers
           WHERE data->>'verificationCode' = $1
           LIMIT 1`,

          [code]

        );


      if (
        !result.rows.length
      ) {

        return res.json({

          verified:
            false,

          status:
            'NOT FOUND'

        });

      }


      const row =
        result.rows[0];


      const data =
        row.data || {};


      const verified =
        data.status ===
        'active';


      res.json({

        verified,

        status:
          data.status ||
          'pending',

        volunteerId:
          data.volunteerId ||
          null,

        name:
          data.name ||
          null,

        city:
          data.city ||
          null,

        area:
          data.area ||
          null,

        skills:
          data.skills ||
          null

      });


    } catch (error) {

      console.error(
        'VERIFY VOLUNTEER ERROR:',
        error
      );

      res.status(500).json({

        verified:
          false,

        status:
          'SERVICE ERROR'

      });

    }

  }
);


/* =========================================================
   VOLUNTEER VERIFICATION PAGE
   ========================================================= */

app.get(
  '/verify/volunteer/:code',
  (req, res) => {

    const code =
      encodeURIComponent(
        req.params.code
      );


    res.send(`<!DOCTYPE html>

<html lang="en">

<head>

<meta charset="UTF-8">

<meta
  name="viewport"
  content="width=device-width, initial-scale=1.0"
>

<title>
Nisha Seva Foundation - Volunteer Verification
</title>

<style>

body {

  margin: 0;

  min-height: 100vh;

  display: flex;

  align-items: center;

  justify-content: center;

  background:
    #f1f5f9;

  font-family:
    Arial,
    sans-serif;

}

.card {

  width:
    min(92%, 600px);

  background:
    white;

  padding:
    30px;

  border-radius:
    18px;

  box-shadow:
    0 10px 30px
    rgba(0,0,0,0.08);

}

.logo {

  text-align:
    center;

  font-size:
    42px;

}

h1 {

  text-align:
    center;

  margin:
    0 0 8px;

}

.subtitle {

  text-align:
    center;

  color:
    #64748b;

  margin-bottom:
    25px;

}

.status {

  padding:
    15px;

  border-radius:
    12px;

  text-align:
    center;

  font-weight:
    bold;

  margin-bottom:
    20px;

}

.loading {

  background:
    #e2e8f0;

  color:
    #334155;

}

.active {

  background:
    #dcfce7;

  color:
    #166534;

}

.invalid {

  background:
    #fee2e2;

  color:
    #991b1b;

}

.row {

  display:
    flex;

  justify-content:
    space-between;

  gap:
    20px;

  padding:
    13px 0;

  border-bottom:
    1px solid #e2e8f0;

}

.label {

  font-weight:
    bold;

  color:
    #475569;

}

.value {

  text-align:
    right;

  word-break:
    break-word;

}

.footer {

  margin-top:
    25px;

  text-align:
    center;

  font-size:
    13px;

  color:
    #64748b;

}

</style>

</head>

<body>

<div class="card">

<div class="logo">
🌿
</div>

<h1>
Nisha Seva Foundation
</h1>

<div class="subtitle">
Volunteer ID Verification
</div>

<div
  id="status"
  class="status loading"
>
Verifying Volunteer ID...
</div>

<div id="details">
</div>

<div class="footer">
This page verifies the volunteer ID issued by Nisha Seva Foundation.
</div>

</div>


<script>

(async function () {

  const statusElement =
    document.getElementById(
      'status'
    );

  const detailsElement =
    document.getElementById(
      'details'
    );


  try {

    const response =
      await fetch(
        '/api/volunteers/verify/${code}'
      );


    const data =
      await response.json();


    if (
      data.verified
    ) {

      statusElement.className =
        'status active';

      statusElement.textContent =
        '✓ VERIFIED — ACTIVE VOLUNTEER';

    }

    else {

      statusElement.className =
        'status invalid';

      statusElement.textContent =
        '✕ NOT ACTIVE — ' +
        String(
          data.status ||
          'NOT VERIFIED'
        ).toUpperCase();

    }


    const rows = [

      [
        'Volunteer ID',
        data.volunteerId || '—'
      ],

      [
        'Name',
        data.name || '—'
      ],

      [
        'City',
        data.city || '—'
      ],

      [
        'Area',
        data.area || '—'
      ],

      [
        'Skills',
        data.skills || '—'
      ]

    ];


    detailsElement.innerHTML =
      rows.map(
        function (row) {

          return \`
            <div class="row">

              <div class="label">
                \${escapeHTML(row[0])}
              </div>

              <div class="value">
                \${escapeHTML(row[1])}
              </div>

            </div>
          \`;

        }
      ).join('');


  }

  catch (error) {

    statusElement.className =
      'status invalid';

    statusElement.textContent =
      'Verification service unavailable';

  }


  function escapeHTML(
    value
  ) {

    return String(value)

      .replaceAll(
        '&',
        '&amp;'
      )

      .replaceAll(
        '<',
        '&lt;'
      )

      .replaceAll(
        '>',
        '&gt;'
      )

      .replaceAll(
        '"',
        '&quot;'
      )

      .replaceAll(
        "'",
        '&#039;'
      );

  }

})();

</script>

</body>

</html>`);

  }

);


/* =========================================================
   MAIN WEBSITE
   ========================================================= */

/* The home page file stays self-contained (it also runs on the static host). When this server sends it, the big inline
   images and the "later" feature scripts are moved into separate, long-cached files so the first download is much smaller. */
const nsfHome = { mtime: 0, html: null, assets: new Map(), etag: '' };
function nsfBuildHome() {
  const fsx = require('fs'), cr = require('crypto');
  const file = path.join(__dirname, 'index.html');
  const st = fsx.statSync(file);
  if (nsfHome.html && nsfHome.mtime === st.mtimeMs) return nsfHome;
  let html = fsx.readFileSync(file, 'utf8');
  const assets = new Map();
  const put = (buf, ext, type) => { const h = cr.createHash('sha1').update(buf).digest('hex').slice(0, 12); const name = h + ext; assets.set(name, { buf, type }); return '/nsf-static/' + name; };
  html = html.replace(/data:image\/(webp|jpeg|png);base64,([A-Za-z0-9+\/=]{2000,})/g, (m, t, b64) => put(Buffer.from(b64, 'base64'), t === 'jpeg' ? '.jpg' : '.' + t, 'image/' + t));
  html = html.replace(/<script type="text\/nsf-later"([^>]*)>([\s\S]*?)<\/script>/g, (m, attrs, code) => (code.length < 800 ? m : '<script type="text/nsf-later-src"' + attrs + ' data-src="' + put(Buffer.from(code, 'utf8'), '.js', 'application/javascript; charset=utf-8') + '"></script>'));
  html = html.replace(/(<img[^>]*class="home-premium-banner")/, '$1 fetchpriority="high"');
  nsfHome.mtime = st.mtimeMs; nsfHome.html = Buffer.from(html, 'utf8'); nsfHome.assets = assets; nsfHome.etag = '"h' + st.mtimeMs.toString(16) + '-' + nsfHome.html.length.toString(16) + '"';
  nsfHome.zip = {}; return nsfHome;
}
function nsfSendMem(req, res, store, key, buf, type, cc, etag) {
  res.set({ 'Content-Type': type, 'ETag': etag, 'Cache-Control': cc, 'Vary': 'Accept-Encoding', 'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'cross-origin' });
  if (String(req.headers['if-none-match'] || '').split(',').map((x) => x.trim()).includes(etag)) return res.status(304).end();
  const ae = String(req.headers['accept-encoding'] || '');
  const compressible = /^(text\/|application\/javascript)/.test(type);
  const enc = !compressible ? 'identity' : /\bbr\b/.test(ae) ? 'br' : /\bgzip\b/.test(ae) ? 'gzip' : 'identity';
  let body = buf;
  if (enc !== 'identity') {
    const k = enc + ':' + key; if (!store[k]) store[k] = enc === 'br' ? nsfZlib.brotliCompressSync(buf, { params: { [nsfZlib.constants.BROTLI_PARAM_QUALITY]: 9, [nsfZlib.constants.BROTLI_PARAM_SIZE_HINT]: buf.length } }) : nsfZlib.gzipSync(buf, { level: 8 });
    body = store[k]; res.set('Content-Encoding', enc);
  }
  res.set('Content-Length', String(body.length));
  return req.method === 'HEAD' ? res.end() : res.end(body);
}
app.get('/nsf-static/:name', (req, res, next) => {
  try { const a = nsfBuildHome().assets.get(req.params.name); if (!a) return next();
    nsfHome.zip = nsfHome.zip || {}; return nsfSendMem(req, res, nsfHome.zip, req.params.name, a.buf, a.type, 'public, max-age=31536000, immutable', '"' + req.params.name + '"');
  } catch (_) { next(); }
});

app.get(
  '/',
  (req, res) => {
    try { const h = nsfBuildHome(); return nsfSendMem(req, res, h.zip, 'home', h.html, 'text/html; charset=utf-8', 'public, max-age=60, stale-while-revalidate=600', h.etag); }
    catch (_) {
      nsfFastSend(req, res, path.join(__dirname, 'index.html'), 'public, max-age=60, stale-while-revalidate=600')
        .catch(() => res.sendFile(path.join(__dirname, 'index.html')));
    }
  }
);


/* =========================================================
   LOGO
   ========================================================= */

app.get(
  '/logo.jpeg',
  (req, res) => {

    res.sendFile(
      path.join(
        __dirname,
        'logo.jpeg'
      )
    );

  }
);


/* =========================================================
   DONATION QR
   ========================================================= */

app.get(
  '/donation-qr.jpg',
  (req, res) => {

    res.sendFile(
      path.join(
        __dirname,
        'donation-qr.jpg'
      )
    );

  }
);



/* =========================================================
   STUDENT PROJECT SUBMISSIONS
   Public POST + Admin GET/DELETE
   ========================================================= */
const projectSubmissionTableReady = initializeTable(`
  CREATE TABLE IF NOT EXISTS project_submissions (
    id SERIAL PRIMARY KEY,
    data JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )
`, 'PROJECT SUBMISSIONS');

app.post('/api/projectSubmissions', publicFormLimiter, async (req, res) => {
  try {
    await projectSubmissionTableReady;
    const body = req.body || {};
    if (!body.studentName || !body.email || !body.phone || !body.college ||
        !body.title || !body.description || body.declarationAccepted !== true) {
      return res.status(400).json({ error: 'Please complete all required fields and accept the declaration.' });
    }
    const fileData = body.projectFile;
    if (fileData && fileData.data) {
      const match = /^data:([^;,]+)?;base64,([A-Za-z0-9+/=\s]+)$/.exec(fileData.data);
      if (!match) return res.status(400).json({ error: 'Project file format is invalid. Please choose the file again.' });
      const base64 = match[2].replace(/\s/g, '');
      const approxBytes = Math.floor(base64.length * 3 / 4) - (base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0);
      if (approxBytes > 20 * 1024 * 1024) {
        return res.status(413).json({ error: 'Project file must be 20 MB or smaller.' });
      }
    }
    const submission = { ...body, status: 'pending', submittedAt: new Date().toISOString() };
    const result = await pool.query(
      'INSERT INTO project_submissions (data) VALUES ($1::jsonb) RETURNING id',
      [JSON.stringify(submission)]
    );
    nsfClearAdminListCache();
    return res.status(201).json({ ok: true, id: result.rows[0].id, message: 'Project submitted successfully.' });
  } catch (error) {
    console.error('POST /api/projectSubmissions:', error);
    if (error && error.type === 'entity.too.large') {
      return res.status(413).json({ error: 'Request too large. Please submit a project file of 20 MB or smaller.' });
    }
    return res.status(500).json({ error: 'Project submission could not be saved. Please try again later.' });
  }
});

app.get('/api/projectSubmissions', requireAdmin, async (req, res) => {
  try {
    await projectSubmissionTableReady;
    const summaryOnly = req.query.summary === '1';
    const parsedLimit = Number.parseInt(req.query.limit || '100', 10);
    const limit = Math.min(500, Math.max(1, Number.isFinite(parsedLimit) ? parsedLimit : 100));
    const parsedOffset = Number.parseInt(req.query.offset || '0', 10);
    const offset = Math.min(1000000, Math.max(0, Number.isFinite(parsedOffset) ? parsedOffset : 0));
    const projectCacheKey = `project-summary:${limit}:${offset}`;
    const loadProjectRows = async () => {
      const sidecarSql = `SELECT id, created_at, data
           FROM nsf_project_submission_list_cache
           ORDER BY created_at DESC, id DESC LIMIT $1 OFFSET $2`;
      const sql = summaryOnly
        ? (nsfStability.state.project ? sidecarSql : nsfStability.PROJECT_SUMMARY_SQL)
        : 'SELECT id, data, created_at FROM project_submissions ORDER BY created_at DESC, id DESC LIMIT $1 OFFSET $2';
      const queryStarted = process.hrtime.bigint();
      let result;
      try {
        result = await pool.query(sql, [limit, offset]);
      } catch (sidecarError) {
        if (summaryOnly && sql === sidecarSql && sidecarError && sidecarError.code === '42P01') {
          nsfStability.state.project = false;
          result = await pool.query(nsfStability.PROJECT_SUMMARY_SQL, [limit, offset]);
        } else throw sidecarError;
      }
      const queryMs = Number(process.hrtime.bigint() - queryStarted) / 1e6;
      const rows = result.rows.map(row => ({
        id: row.id,
        submittedAt: row.created_at,
        ...(summaryOnly ? (row.data || {}) : (row.data || {}))
      }));
      return { rows, queryMs };
    };

    if (summaryOnly) {
      const loaded = await nsfLoadCachedList(projectCacheKey, loadProjectRows);
      res.set('X-NSF-Cache', loaded.cache);
      res.set('X-NSF-DB-Query-Ms', loaded.cache === 'MISS' ? 'measured' : 'cached');
      res.set('X-NSF-Page-Limit', String(limit));
      res.set('X-NSF-Page-Offset', String(offset));
      res.set('Cache-Control', 'private, no-store');
      return res.json(loaded.value.rows);
    }

    const loaded = await loadProjectRows();
    res.set('X-NSF-DB-Query-Ms', loaded.queryMs.toFixed(1));
    res.set('X-NSF-Page-Limit', String(limit));
    res.set('X-NSF-Page-Offset', String(offset));
    res.set('Cache-Control', 'private, no-store');
    return res.json(loaded.rows);
  } catch (error) {
    console.error('GET /api/projectSubmissions:', error);
    return res.status(500).json({ error: 'Could not load project submissions.' });
  }
});

app.get('/api/projectSubmissions/:id/file', requireAdmin, async (req, res) => {
  try {
    await projectSubmissionTableReady;
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: 'Invalid project ID.' });
    const result = await pool.query(
      `SELECT data->'projectFile' AS file FROM project_submissions WHERE id=$1 LIMIT 1`,
      [id]
    );
    if (!result.rows.length || !result.rows[0].file?.data) return res.status(404).json({ error: 'Project file not found.' });
    res.set('Cache-Control', 'private, no-store');
    return res.json({ projectFile: result.rows[0].file });
  } catch (error) {
    console.error('GET project file error:', error);
    return res.status(500).json({ error: 'Could not load project file.' });
  }
});

app.post('/api/projectSubmissions/:id/review', requireAdmin, async (req, res) => {
  try {
    await projectSubmissionTableReady;
    const id = Number(req.params.id);
    const status = String(req.body?.status || '').toLowerCase();
    if (!Number.isSafeInteger(id) || id < 1 || !['approved','rejected'].includes(status)) {
      return res.status(400).json({ error: 'Invalid project review request.' });
    }

    // Persist the review independently so an internship-linking failure cannot undo approval.
    const found = await pool.query('SELECT id,data FROM project_submissions WHERE id=$1 LIMIT 1', [id]);
    if (!found.rows.length) return res.status(404).json({ error: 'Project submission not found.' });
    const data = { ...(found.rows[0].data || {}), status, reviewedAt: new Date().toISOString(), reviewedByRole: req.userRole || 'admin' };
    let applicationId = Number(data.applicationId || 0);

    // Safely link legacy submissions only when email/reference resolves to exactly one application.
    if (!Number.isSafeInteger(applicationId) || applicationId < 1) {
      const email = String(data.email || data.studentEmail || '').trim().toLowerCase();
      const internshipRef = String(data.internshipId || data.referenceNo || data.applicationReference || '').trim().toLowerCase();
      let candidates = [];
      if (email) {
        const matchByEmail = await pool.query(`SELECT id FROM internships WHERE lower(COALESCE(data->>'email',data->>'studentEmail',''))=$1`, [email]);
        candidates = matchByEmail.rows;
      }
      if (candidates.length !== 1 && internshipRef) {
        const matchByRef = await pool.query(`SELECT id FROM internships WHERE lower(COALESCE(data->>'internshipId',data->>'referenceNo',data->>'applicationReference',''))=$1`, [internshipRef]);
        candidates = matchByRef.rows;
      }
      if (candidates.length === 1) applicationId = Number(candidates[0].id);
      else applicationId = 0;
    }
    if (applicationId > 0) data.applicationId = applicationId;

    const saved = await pool.query('UPDATE project_submissions SET data=$1::jsonb WHERE id=$2 RETURNING id', [JSON.stringify(data), id]);
    if (!saved.rowCount) return res.status(404).json({ error: 'Project submission not found.' });

    // Internship linking/eligibility is secondary: report/log its failure, but keep the review saved.
    let internshipUpdate = 'not-linked';
    if (applicationId > 0) {
      try {
        const appRow = await pool.query('SELECT id,data FROM internships WHERE id=$1 LIMIT 1', [applicationId]);
        if (appRow.rows.length) {
          const appData = appRow.rows[0].data || {};
          const approvedCount = await pool.query(`SELECT COUNT(*)::int AS total FROM project_submissions WHERE (data->>'applicationId')=$1 AND lower(COALESCE(data->>'status','submitted'))='approved'`, [String(applicationId)]);
          const projectApproved = Number(approvedCount.rows[0]?.total || 0) > 0;
          const attendance = appData.attendance || {};
          const completionEligible = Number(attendance.presentDays || 0) === 21 && projectApproved;
          await pool.query('UPDATE internships SET data=$1::jsonb WHERE id=$2', [JSON.stringify({...appData, projectSubmitted:true, projectApproved, completionEligible}), applicationId]);
          internshipUpdate = 'updated';
        } else internshipUpdate = 'application-not-found';
      } catch (linkError) {
        internshipUpdate = 'failed';
        console.error('Project review saved, but internship linkage update failed:', linkError);
      }
    }
    nsfClearAdminListCache();
    return res.json({ ok:true, id, status, applicationId: applicationId || null, internshipUpdate });
  } catch (error) {
    console.error('POST /api/projectSubmissions/:id/review failed:', error?.code || '', error?.message || error, error?.detail || '', error?.constraint || '');
    return res.status(500).json({ error: 'Project review could not be saved.', code: error?.code || null });
  }
});

app.delete('/api/projectSubmissions/:id', requireAdmin, async (req, res) => {
  try {
    await projectSubmissionTableReady;
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'Invalid project submission ID.' });
    const result = await pool.query('DELETE FROM project_submissions WHERE id = $1 RETURNING id', [id]);
    if (!result.rowCount) return res.status(404).json({ error: 'Project submission not found.' });
    nsfClearAdminListCache();
    return res.json({ ok: true });
  } catch (error) {
    console.error('DELETE /api/projectSubmissions:', error);
    return res.status(500).json({ error: 'Could not delete project submission.' });
  }
});


/* =========================================================
   ERROR HANDLER
   ========================================================= */

app.use(
  (
    err,
    req,
    res,
    next
  ) => {

    console.error(
      'SERVER ERROR:',
      err
    );


    if (
      res.headersSent
    ) {

      return next(err);

    }


    res.status(500).json({

      error:
        err.message ||
        'Internal server error'

    });

  }
);



/* =========================================================
   STUDENT SELF-SERVICE PORTAL
   Student accounts use scrypt password hashes; public QR
   profiles intentionally exclude Aadhaar and document files.
   ========================================================= */
const studentSessions = new Map();
const STUDENT_SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const studentAccountsTableReady = initializeTable(`
  CREATE TABLE IF NOT EXISTS internship_student_accounts (
    id BIGSERIAL PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL UNIQUE,
    password_salt TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    public_id TEXT NOT NULL UNIQUE,
    internship_id BIGINT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )
`, 'STUDENT ACCOUNTS');

function makeStudentToken(){ return crypto.randomBytes(32).toString('hex'); }
function makePublicStudentId(){ return crypto.randomBytes(16).toString('hex'); }
function studentAuth(req,res,next){
  const header=req.headers.authorization||'';
  const token=header.startsWith('Bearer ')?header.slice(7):'';
  const session=token&&studentSessions.get(token);
  if(!session||session.expiresAt<Date.now()){
    if(token) studentSessions.delete(token);
    return res.status(401).json({error:'Student login session expired. Please log in again.'});
  }
  req.studentAccountId=session.accountId;
  next();
}
function hashStudentPassword(password,salt){
  return new Promise((resolve,reject)=>crypto.scrypt(password,salt,64,(err,derived)=>err?reject(err):resolve(derived.toString('hex'))));
}
function studentPublicUrl(publicId){
  const base=(process.env.STUDENT_PORTAL_URL||'https://nishasevafoundation.org/student-portal.html').replace(/\/$/,'');
  return `${base}?profile=${encodeURIComponent(publicId)}`;
}
async function getStudentAccount(accountId){
  const result=await pool.query('SELECT id, username, email, public_id, internship_id, created_at FROM internship_student_accounts WHERE id=$1 LIMIT 1',[accountId]);
  return result.rows[0]||null;
}
async function getStudentApplication(account){
  if(!account || !account.internship_id) return null;
  await internshipTableReady;
  const result=await pool.query('SELECT id, data, created_at FROM internships WHERE id=$1 LIMIT 1',[account.internship_id]);
  if(!result.rows.length) return null;
  return {id:result.rows[0].id,submittedAt:result.rows[0].created_at,...(result.rows[0].data||{})};
}

const studentProjectSubmissionTableReady = projectSubmissionTableReady;
app.get('/api/student/projects', studentAuth, async (req, res) => {
  try {
    await Promise.all([studentAccountsTableReady, studentProjectSubmissionTableReady]);
    const account = await getStudentAccount(req.studentAccountId);
    if (!account) return res.status(404).json({ error: 'Student account नहीं मिला।' });
    // Each submission carries its (up to 20 MB) file inside data. Filtering the real table
    // would read every file; the side table holds the same rows WITHOUT the file contents.
    const useSide = !!(global.nsfSidecar && global.nsfSidecar.project);
    const result = await pool.query(
      useSide
        ? `SELECT id, data, created_at
             FROM nsf_project_submission_list_cache
            WHERE (data->>'studentAccountId') = $1
            ORDER BY created_at DESC
            LIMIT 100`
        : `SELECT id,
                  jsonb_set(
                    data,
                    '{projectFile}',
                    COALESCE((data->'projectFile') - 'data', 'null'::jsonb),
                    true
                  ) AS data,
                  created_at
             FROM project_submissions
            WHERE (data->>'studentAccountId') = $1
            ORDER BY created_at DESC
            LIMIT 100`,
      [String(account.id)]
    );
    return res.json({ projects: result.rows.map(r => ({ id:r.id, ...(r.data || {}), submittedAt:r.created_at })) });
  } catch (error) {
    console.error('GET /api/student/projects:', error);
    return res.status(500).json({ error: 'Projects load नहीं हो सके।' });
  }
});
app.post('/api/student/projects', studentAuth, publicFormLimiter, async (req, res) => {
  try {
    await Promise.all([studentAccountsTableReady, internshipTableReady, studentProjectSubmissionTableReady]);
    const account = await getStudentAccount(req.studentAccountId);
    if (!account) return res.status(404).json({ error: 'Student account नहीं मिला।' });
    // Read only the few fields needed (the application row also holds photos and documents)
    const appResult = await pool.query(
      `SELECT id, jsonb_build_object(
                'studentName', data->'studentName', 'name', data->'name',
                'mobile', data->'mobile', 'phone', data->'phone',
                'collegeName', data->'collegeName', 'educationCollege', data->'educationCollege',
                'internshipId', data->'internshipId', 'attendance', data->'attendance') AS data
         FROM internships WHERE id=$1 LIMIT 1`, [account.internship_id]);
    if (!appResult.rows.length) return res.status(404).json({ error: 'Internship application नहीं मिला।' });
    const body = req.body || {};
    const title = String(body.title || '').trim().slice(0, 160);
    const description = String(body.description || '').trim().slice(0, 5000);
    const file = body.projectFile || {};
    const match = /^data:(application\/pdf|image\/(?:jpeg|jpg));base64,([A-Za-z0-9+/=\s]+)$/i.exec(String(file.data || ''));
    if (!title || !description || !match) return res.status(400).json({ error: 'Project title, description और PDF/JPG/JPEG file जरूरी हैं।' });
    const base64 = match[2].replace(/\s/g, '');
    const bytes = Math.floor(base64.length * 3 / 4) - (base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0);
    if (bytes > 20 * 1024 * 1024) return res.status(413).json({ error: 'Project file अधिकतम 20 MB हो सकती है।' });
    const appData = appResult.rows[0].data || {};
    const submission = {
      studentAccountId: String(account.id), applicationId: account.internship_id,
      studentName: appData.studentName || appData.name || account.username,
      email: account.email, phone: appData.mobile || appData.phone || '',
      college: appData.collegeName || appData.educationCollege || '',
      internshipId: appData.internshipId || `NSF-INT-${account.internship_id}`,
      title, description, projectFile: {
        name: String(file.name || 'project-file').replace(/[^a-z0-9._ -]/gi, '_').slice(0, 180),
        type: match[1].toLowerCase(), data: String(file.data)
      },
      status: 'submitted', submittedAt: new Date().toISOString()
    };
    const saved = await pool.query('INSERT INTO project_submissions (data) VALUES ($1::jsonb) RETURNING id,created_at', [JSON.stringify(submission)]);
    const attendance = appData.attendance || {};
    const eligible = Number(attendance.presentDays || 0) >= 21;
    // merge only the three changed keys instead of re-sending the whole application row
    const patch = { projectSubmitted: true, projectSubmittedAt: saved.rows[0].created_at, completionEligible: eligible };
    await pool.query('UPDATE internships SET data = data || $1::jsonb WHERE id=$2', [JSON.stringify(patch), account.internship_id]);
    return res.status(201).json({ ok:true, id:saved.rows[0].id, completionEligible:eligible, message:'Project successfully submit हो गया।' });
  } catch (error) {
    console.error('POST /api/student/projects:', error);
    if (error?.type === 'entity.too.large') return res.status(413).json({ error:'Project file अधिकतम 20 MB हो सकती है।' });
    return res.status(500).json({ error:'Project submit नहीं हो सका।' });
  }
});

const passwordResetTableReady = initializeTable(`
  CREATE TABLE IF NOT EXISTS internship_password_resets (
    id BIGSERIAL PRIMARY KEY,
    email TEXT NOT NULL,
    otp_hash TEXT NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    used BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )
`, 'PASSWORD RESET');
const resetRequestLimiter = new Map();
function makeOtpHash(otp, salt) { return crypto.createHash('sha256').update(`${salt}:${otp}`).digest('hex'); }
function getMailTransport() {
  const port = Number(process.env.SMTP_PORT || 465);
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.hostinger.com',
    port,
    secure: String(process.env.SMTP_SECURE || (port === 465 ? 'true' : 'false')).toLowerCase() === 'true',
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000
  });
}
app.post('/api/student/forgot-password', authLimiter, async (req,res) => {
  const email = String((req.body||{}).email||'').trim().toLowerCase();
  const generic = {ok:true,message:'यदि यह ईमेल Student Portal अकाउंट से जुड़ा है, तो OTP भेज दिया गया है।'};
  if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(200).json(generic);
  const now = Date.now();
  const last = resetRequestLimiter.get(email) || 0;
  if (now - last < 60 * 1000) return res.status(200).json(generic);
  resetRequestLimiter.set(email, now);
  try {
    await Promise.all([studentAccountsTableReady,passwordResetTableReady]);
    const account = await pool.query('SELECT id FROM internship_student_accounts WHERE lower(email)=lower($1) LIMIT 1',[email]);
    if (!account.rows.length) return res.status(200).json(generic);
    if (!process.env.SMTP_USER || !process.env.SMTP_PASS) throw new Error('SMTP credentials are not configured');
    const otp = String(crypto.randomInt(100000,1000000));
    const salt = crypto.randomBytes(16).toString('hex');
    const otpHash = makeOtpHash(otp,salt);
    await pool.query('UPDATE internship_password_resets SET used=TRUE WHERE lower(email)=lower($1) AND used=FALSE',[email]);
    await pool.query('INSERT INTO internship_password_resets (email,otp_hash,expires_at,attempts,used) VALUES ($1,$2,$3,0,FALSE)',[email,`${salt}:${otpHash}`,new Date(Date.now()+10*60*1000)]);
    const transport = getMailTransport();
    /* Answer the student at once; the mail goes out in the background (SMTP can take 3-6 s).
       Sending failures are written to the log instead of making the student wait. */
    res.status(200).json(generic);
    transport.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: email,
      subject: 'Nisha Seva Foundation Student Portal — Password Reset OTP',
      text: `Your password reset OTP is ${otp}. It expires in 10 minutes. If you did not request this, ignore this email.`,
      html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:24px;border:1px solid #dfe8e2;border-radius:16px"><h2 style="color:#0f5132">Nisha Seva Foundation</h2><p>Your Student Portal password reset code is:</p><p style="font-size:32px;font-weight:bold;letter-spacing:8px">${otp}</p><p>This code expires in 10 minutes. Never share it with anyone.</p></div>`
    }).catch((mailError) => { console.error('STUDENT FORGOT PASSWORD MAIL ERROR:', mailError.message); });
    return;
  } catch(error) {
    console.error('STUDENT FORGOT PASSWORD ERROR:',error.message);
    if (!res.headersSent) return res.status(200).json(generic);
    return;
  }
});
app.post('/api/student/reset-password', authLimiter, async (req,res) => {
  try {
    await Promise.all([studentAccountsTableReady,passwordResetTableReady]);
    const body=req.body||{};
    const email=String(body.email||'').trim().toLowerCase();
    const otp=String(body.otp||'').trim();
    const newPassword=String(body.newPassword||'');
    if (!/^\S+@\S+\.\S+$/.test(email) || !/^\d{6}$/.test(otp)) return res.status(400).json({error:'ईमेल और 6 अंकों का OTP सही भरें।'});
    if (newPassword.length<10) return res.status(400).json({error:'नया पासवर्ड कम से कम 10 characters का होना चाहिए।'});
    const result=await pool.query('SELECT * FROM internship_password_resets WHERE lower(email)=lower($1) AND used=FALSE AND expires_at>NOW() ORDER BY created_at DESC LIMIT 1',[email]);
    if (!result.rows.length) return res.status(400).json({error:'OTP गलत है या उसकी समय-सीमा समाप्त हो गई है। नया OTP लें।'});
    const reset=result.rows[0];
    if (reset.attempts>=5) return res.status(429).json({error:'बहुत अधिक प्रयास हुए। नया OTP लें।'});
    const [salt,storedHash]=String(reset.otp_hash).split(':');
    const incomingHash=makeOtpHash(otp,salt);
    if (incomingHash!==storedHash) {
      await pool.query('UPDATE internship_password_resets SET attempts=attempts+1 WHERE id=$1',[reset.id]);
      return res.status(400).json({error:'OTP गलत है।'});
    }
    const saltNew=crypto.randomBytes(16).toString('hex');
    const passwordHash=await hashStudentPassword(newPassword,saltNew);
    await pool.query('UPDATE internship_student_accounts SET password_salt=$1,password_hash=$2,updated_at=NOW() WHERE lower(email)=lower($3)',[saltNew,passwordHash,email]);
    await pool.query('UPDATE internship_password_resets SET used=TRUE WHERE id=$1',[reset.id]);
    for (const [token,session] of studentSessions.entries()) {
      if (session.accountId) {
        const acc=await pool.query('SELECT email FROM internship_student_accounts WHERE id=$1',[session.accountId]);
        if (acc.rows[0] && String(acc.rows[0].email).toLowerCase()===email) studentSessions.delete(token);
      }
    }
    return res.json({ok:true,message:'पासवर्ड बदल गया है। अब नए पासवर्ड से Login करें।'});
  } catch(error) {
    console.error('STUDENT RESET PASSWORD ERROR:',error);
    return res.status(500).json({error:'पासवर्ड रीसेट नहीं हो सका।'});
  }
});

app.post('/api/student/signup', authLimiter, async (req,res)=>{
  try {
    await Promise.all([studentAccountsTableReady, internshipTableReady]);
    const body = req.body || {};
    const username = String(body.username || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const referenceNo = String(body.referenceNo || body.refNo || '').trim().toUpperCase();
    if (!/^[a-zA-Z0-9_.-]{4,32}$/.test(username)) return res.status(400).json({error:'Username 4–32 characters का रखें; letters, numbers, dot, underscore या hyphen इस्तेमाल करें।'});
    if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({error:'Valid email address भरें।'});
    if (password.length < 10) return res.status(400).json({error:'Password कम से कम 10 characters का होना चाहिए।'});
    if (!/^NSF-INT-\d+$/.test(referenceNo)) return res.status(400).json({error:'अपने Internship Application का सही Reference Number भरें।'});
    const appId = Number(referenceNo.replace('NSF-INT-',''));
    const appResult = await pool.query('SELECT id,data,created_at FROM internships WHERE id=$1 LIMIT 1',[appId]);
    if (!appResult.rows.length) return res.status(403).json({error:'इस Reference Number से Internship Application नहीं मिला।'});
    const appRow = appResult.rows[0];
    const appData = appRow.data || {};
    const applicationEmail = String(appData.email || '').trim().toLowerCase();
    const savedReference = String(appData.referenceNo || appData.applicationReference || '').toUpperCase();
    if (applicationEmail !== email || (savedReference && savedReference !== referenceNo)) {
      return res.status(403).json({error:'Reference Number और आवेदन में दर्ज ईमेल का मिलान नहीं हुआ।'});
    }
    if (!savedReference) {
      appData.referenceNo = referenceNo;
      appData.applicationReference = referenceNo;
      await pool.query('UPDATE internships SET data=$1::jsonb WHERE id=$2',[JSON.stringify(appData),appRow.id]);
    }
    const exists = await pool.query('SELECT id FROM internship_student_accounts WHERE internship_id=$1 OR lower(email)=lower($2) LIMIT 1',[appRow.id,email]);
    if (exists.rows.length) return res.status(409).json({error:'इस आवेदन के लिए अकाउंट पहले से बना है। Login या Forgot Password इस्तेमाल करें।'});
    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = await hashStudentPassword(password,salt);
    const publicId = makePublicStudentId();
    const accountResult = await pool.query(
      'INSERT INTO internship_student_accounts (username,email,password_salt,password_hash,public_id,internship_id) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id,username,email,public_id,internship_id,created_at',
      [username,email,salt,passwordHash,publicId,appRow.id]
    );
    const account = accountResult.rows[0];
    const token = makeStudentToken();
    studentSessions.set(token,{accountId:account.id,expiresAt:Date.now()+STUDENT_SESSION_TTL_MS});
    return res.status(201).json({ok:true,token,student:{id:account.id,username:account.username,email:account.email,publicId:account.public_id,uniqueUrl:studentPublicUrl(account.public_id),application:{id:appRow.id,...appData,submittedAt:appRow.created_at}}});
  } catch(error) {
    if (error.code === '23505') return res.status(409).json({error:'Username, email या internship application के लिए अकाउंट पहले से registered है।'});
    console.error('STUDENT SIGNUP ERROR:',error);
    return res.status(500).json({error:'Student account नहीं बन सका। कृपया बाद में प्रयास करें।'});
  }
});

app.post('/api/student/login', authLimiter, async (req,res)=>{
  try{
    await studentAccountsTableReady;
    const usernameOrEmail=String((req.body||{}).username||'').trim();
    const password=String((req.body||{}).password||'');
    const result=await pool.query('SELECT * FROM internship_student_accounts WHERE lower(username)=lower($1) OR lower(email)=lower($1) LIMIT 1',[usernameOrEmail]);
    if(!result.rows.length) return res.status(401).json({error:'Username/Email या password गलत है।'});
    const row=result.rows[0];
    const hash=await hashStudentPassword(password,row.password_salt);
    const a=Buffer.from(hash,'hex'),b=Buffer.from(row.password_hash,'hex');
    if(a.length!==b.length||!crypto.timingSafeEqual(a,b)) return res.status(401).json({error:'Username/Email या password गलत है।'});
    const token=makeStudentToken();
    studentSessions.set(token,{accountId:row.id,expiresAt:Date.now()+STUDENT_SESSION_TTL_MS});
    const account={id:row.id,username:row.username,email:row.email,public_id:row.public_id,internship_id:row.internship_id,created_at:row.created_at};
    const application=await getStudentApplication(account);
    return res.json({ok:true,token,student:{id:row.id,username:row.username,email:row.email,publicId:row.public_id,uniqueUrl:studentPublicUrl(row.public_id),application}});
  }catch(error){console.error('STUDENT LOGIN ERROR:',error);return res.status(500).json({error:'Student login नहीं हो सका।'});}
});

app.get('/api/student/me',studentAuth,async(req,res)=>{
  try{await studentAccountsTableReady;const account=await getStudentAccount(req.studentAccountId);if(!account)return res.status(404).json({error:'Student account नहीं मिला।'});const application=await getStudentApplication(account);res.json({student:{id:account.id,username:account.username,email:account.email,publicId:account.public_id,uniqueUrl:studentPublicUrl(account.public_id)},application});}
  catch(error){console.error('STUDENT ME ERROR:',error);res.status(500).json({error:'Student dashboard data load नहीं हो सका।'});}
});

app.put('/api/student/application',studentAuth,async(req,res)=>{
  try{
    await Promise.all([studentAccountsTableReady,internshipTableReady]);
    const account=await getStudentAccount(req.studentAccountId);
    if(!account)return res.status(404).json({error:'Student account नहीं मिला।'});
    const old=await getStudentApplication(account);
    const incoming=req.body&&req.body.application&&typeof req.body.application==='object'?req.body.application:{};
    const protectedKeys=['id','status','internshipId','approvedAt','issuedAt','rejectedAt','revokedAt','publicProfileId','studentAccount'];
    const merged={...(old||{}),...incoming};
    protectedKeys.forEach(k=>{if(old&&old[k]!==undefined)merged[k]=old[k];});
    merged.studentName=String(merged.studentName||merged.name||'').trim();
    merged.email=account.email;
    merged.studentAccount=true;
    await pool.query('UPDATE internships SET data=$1::jsonb WHERE id=$2',[JSON.stringify(merged),account.internship_id]);
    await pool.query('UPDATE internship_student_accounts SET updated_at=NOW() WHERE id=$1',[account.id]);
    const updated=await getStudentApplication(account);
    res.json({ok:true,application:updated});
  }catch(error){console.error('STUDENT APPLICATION UPDATE ERROR:',error);res.status(500).json({error:'Application update नहीं हो सकी।'});}
});

app.post('/api/student/logout',studentAuth,(req,res)=>{
  const token=(req.headers.authorization||'').slice(7);studentSessions.delete(token);res.json({ok:true});
});

// Authenticated coordinator/admin list for generating QR codes in the coordinator panel.
// Sensitive documents, phone and address are deliberately excluded from this response.
app.get('/api/student/accounts', requireAdmin, async (req, res) => {
  try {
    await Promise.all([studentAccountsTableReady, internshipTableReady]);
    const result = await pool.query(`
      SELECT a.id, a.username, a.email, a.public_id, a.internship_id, a.created_at,
             i.data AS application_data, i.created_at AS application_created_at
      FROM internship_student_accounts a
      LEFT JOIN internships i ON i.id = a.internship_id
      ORDER BY a.created_at DESC
    `);
    const students = result.rows.map(row => {
      const d = row.application_data || {};
      return {
        id: row.id,
        username: row.username,
        email: row.email,
        studentName: d.studentName || d.name || row.username,
        status: d.status || 'pending',
        internshipId: d.internshipId || null,
        applicationId: row.internship_id,
        college: d.collegeName || d.educationCollege || null,
        programme: d.className || d.programme || 'Student Internship',
        createdAt: row.created_at,
        uniqueUrl: studentPublicUrl(row.public_id)
      };
    });
    res.set('Cache-Control', 'no-store');
    return res.json({ students });
  } catch (error) {
    console.error('STUDENT ACCOUNTS LIST ERROR:', error);
    return res.status(500).json({ error: 'Student accounts list load नहीं हो सकी।' });
  }
});

// QR destination: a limited public verification/profile page. Never expose Aadhaar or uploaded documents here.
app.get('/api/student/public/:publicId',async(req,res)=>{
  try{
    await studentAccountsTableReady;
    const result=await pool.query('SELECT a.username,a.public_id,a.internship_id,i.data,i.created_at FROM internship_student_accounts a LEFT JOIN internships i ON i.id=a.internship_id WHERE a.public_id=$1 LIMIT 1',[String(req.params.publicId||'')]);
    if(!result.rows.length)return res.status(404).json({error:'Student profile not found'});
    const row=result.rows[0],d=row.data||{};
    const safe={studentName:d.studentName||d.name||row.username,internshipId:d.internshipId||null,status:d.status||'pending',programme:d.className||d.programme||'Student Internship',college:d.collegeName||d.educationCollege||null,university:d.university||null,applicationDate:d.applicationDate||row.created_at,profileUrl:studentPublicUrl(row.public_id)};
    res.set('Cache-Control','no-store');res.json({profile:safe});
  }catch(error){console.error('STUDENT PUBLIC PROFILE ERROR:',error);res.status(500).json({error:'Student profile load नहीं हो सकी।'});}
});


/* =========================================================
   CASHFREE DONATION + RECEIPT + SMS
   Configure Cashfree and MSG91 values in Render Environment.
   ========================================================= */
const CASHFREE_APP_ID = process.env.CASHFREE_APP_ID || '';
const CASHFREE_SECRET_KEY = process.env.CASHFREE_SECRET_KEY || '';
const CASHFREE_MODE = (process.env.CASHFREE_MODE || 'sandbox').toLowerCase();
const CASHFREE_API_VERSION = process.env.CASHFREE_API_VERSION || '2025-01-01';
const DONATION_SITE_URL = (process.env.DONATION_SITE_URL || 'https://nishasevafoundation.org').replace(/\/$/, '');
const MSG91_AUTH_KEY = process.env.MSG91_AUTH_KEY || '';
const MSG91_TEMPLATE_ID = process.env.MSG91_TEMPLATE_ID || '';
const MSG91_SENDER_ID = process.env.MSG91_SENDER_ID || '';
const CASHFREE_BASE = CASHFREE_MODE === 'production' ? 'https://api.cashfree.com/pg' : 'https://sandbox.cashfree.com/pg';
console.log(`[Cashfree] mode=${CASHFREE_MODE}; clientIdConfigured=${Boolean(CASHFREE_APP_ID)}; clientSecretConfigured=${Boolean(CASHFREE_SECRET_KEY)}`);

const donationsTableReady = initializeTable(`CREATE TABLE IF NOT EXISTS donations (
 id BIGSERIAL PRIMARY KEY, order_id VARCHAR(80) UNIQUE NOT NULL, receipt_no VARCHAR(80) UNIQUE NOT NULL,
 donor_name VARCHAR(120) NOT NULL, donor_phone VARCHAR(20) NOT NULL, donor_email VARCHAR(180), amount NUMERIC(12,2) NOT NULL,
 currency VARCHAR(3) NOT NULL DEFAULT 'INR', payment_status VARCHAR(20) NOT NULL DEFAULT 'PENDING', cf_payment_id VARCHAR(100),
 payment_time TIMESTAMPTZ, sms_status VARCHAR(30) NOT NULL DEFAULT 'NOT_SENT', sms_error TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
)`, 'DONATIONS');


/* ---------------------------------------------------------
   PUBLIC LIVE IMPACT STATISTICS
   Counts are calculated from saved records; no demo numbers.
   --------------------------------------------------------- */
app.get('/api/public-impact-stats', async (req, res) => {
  try {
    const payload = await global.nsfMemo('publicImpactStats', 45000, async () => {
    await Promise.all([internshipTableReady, donationsTableReady]);
    const [volunteerCount, studentCount, donationTotal, state] = await Promise.all([
      pool.query('SELECT COUNT(*)::int AS total FROM volunteers'),
      pool.query('SELECT COUNT(*)::int AS total FROM internships'),
      pool.query("SELECT COALESCE(SUM(amount),0)::numeric(14,2) AS total FROM donations WHERE payment_status='PAID'"),
      readDB()
    ]);
    const events = Array.isArray(state.events) ? state.events : [];
    const missions = Array.isArray(state.missions) ? state.missions : [];
    const camps = events.filter(event => {
      const label = [event.title, event.name, event.category, event.type, event.description]
        .filter(Boolean).join(' ').toLowerCase();
      return /\b(camp|health camp|eye camp|medical camp|blood camp)\b/.test(label);
    }).length;
    return {
      volunteers: Number(volunteerCount.rows[0]?.total || 0),
      students: Number(studentCount.rows[0]?.total || 0),
      donations: Number(donationTotal.rows[0]?.total || 0),
      camps,
      missions: missions.length,
      events: events.length,
      updatedAt: new Date().toISOString()
    };
    });
    res.set('Cache-Control', 'public, max-age=30');
    return res.json(payload);
  } catch (error) {
    console.error('PUBLIC IMPACT STATS ERROR:', error);
    return res.status(503).json({ error: 'Live impact statistics are temporarily unavailable.' });
  }
});

async function cashfreeRequest(url, options={}) {
  if (!CASHFREE_APP_ID || !CASHFREE_SECRET_KEY) throw new Error('Cashfree API credentials are not configured in Hostinger Environment.');
  const response = await fetch(url, { ...options, headers: { 'x-client-id': CASHFREE_APP_ID, 'x-client-secret': CASHFREE_SECRET_KEY, 'x-api-version': CASHFREE_API_VERSION, 'accept':'application/json', 'content-type':'application/json', ...(options.headers||{}) } });
  const data = await response.json().catch(()=>({}));
  if (!response.ok) { console.error('CASHFREE API ERROR', response.status, data); throw new Error(data.message || 'Cashfree API request failed'); }
  return data;
}
function safeText(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function receiptUrl(orderId){return `${PUBLIC_BASE_URL}/api/donations/receipt/${encodeURIComponent(orderId)}`;}
async function sendDonationSms(row){
  if(!MSG91_AUTH_KEY || !MSG91_TEMPLATE_ID){await pool.query("UPDATE donations SET sms_status='NOT_CONFIGURED',sms_error='MSG91 credentials/template not configured',updated_at=NOW() WHERE order_id=$1",[row.order_id]);return;}
  const mobile = String(row.donor_phone).replace(/\D/g,'');
  const payload={template_id:MSG91_TEMPLATE_ID,short_url:'1',recipients:[{mobiles:'91'+mobile,VAR1:row.donor_name,VAR2:String(row.amount),VAR3:row.receipt_no,VAR4:receiptUrl(row.order_id)}]};
  try{
    const resp=await fetch('https://control.msg91.com/api/v5/flow/',{method:'POST',headers:{authkey:MSG91_AUTH_KEY,'content-type':'application/json',accept:'application/json'},body:JSON.stringify(payload)});
    const data=await resp.json().catch(()=>({}));
    if(!resp.ok) throw new Error(data.message||JSON.stringify(data));
    await pool.query("UPDATE donations SET sms_status='SENT_REQUESTED',sms_error=NULL,updated_at=NOW() WHERE order_id=$1",[row.order_id]);
  }catch(e){console.error('DONATION SMS ERROR',e);await pool.query("UPDATE donations SET sms_status='FAILED',sms_error=$2,updated_at=NOW() WHERE order_id=$1",[row.order_id,String(e.message||e).slice(0,1000)]);}
}
async function finalizeDonation(orderId, paymentInfo={}){
  await donationsTableReady;
  const found=await pool.query('SELECT * FROM donations WHERE order_id=$1 LIMIT 1',[orderId]);
  if(!found.rows.length) return null;
  const old=found.rows[0];
  if(old.payment_status==='PAID') return old; // idempotent: never send duplicate SMS

  // Never mark a donation paid from a browser redirect or an unverified webhook alone.
  // Confirm the order directly with Cashfree and compare its amount/currency with our DB.
  const order=await cashfreeRequest(`${CASHFREE_BASE}/orders/${encodeURIComponent(orderId)}`,{method:'GET'});
  const expectedAmount=Math.round(Number(old.amount)*100);
  const cashfreeAmount=Math.round(Number(order.order_amount)*100);
  if(order.order_status!=='PAID' || order.order_currency!=='INR' || !Number.isFinite(cashfreeAmount) || cashfreeAmount!==expectedAmount){
    throw new Error('Cashfree order is not PAID or its amount/currency does not match the donation record.');
  }
  const payment=paymentInfo.payment || paymentInfo;
  if(payment.payment_status && payment.payment_status!=='SUCCESS') throw new Error('Cashfree payment is not successful.');
  if(payment.payment_amount!==undefined && Math.round(Number(payment.payment_amount)*100)!==expectedAmount) {
    throw new Error('Cashfree payment amount does not match the donation record.');
  }
  const paymentId=payment.cf_payment_id || paymentInfo.cf_payment_id || null;

  // Conditional update makes concurrent webhook + status checks idempotent.
  const result=await pool.query(
    "UPDATE donations SET payment_status='PAID',cf_payment_id=COALESCE($2,cf_payment_id),payment_time=COALESCE($3::timestamptz,NOW()),updated_at=NOW() WHERE order_id=$1 AND payment_status<>'PAID' RETURNING *",
    [orderId,paymentId,payment.payment_time||paymentInfo.payment_time||null]
  );
  if(!result.rows.length) {
    const latest=await pool.query('SELECT * FROM donations WHERE order_id=$1 LIMIT 1',[orderId]);
    return latest.rows[0] || null;
  }
  const row=result.rows[0];
  await sendDonationSms(row);
  if(global.nsfGrowth){ try{ await global.nsfGrowth.afterDonation(row); }catch(e){ console.error('GROWTH HOOK',e); } }
  const refreshed=await pool.query('SELECT * FROM donations WHERE order_id=$1',[orderId]);
  return refreshed.rows[0];
}

app.post('/api/donations/create-order', publicFormLimiter, async(req,res)=>{
 let createdOrderId=null;
 try{
  await donationsTableReady;
  if(!CASHFREE_APP_ID || !CASHFREE_SECRET_KEY) return res.status(503).json({error:'Cashfree credentials are not configured on the server.'});
  if(!['sandbox','production'].includes(CASHFREE_MODE)) return res.status(503).json({error:'CASHFREE_MODE must be sandbox or production.'});
  const name=String(req.body.name||'').trim().slice(0,120), phone=String(req.body.phone||'').replace(/\D/g,''), email=String(req.body.email||'').trim().slice(0,180), amount=Number(req.body.amount);
  if(name.length<2) return res.status(400).json({error:'Please enter donor name.'});
  if(!/^[6-9]\d{9}$/.test(phone)) return res.status(400).json({error:'Enter a valid 10-digit Indian mobile number.'});
  if(!Number.isFinite(amount)||amount<1||amount>1000000||Math.round(amount*100)!==amount*100) return res.status(400).json({error:'Enter a valid donation amount.'});
  if(email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({error:'Enter a valid email address or leave it blank.'});
  const orderId='NSFDON_'+Date.now()+'_'+crypto.randomBytes(4).toString('hex');
  createdOrderId=orderId;
  const receiptNo='NSF-'+new Date().getFullYear()+'-'+crypto.randomBytes(4).toString('hex').toUpperCase();
  const customerId='donor_'+crypto.randomBytes(8).toString('hex');
  await pool.query('INSERT INTO donations(order_id,receipt_no,donor_name,donor_phone,donor_email,amount) VALUES($1,$2,$3,$4,$5,$6)',[orderId,receiptNo,name,phone,email||null,amount]);
  try{
   const panIn=String(req.body.pan||'').trim().toUpperCase(), addrIn=String(req.body.address||'').trim().slice(0,250);
   const panOk=/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(panIn)?panIn:null;
   const wallIn=req.body.wall===true||req.body.wall==='true';
   if(panOk||addrIn||wallIn) await pool.query('UPDATE donations SET donor_pan=$2,donor_address=$3,show_on_wall=$4 WHERE order_id=$1',[orderId,panOk,addrIn||null,wallIn]);
   const fSlug=String(req.body.fundraiser||'').trim().slice(0,90);
   if(fSlug) await pool.query("UPDATE donations SET fundraiser_id=(SELECT id FROM nsf_fundraisers WHERE slug=$2 AND status='APPROVED') WHERE order_id=$1",[orderId,fSlug]);
  }catch(extraErr){ console.error('DONATION EXTRA FIELDS (non-fatal):',extraErr.message); }
  const created=await cashfreeRequest(`${CASHFREE_BASE}/orders`,{method:'POST',body:JSON.stringify({order_id:orderId,order_amount:amount,order_currency:'INR',customer_details:{customer_id:customerId,customer_name:name,customer_email:email||undefined,customer_phone:phone},order_meta:{return_url:`${DONATION_SITE_URL}/?order_id={order_id}#donate`,notify_url:`${PUBLIC_BASE_URL}/api/donations/webhook`},order_note:'Donation to Nisha Seva Foundation'})});
  res.json({ok:true,orderId,paymentSessionId:created.payment_session_id,mode:CASHFREE_MODE});
 }catch(e){
  console.error('CREATE DONATION ORDER ERROR:',e);
  if(createdOrderId) {
    try { await pool.query("UPDATE donations SET payment_status='FAILED',updated_at=NOW() WHERE order_id=$1 AND payment_status='PENDING'",[createdOrderId]); } catch(dbError) { console.error('DONATION ORDER CLEANUP ERROR:',dbError); }
  }
  res.status(502).json({error:'Could not create Cashfree order. Please try again.'});
 }
});

app.get('/api/donations/status/:orderId',async(req,res)=>{
 try{
  await donationsTableReady;
  const orderId=String(req.params.orderId||'').slice(0,80);
  if(!/^NSFDON_[A-Za-z0-9_]+$/.test(orderId)) return res.status(400).json({error:'Invalid donation order ID.'});
  const local=await pool.query('SELECT * FROM donations WHERE order_id=$1 LIMIT 1',[orderId]);
  if(!local.rows.length)return res.status(404).json({error:'Donation order not found.'});
  let row=local.rows[0];
  if(row.payment_status!=='PAID'){
   const order=await cashfreeRequest(`${CASHFREE_BASE}/orders/${encodeURIComponent(orderId)}`,{method:'GET'});
   if(order.order_status==='PAID'){
    const payments=await cashfreeRequest(`${CASHFREE_BASE}/orders/${encodeURIComponent(orderId)}/payments`,{method:'GET'});
    const paid=(Array.isArray(payments)?payments:[]).find(p=>p.payment_status==='SUCCESS');
    if(paid) row=await finalizeDonation(orderId,paid);
   } else if(['EXPIRED','TERMINATED'].includes(order.order_status)){
    await pool.query("UPDATE donations SET payment_status='FAILED',updated_at=NOW() WHERE order_id=$1 AND payment_status='PENDING'",[orderId]);
   }
  }
  row=(await pool.query('SELECT * FROM donations WHERE order_id=$1',[orderId])).rows[0];
  res.set('Cache-Control','no-store');res.json({orderId,status:row.payment_status,receiptNo:row.payment_status==='PAID'?row.receipt_no:null,receiptUrl:row.payment_status==='PAID'?receiptUrl(orderId):null});
 }catch(e){console.error('DONATION STATUS ERROR:',e);res.status(500).json({error:'Could not verify payment. Please try again shortly.'});}
});

app.post('/api/donations/webhook',async(req,res)=>{
 try{
  const signature=req.headers['x-webhook-signature'], timestamp=req.headers['x-webhook-timestamp'];
  if(!signature||!timestamp||!req.rawBody||!CASHFREE_SECRET_KEY)return res.status(400).send('Missing webhook signature data');
  const expected=crypto.createHmac('sha256',CASHFREE_SECRET_KEY).update(String(timestamp)+req.rawBody.toString('utf8')).digest('base64');
  const a=Buffer.from(String(signature)),b=Buffer.from(expected);
  if(a.length!==b.length||!crypto.timingSafeEqual(a,b))return res.status(401).send('Invalid webhook signature');
  const body=req.body||{}, type=body.type||'', orderId=body.data?.order?.order_id, payment=body.data?.payment||{};
  const isEventOrder = typeof orderId === 'string' && orderId.startsWith('NSFEVT_');
  if(orderId && (type==='PAYMENT_SUCCESS_WEBHOOK'||payment.payment_status==='SUCCESS')) { if(isEventOrder) await finalizeEventReg(orderId,payment); else await finalizeDonation(orderId,payment); }
  if(orderId && (type==='PAYMENT_FAILED_WEBHOOK'||payment.payment_status==='FAILED')) { if(isEventOrder) await pool.query("UPDATE event_registrations SET payment_status='FAILED',updated_at=NOW() WHERE order_id=$1 AND payment_status='PENDING'",[orderId]); else await pool.query("UPDATE donations SET payment_status='FAILED',updated_at=NOW() WHERE order_id=$1 AND payment_status='PENDING'",[orderId]); }
  return res.status(200).send('OK');
 }catch(e){console.error('DONATION WEBHOOK ERROR:',e);return res.status(500).send('Webhook processing failed');}
});

app.get('/api/donations/receipt/:orderId',async(req,res)=>{
 try{
  await donationsTableReady;
  const orderId=String(req.params.orderId||'').slice(0,80);
  if(!/^NSFDON_[A-Za-z0-9_]+$/.test(orderId)) return res.status(400).send('Invalid donation order ID.');
  const result=await pool.query('SELECT * FROM donations WHERE order_id=$1 AND payment_status=\'PAID\' LIMIT 1',[orderId]);
  if(!result.rows.length)return res.status(404).send('Verified donation receipt not available yet.');
  const d=result.rows[0];
  if(global.nsfGrowth){res.set('Cache-Control','no-store');return res.type('html').send(global.nsfGrowth.renderReceipt(d));}
  res.set('Cache-Control','no-store');res.type('html').send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Donation Receipt ${safeText(d.receipt_no)}</title><style>body{font-family:Arial,sans-serif;background:#eef4f0;padding:20px;color:#173a2d}.receipt{max-width:720px;margin:20px auto;background:white;border:2px solid #16835c;border-radius:18px;padding:34px;box-shadow:0 12px 35px #163a2d1a}.brand{text-align:center;color:#08764f}.rule{border:0;border-top:1px solid #d8e5dd;margin:24px 0}.row{display:flex;justify-content:space-between;gap:20px;padding:10px 0;border-bottom:1px solid #edf1ee}.label{color:#617168}.thanks{text-align:center;line-height:1.6;color:#365449}.actions{text-align:center;margin:18px}.actions button{padding:12px 20px;background:#08764f;color:#fff;border:0;border-radius:8px;font-weight:bold;cursor:pointer}@media print{body{background:white;padding:0}.receipt{box-shadow:none;margin:0 auto;border-radius:0}.actions{display:none}}</style></head><body><main class="receipt"><header class="brand"><h1>NISHA SEVA FOUNDATION</h1><h2>DONATION RECEIPT</h2><p>Thank you for supporting our community work</p></header><hr class="rule"><div class="row"><span class="label">Receipt Number</span><strong>${safeText(d.receipt_no)}</strong></div><div class="row"><span class="label">Donor Name</span><strong>${safeText(d.donor_name)}</strong></div><div class="row"><span class="label">Donation Amount</span><strong>₹${Number(d.amount).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})}</strong></div><div class="row"><span class="label">Payment Status</span><strong>SUCCESSFUL</strong></div><div class="row"><span class="label">Payment Date</span><strong>${safeText(new Date(d.payment_time||d.updated_at).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'}))}</strong></div><div class="row"><span class="label">Cashfree Order ID</span><strong>${safeText(d.order_id)}</strong></div><hr class="rule"><p class="thanks">We sincerely thank you for your generous contribution to Nisha Seva Foundation. Your support helps us continue our social service initiatives.<br><strong>With gratitude, Nisha Seva Foundation</strong></p><div class="actions"><button onclick="window.print()">Download / Print Receipt (Save as PDF)</button></div></main></body></html>`);
 }catch(e){console.error('DONATION RECEIPT ERROR:',e);res.status(500).send('Receipt could not be generated.');}
});

app.get('/api/admin/donations',requireAdmin,async(req,res)=>{
 try{await donationsTableReady;const r=await pool.query('SELECT order_id,receipt_no,donor_name,donor_phone,donor_email,amount,currency,payment_status,payment_time,sms_status,sms_error,created_at FROM donations ORDER BY created_at DESC LIMIT 500');res.json({donations:r.rows});}
 catch(e){console.error('ADMIN DONATIONS ERROR:',e);res.status(500).json({error:'Could not load donation records.'});}
});

/* Monthly giving, transparency, donor dashboard, WhatsApp notices, premium 80G receipt, AKM-SM summary */
/* Website Settings Engine (additive; separate file, fails safe) */
try {
  require('./nsf-settings-routes')({
    app, pool, requireAdmin,
    getMailTransport: () => getMailTransport(),
    healthInfo: () => ({
      cashfree: { configured: !!(process.env.CASHFREE_APP_ID && process.env.CASHFREE_SECRET_KEY), mode: String(process.env.CASHFREE_MODE || 'sandbox').toLowerCase() },
      smtp: { configured: !!(process.env.SMTP_USER && process.env.SMTP_PASS) },
      whatsapp: { configured: !!(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_ID) },
      supabase: { configured: !!(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) },
      cors: { configured: !!process.env.ALLOWED_ORIGINS },
      publicBaseUrl: { configured: !!process.env.PUBLIC_BASE_URL }
    })
  });
}
catch (settingsInitError) { console.error('nsf-settings-routes failed to load:', settingsInitError); }

/* Security: admin 2-step verification + database backup / restore (additive, fails safe) */
try {
  require('./nsf-security-routes')({
    app, pool, requireAdmin, authLimiter, sessions, SESSION_TTL_MS,
    ADMIN_USERNAME, ADMIN_PASSWORD,
    afterRestore: () => { try { nsfClearAdminListCache(); } catch (_) {} try { if (global.nsfPanels && global.nsfPanels.refresh) global.nsfPanels.refresh().catch(() => {}); } catch (_) {} }
  });
}
catch (securityInitError) { console.error('nsf-security-routes failed to load:', securityInitError); }

require('./nsf-growth-routes')({
  getCommunityReady: () => communityRequestsTableReady,
  app, pool, requireAdmin, publicFormLimiter, cashfreeRequest, CASHFREE_BASE, CASHFREE_MODE,
  PUBLIC_BASE_URL, DONATION_SITE_URL, donationsTableReady
});

/* =========================================================
   EVENT REGISTRATION + PAYMENT (Cashfree) + WHATSAPP CONFIRMATION
   Event fields used (from the Events collection): id, title, date (YYYY-MM-DD), time,
   location, image, fee (rupees per person; empty/0 = free), capacity (optional),
   registrationOpen (optional; false/no closes registration).
   WhatsApp: set WHATSAPP_TOKEN, WHATSAPP_PHONE_ID and WHATSAPP_EVENT_TEMPLATE in Hostinger.
   ========================================================= */
const WHATSAPP_TOKEN = process.env.WHATSAPP_TOKEN || '';
const WHATSAPP_PHONE_ID = process.env.WHATSAPP_PHONE_ID || '';
const WHATSAPP_EVENT_TEMPLATE = process.env.WHATSAPP_EVENT_TEMPLATE || '';
const WHATSAPP_TEMPLATE_LANG = process.env.WHATSAPP_TEMPLATE_LANG || 'en';

const eventRegTableReady = initializeTable(`CREATE TABLE IF NOT EXISTS event_registrations (
 id BIGSERIAL PRIMARY KEY, reg_no VARCHAR(40) UNIQUE NOT NULL, order_id VARCHAR(80) UNIQUE,
 event_id VARCHAR(40), event_title VARCHAR(200) NOT NULL, event_date VARCHAR(40), event_time VARCHAR(40), event_place VARCHAR(200),
 name VARCHAR(120) NOT NULL, phone VARCHAR(20) NOT NULL, email VARCHAR(180), city VARCHAR(100), attendees INT NOT NULL DEFAULT 1,
 amount NUMERIC(12,2) NOT NULL DEFAULT 0, payment_status VARCHAR(20) NOT NULL DEFAULT 'FREE', cf_payment_id VARCHAR(100), payment_time TIMESTAMPTZ,
 wa_status VARCHAR(30) NOT NULL DEFAULT 'NOT_SENT', wa_error TEXT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
)`, 'EVENT REGISTRATIONS');

function eventFeeOf(ev) {
  const raw = ev && (ev.fee ?? ev.price ?? ev.registrationFee ?? ev.amount);
  if (raw === undefined || raw === null || raw === '') return 0;
  const n = Number(String(raw).replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0;
}
function eventRegClosedReason(ev) {
  if (!ev) return '';
  const flag = String(ev.registrationOpen ?? '').trim().toLowerCase();
  if (['false', 'no', 'closed', '0'].includes(flag)) return 'इस event की registration बंद है।';
  const d = String(ev.date || ev.eventDate || '').slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(d)) {
    const todayIST = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
    if (d < todayIST) return 'यह event हो चुका है, registration बंद है।';
  }
  return '';
}
function eventReceiptUrl(regNo) { return `${PUBLIC_BASE_URL}/api/event-registrations/receipt/${encodeURIComponent(regNo)}`; }
function eventRegPublic(row) {
  return {
    regNo: row.reg_no, status: row.payment_status, eventTitle: row.event_title, eventDate: row.event_date,
    name: row.name, attendees: row.attendees, amount: Number(row.amount),
    receiptUrl: ['PAID', 'FREE'].includes(row.payment_status) ? eventReceiptUrl(row.reg_no) : null,
    whatsapp: Boolean(WHATSAPP_TOKEN && WHATSAPP_PHONE_ID && WHATSAPP_EVENT_TEMPLATE)
  };
}
async function sendEventWhatsApp(row) {
  try {
    if (!WHATSAPP_TOKEN || !WHATSAPP_PHONE_ID || !WHATSAPP_EVENT_TEMPLATE) {
      await pool.query("UPDATE event_registrations SET wa_status='NOT_CONFIGURED',wa_error='WhatsApp API credentials/template not configured',updated_at=NOW() WHERE reg_no=$1", [row.reg_no]);
      return;
    }
    const payload = {
      messaging_product: 'whatsapp', to: '91' + String(row.phone).replace(/\D/g, '').slice(-10), type: 'template',
      template: {
        name: WHATSAPP_EVENT_TEMPLATE, language: { code: WHATSAPP_TEMPLATE_LANG },
        components: [{ type: 'body', parameters: [row.name, row.event_title, row.reg_no, eventReceiptUrl(row.reg_no)].map(t => ({ type: 'text', text: String(t).replace(/[\r\n\t]+/g, ' ').slice(0, 200) })) }]
      }
    };
    const resp = await fetch(`https://graph.facebook.com/v20.0/${encodeURIComponent(WHATSAPP_PHONE_ID)}/messages`, {
      method: 'POST', headers: { Authorization: 'Bearer ' + WHATSAPP_TOKEN, 'content-type': 'application/json' }, body: JSON.stringify(payload)
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) throw new Error(data?.error?.message || JSON.stringify(data));
    await pool.query("UPDATE event_registrations SET wa_status='SENT_REQUESTED',wa_error=NULL,updated_at=NOW() WHERE reg_no=$1", [row.reg_no]);
  } catch (e) {
    console.error('EVENT WHATSAPP ERROR', e);
    try { await pool.query("UPDATE event_registrations SET wa_status='FAILED',wa_error=$2,updated_at=NOW() WHERE reg_no=$1", [row.reg_no, String(e.message || e).slice(0, 1000)]); } catch (_) {}
  }
}
async function finalizeEventReg(orderId, paymentInfo = {}) {
  await eventRegTableReady;
  const found = await pool.query('SELECT * FROM event_registrations WHERE order_id=$1 LIMIT 1', [orderId]);
  if (!found.rows.length) return null;
  const old = found.rows[0];
  if (old.payment_status === 'PAID') return old;
  const order = await cashfreeRequest(`${CASHFREE_BASE}/orders/${encodeURIComponent(orderId)}`, { method: 'GET' });
  const expected = Math.round(Number(old.amount) * 100), got = Math.round(Number(order.order_amount) * 100);
  if (order.order_status !== 'PAID' || order.order_currency !== 'INR' || !Number.isFinite(got) || got !== expected) {
    throw new Error('Cashfree order is not PAID or amount does not match the registration.');
  }
  const payment = paymentInfo.payment || paymentInfo;
  if (payment.payment_status && payment.payment_status !== 'SUCCESS') throw new Error('Cashfree payment is not successful.');
  if (payment.payment_amount !== undefined && Math.round(Number(payment.payment_amount) * 100) !== expected) throw new Error('Cashfree payment amount mismatch.');
  const upd = await pool.query(
    "UPDATE event_registrations SET payment_status='PAID',cf_payment_id=COALESCE($2,cf_payment_id),payment_time=COALESCE($3::timestamptz,NOW()),updated_at=NOW() WHERE order_id=$1 AND payment_status<>'PAID' RETURNING *",
    [orderId, payment.cf_payment_id || paymentInfo.cf_payment_id || null, payment.payment_time || paymentInfo.payment_time || null]
  );
  if (!upd.rows.length) return (await pool.query('SELECT * FROM event_registrations WHERE order_id=$1', [orderId])).rows[0] || null;
  await sendEventWhatsApp(upd.rows[0]);
  return (await pool.query('SELECT * FROM event_registrations WHERE order_id=$1', [orderId])).rows[0];
}

app.post('/api/event-registrations', publicFormLimiter, async (req, res) => {
  let createdOrderId = null;
  try {
    await eventRegTableReady;
    const b = req.body || {};
    if (b.website) return res.status(400).json({ error: 'Registration could not be submitted.' });
    const name = String(b.name || '').trim().replace(/\s+/g, ' ').slice(0, 120);
    const phone = String(b.phone || '').replace(/\D/g, '').slice(-10);
    const email = String(b.email || '').trim().slice(0, 180);
    const city = String(b.city || '').trim().slice(0, 100);
    const attendees = Math.floor(Number(b.attendees || 1));
    if (name.length < 2) return res.status(400).json({ error: 'कृपया अपना नाम भरें।' });
    if (!/^[6-9]\d{9}$/.test(phone)) return res.status(400).json({ error: 'कृपया सही 10 अंकों का WhatsApp/मोबाइल नंबर भरें।' });
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'सही email भरें या खाली छोड़ें।' });
    if (!Number.isInteger(attendees) || attendees < 1 || attendees > 10) return res.status(400).json({ error: 'लोगों की संख्या 1 से 10 के बीच रखें।' });

    let ev = null, eventId = null, title = String(b.eventTitle || '').trim().slice(0, 200);
    if (b.eventId !== undefined && b.eventId !== null && String(b.eventId) !== '') {
      const db = await readDB();
      ev = (Array.isArray(db.events) ? db.events : []).find(x => String(x.id) === String(b.eventId));
      if (!ev) return res.status(404).json({ error: 'यह event नहीं मिला।' });
      eventId = String(ev.id); title = String(ev.title || ev.name || 'Event').slice(0, 200);
    }
    if (!title) return res.status(400).json({ error: 'Event की जानकारी नहीं मिली।' });
    const closed = eventRegClosedReason(ev); if (closed) return res.status(400).json({ error: closed });

    // Same person, same event: return the existing confirmed registration instead of duplicating it.
    if (eventId) {
      const dup = await pool.query("SELECT * FROM event_registrations WHERE event_id=$1 AND phone=$2 AND payment_status IN ('FREE','PAID') ORDER BY id DESC LIMIT 1", [eventId, phone]);
      if (dup.rows.length) return res.json({ ok: true, already: true, ...eventRegPublic(dup.rows[0]) });
      const cap = Math.floor(Number(ev.capacity ?? ev.seats ?? 0));
      if (cap > 0) {
        const used = await pool.query("SELECT COALESCE(SUM(attendees),0)::int AS n FROM event_registrations WHERE event_id=$1 AND payment_status IN ('FREE','PAID')", [eventId]);
        if (used.rows[0].n + attendees > cap) return res.status(409).json({ error: 'क्षमा करें, इतनी सीटें उपलब्ध नहीं हैं।' });
      }
    }
    const fee = eventFeeOf(ev), amount = Math.round(fee * attendees * 100) / 100;
    if (amount > 200000) return res.status(400).json({ error: 'राशि सीमा से अधिक है।' });
    const regNo = 'NSF-EVT-' + new Date().getFullYear() + '-' + crypto.randomBytes(4).toString('hex').toUpperCase();
    const meta = [eventId, title, String(ev?.date || ev?.eventDate || b.eventDate || '').slice(0, 40), String(ev?.time || b.eventTime || '').slice(0, 40), String(ev?.location || ev?.city || b.eventPlace || '').slice(0, 200)];

    if (amount <= 0) {
      const ins = await pool.query(
        "INSERT INTO event_registrations(reg_no,event_id,event_title,event_date,event_time,event_place,name,phone,email,city,attendees,amount,payment_status) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,0,'FREE') RETURNING *",
        [regNo, ...meta, name, phone, email || null, city || null, attendees]
      );
      await sendEventWhatsApp(ins.rows[0]);
      return res.status(201).json({ ok: true, ...eventRegPublic(ins.rows[0]) });
    }
    if (!CASHFREE_APP_ID || !CASHFREE_SECRET_KEY) return res.status(503).json({ error: 'Online payment अभी चालू नहीं है। कृपया संस्था से संपर्क करें।' });
    const orderId = 'NSFEVT_' + Date.now() + '_' + crypto.randomBytes(4).toString('hex');
    createdOrderId = orderId;
    await pool.query(
      "INSERT INTO event_registrations(reg_no,order_id,event_id,event_title,event_date,event_time,event_place,name,phone,email,city,attendees,amount,payment_status) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'PENDING')",
      [regNo, orderId, ...meta, name, phone, email || null, city || null, attendees, amount]
    );
    const created = await cashfreeRequest(`${CASHFREE_BASE}/orders`, { method: 'POST', body: JSON.stringify({
      order_id: orderId, order_amount: amount, order_currency: 'INR',
      customer_details: { customer_id: 'evt_' + crypto.randomBytes(8).toString('hex'), customer_name: name, customer_email: email || undefined, customer_phone: phone },
      order_meta: { return_url: `${DONATION_SITE_URL}/?evt_order={order_id}#events`, notify_url: `${PUBLIC_BASE_URL}/api/donations/webhook` },
      order_note: ('Event registration: ' + title).slice(0, 200)
    }) });
    return res.status(201).json({ ok: true, status: 'PENDING', regNo, orderId, amount, paymentSessionId: created.payment_session_id, mode: CASHFREE_MODE });
  } catch (e) {
    console.error('EVENT REGISTRATION ERROR:', e);
    if (createdOrderId) { try { await pool.query("UPDATE event_registrations SET payment_status='FAILED',updated_at=NOW() WHERE order_id=$1 AND payment_status='PENDING'", [createdOrderId]); } catch (_) {} }
    return res.status(500).json({ error: 'Registration नहीं हो सकी। कृपया थोड़ी देर बाद फिर कोशिश करें।' });
  }
});

app.get('/api/event-registrations/status/:orderId', async (req, res) => {
  try {
    await eventRegTableReady;
    const orderId = String(req.params.orderId || '').slice(0, 80);
    if (!/^NSFEVT_[A-Za-z0-9_]+$/.test(orderId)) return res.status(400).json({ error: 'Invalid order ID.' });
    const local = await pool.query('SELECT * FROM event_registrations WHERE order_id=$1 LIMIT 1', [orderId]);
    if (!local.rows.length) return res.status(404).json({ error: 'Registration नहीं मिली।' });
    let row = local.rows[0];
    if (row.payment_status === 'PENDING') {
      const order = await cashfreeRequest(`${CASHFREE_BASE}/orders/${encodeURIComponent(orderId)}`, { method: 'GET' });
      if (order.order_status === 'PAID') {
        const payments = await cashfreeRequest(`${CASHFREE_BASE}/orders/${encodeURIComponent(orderId)}/payments`, { method: 'GET' });
        const paid = (Array.isArray(payments) ? payments : []).find(p => p.payment_status === 'SUCCESS');
        if (paid) row = (await finalizeEventReg(orderId, paid)) || row;
      } else if (['EXPIRED', 'TERMINATED'].includes(order.order_status)) {
        await pool.query("UPDATE event_registrations SET payment_status='FAILED',updated_at=NOW() WHERE order_id=$1 AND payment_status='PENDING'", [orderId]);
      }
    }
    row = (await pool.query('SELECT * FROM event_registrations WHERE order_id=$1', [orderId])).rows[0];
    res.set('Cache-Control', 'no-store');
    return res.json(eventRegPublic(row));
  } catch (e) {
    console.error('EVENT REG STATUS ERROR:', e);
    return res.status(500).json({ error: 'Payment की जाँच नहीं हो सकी। थोड़ी देर बाद फिर देखें।' });
  }
});

app.get('/api/event-registrations/receipt/:regNo', async (req, res) => {
  try {
    await eventRegTableReady;
    const regNo = String(req.params.regNo || '').slice(0, 40);
    if (!/^NSF-EVT-\d{4}-[A-F0-9]{8}$/.test(regNo)) return res.status(400).send('Invalid registration number.');
    const r = await pool.query("SELECT * FROM event_registrations WHERE reg_no=$1 AND payment_status IN ('FREE','PAID') LIMIT 1", [regNo]);
    if (!r.rows.length) return res.status(404).send('Confirmed registration receipt not available.');
    const d = r.rows[0], paid = d.payment_status === 'PAID', amt = Number(d.amount);
    const when = [d.event_date ? String(d.event_date).slice(0, 10).split('-').reverse().join('/') : '', d.event_time || ''].filter(Boolean).join(' · ');
    const rows = [['Registration No.', d.reg_no], ['Event', d.event_title], ['Date / Time', when || '—'], ['Venue', d.event_place || '—'],
      ['Name', d.name], ['Mobile', d.phone], ['Email', d.email || '—'], ['City', d.city || '—'], ['Persons', d.attendees],
      ['Amount Paid', paid ? '₹ ' + amt.toFixed(2) : 'Free Entry'], ['Payment Status', paid ? 'PAID' : 'NO PAYMENT REQUIRED'],
      ...(paid && d.cf_payment_id ? [['Payment Ref.', d.cf_payment_id]] : []),
      ['Registered On', new Date(d.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })]];
    res.set('Cache-Control', 'no-store');
    res.type('html').send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Event ${paid ? 'Receipt' : 'Pass'} ${safeText(d.reg_no)}</title><style>
body{margin:0;background:#eef3f0;font-family:Arial,Helvetica,sans-serif;color:#13261f}.page{max-width:720px;margin:24px auto;background:#fff;border:3px double #0a6b4a;border-radius:14px;padding:30px 34px;box-shadow:0 10px 30px rgba(0,0,0,.12)}
h1{margin:0;text-align:center;color:#0a6b4a;font-size:26px;letter-spacing:.5px}.sub{text-align:center;color:#51645b;font-size:12.5px;margin:4px 0 14px}.tag{display:block;text-align:center;margin:10px auto 16px;background:#0a6b4a;color:#fff;border-radius:999px;padding:7px 18px;width:max-content;font-weight:700;font-size:14px}
table{width:100%;border-collapse:collapse}td{padding:9px 10px;border-bottom:1px solid #dde7e1;font-size:14.5px;vertical-align:top}td:first-child{width:38%;color:#51645b;font-weight:700}
.foot{margin-top:18px;font-size:12px;color:#51645b;text-align:center;line-height:1.6}.bar{text-align:center;margin:18px 0}.bar button{background:#f5a400;color:#111;border:0;border-radius:10px;padding:12px 22px;font-weight:700;font-size:15px;cursor:pointer;margin:4px}
@media print{body{background:#fff}.page{box-shadow:none;margin:0;border-radius:0}.bar{display:none}}</style></head><body><div class="page">
<h1>NISHA SEVA FOUNDATION</h1><div class="sub">Plot No. 4-5, Vinayak Vihar Colony, Jamwaramgarh, Jaipur 303109 · Regd. No. RJ/2025/0878005</div>
<span class="tag">${paid ? 'EVENT REGISTRATION RECEIPT' : 'EVENT ENTRY PASS'}</span>
<table>${rows.map(([k, v]) => `<tr><td>${safeText(k)}</td><td>${safeText(v)}</td></tr>`).join('')}</table>
<div class="foot">कृपया event के दिन यह पास / Registration No. साथ रखें। · Please carry this pass or your registration number to the event.<br>This is a computer generated document.</div>
<div class="bar"><button onclick="window.print()">📄 Download PDF / Print</button></div></div></body></html>`);
  } catch (e) {
    console.error('EVENT RECEIPT ERROR:', e);
    return res.status(500).send('Receipt could not be generated.');
  }
});

app.get('/api/admin/event-registrations', requireAdmin, async (req, res) => {
  try {
    await eventRegTableReady;
    const r = await pool.query('SELECT reg_no,event_id,event_title,event_date,name,phone,email,city,attendees,amount,payment_status,payment_time,wa_status,wa_error,created_at FROM event_registrations ORDER BY created_at DESC LIMIT 1000');
    res.set('Cache-Control', 'no-store');
    return res.json({ registrations: r.rows });
  } catch (e) {
    console.error('ADMIN EVENT REGS ERROR:', e);
    return res.status(500).json({ error: 'Event registrations load नहीं हो सकीं।' });
  }
});

/* =========================================================
   COMMUNITY HELP DESK — Phase 03/04
   ========================================================= */
const communityRequestsTableReady = initializeTable(`
  CREATE TABLE IF NOT EXISTS community_help_requests (
    id BIGSERIAL PRIMARY KEY,
    reference_id VARCHAR(32) UNIQUE NOT NULL,
    name VARCHAR(90) NOT NULL,
    phone VARCHAR(18) NOT NULL,
    request_type VARCHAR(32) NOT NULL,
    area VARCHAR(100),
    details TEXT NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'pending',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )
`, 'COMMUNITY REQUESTS');

app.post('/api/community-requests', publicFormLimiter, async (req, res) => {
  try {
    await communityRequestsTableReady;
    const body = req.body || {};
    const name = String(body.name || '').trim().slice(0, 90);
    const phone = String(body.phone || '').trim().slice(0, 18);
    const requestType = String(body.requestType || '').trim();
    const area = String(body.area || '').trim().slice(0, 100);
    const details = String(body.details || '').trim().slice(0, 1200);
    const allowed = new Set(['help','volunteer','skill','opportunity','suggestion']);
    if (!name || name.length < 2) return res.status(400).json({ error: 'कृपया सही नाम भरें।' });
    if (!/^[0-9+()\-\s]{8,18}$/.test(phone)) return res.status(400).json({ error: 'कृपया सही मोबाइल नंबर भरें।' });
    if (!allowed.has(requestType)) return res.status(400).json({ error: 'कृपया अनुरोध का प्रकार चुनें।' });
    if (details.length < 10) return res.status(400).json({ error: 'कृपया कम से कम 10 अक्षरों में विवरण लिखें।' });
    const referenceId = 'NSF-' + Date.now().toString(36).toUpperCase() + '-' + crypto.randomBytes(3).toString('hex').toUpperCase();
    await pool.query(
      `INSERT INTO community_help_requests (reference_id,name,phone,request_type,area,details) VALUES ($1,$2,$3,$4,$5,$6)`,
      [referenceId,name,phone,requestType,area,details]
    );
    return res.status(201).json({ success: true, referenceId, message: 'Request received' });
  } catch (error) {
    console.error('COMMUNITY REQUEST SAVE ERROR:', error);
    return res.status(500).json({ error: 'अनुरोध सेव नहीं हो पाया। कृपया थोड़ी देर बाद फिर कोशिश करें।' });
  }
});

app.get('/api/community-requests', requireAdmin, async (req, res) => {
  try {
    await communityRequestsTableReady;
    const result = await pool.query(`SELECT id,reference_id,name,phone,request_type,area,details,status,created_at FROM community_help_requests ORDER BY created_at DESC LIMIT 500`);
    res.set('Cache-Control', 'no-store');
    return res.json({ requests: result.rows });
  } catch (error) {
    console.error('COMMUNITY REQUEST LIST ERROR:', error);
    return res.status(500).json({ error: 'Community requests load नहीं हो सके।' });
  }
});


/* =========================================================
   NSF TREASURER / FINANCE MANAGEMENT MODULE
   Additive schema only: existing app-state and donation data are preserved.
   ========================================================= */
function financeSession(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  const session = token && sessions.get(token);
  if (!session || session.expiresAt < Date.now()) {
    if (token) sessions.delete(token);
    return res.status(401).json({ error: 'Unauthorized. Please login again.' });
  }
  if (!['admin', 'treasurer'].includes(session.role)) {
    return res.status(403).json({ error: 'Finance access denied.' });
  }
  if (global.nsfPanels && !global.nsfPanels.isEnabled(session.role)) {
    sessions.delete(token);
    return res.status(403).json({ error: 'यह पैनल मास्टर एडमिन ने बंद किया है। / This panel is disabled by the Master Admin.', panelDisabled: true });
  }
  req.userRole = session.role;
  req.userName = session.user || session.role;
  if (global.nsfPanels) global.nsfPanels.afterRequest(req, res);
  req.financeToken = token;
  next();
}
function financeAdmin(req, res, next) {
  if (req.userRole !== 'admin') return res.status(403).json({ error: 'Only Admin/President can approve or manage this action.' });
  next();
}
function financeAudit(req, action, entityType, entityId, details={}) {
  return pool.query(
    `INSERT INTO nsf_finance_audit_logs(actor_role, action, entity_type, entity_id, details)
     VALUES($1,$2,$3,$4,$5::jsonb)`,
    [req.userRole || 'system', String(action).slice(0,80), String(entityType).slice(0,80),
     entityId == null ? null : String(entityId).slice(0,100), JSON.stringify(details || {})]
  );
}
function financeAmount(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0 || n > 100000000 || Math.round(n * 100) !== n * 100) return null;
  return n.toFixed(2);
}
function financeDate(value) {
  const s = String(value || '').slice(0,10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) ? s : null;
}

const financeTablesReady = (async () => {
  await initializeTable(`
    CREATE TABLE IF NOT EXISTS nsf_finance_accounts (
      id BIGSERIAL PRIMARY KEY,
      account_name VARCHAR(100) NOT NULL,
      account_type VARCHAR(24) NOT NULL CHECK (account_type IN ('CASH','BANK','UPI','ONLINE_CLEARING','OTHER')),
      bank_name VARCHAR(100), account_last4 VARCHAR(4),
      opening_balance NUMERIC(14,2) NOT NULL DEFAULT 0,
      active BOOLEAN NOT NULL DEFAULT TRUE,
      created_by VARCHAR(24) NOT NULL DEFAULT 'admin',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS nsf_finance_income (
      id BIGSERIAL PRIMARY KEY,
      receipt_no VARCHAR(50) UNIQUE NOT NULL,
      source VARCHAR(40) NOT NULL,
      payer_name VARCHAR(140) NOT NULL,
      category VARCHAR(60) NOT NULL,
      amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
      income_date DATE NOT NULL,
      payment_mode VARCHAR(24) NOT NULL,
      account_id BIGINT REFERENCES nsf_finance_accounts(id),
      reference_no VARCHAR(120),
      notes TEXT,
      created_by VARCHAR(24) NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS nsf_finance_expenses (
      id BIGSERIAL PRIMARY KEY,
      expense_no VARCHAR(50) UNIQUE NOT NULL,
      vendor_name VARCHAR(140) NOT NULL,
      category VARCHAR(60) NOT NULL,
      amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
      expense_date DATE NOT NULL,
      description TEXT NOT NULL,
      account_id BIGINT REFERENCES nsf_finance_accounts(id),
      payment_mode VARCHAR(24),
      payment_reference VARCHAR(120),
      bill_path TEXT,
      status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','APPROVED','REJECTED','PAID')),
      requested_by VARCHAR(24) NOT NULL,
      approved_by VARCHAR(24), approved_at TIMESTAMPTZ, admin_note TEXT,
      paid_by VARCHAR(24), paid_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS nsf_finance_bank_lines (
      id BIGSERIAL PRIMARY KEY,
      statement_date DATE NOT NULL,
      description TEXT NOT NULL,
      amount NUMERIC(14,2) NOT NULL,
      reference_no VARCHAR(140),
      status VARCHAR(20) NOT NULL DEFAULT 'UNMATCHED' CHECK (status IN ('UNMATCHED','MATCHED','IGNORED')),
      matched_type VARCHAR(20), matched_id BIGINT,
      imported_by VARCHAR(24) NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS nsf_finance_audit_logs (
      id BIGSERIAL PRIMARY KEY,
      actor_role VARCHAR(24) NOT NULL,
      action VARCHAR(80) NOT NULL,
      entity_type VARCHAR(80) NOT NULL,
      entity_id VARCHAR(100),
      details JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS nsf_finance_income_date_idx ON nsf_finance_income(income_date DESC);
    CREATE INDEX IF NOT EXISTS nsf_finance_expenses_status_idx ON nsf_finance_expenses(status, expense_date DESC);
    CREATE INDEX IF NOT EXISTS nsf_finance_bank_lines_status_idx ON nsf_finance_bank_lines(status, statement_date DESC);
    CREATE INDEX IF NOT EXISTS nsf_finance_audit_created_idx ON nsf_finance_audit_logs(created_at DESC);
  `, 'NSF_FINANCE');
  await pool.query(`ALTER TABLE nsf_finance_expenses ADD COLUMN IF NOT EXISTS payment_proof_path TEXT`);
  await pool.query(`
    INSERT INTO nsf_finance_accounts(account_name, account_type, created_by)
    SELECT 'Cash in Hand','CASH','system'
    WHERE NOT EXISTS (SELECT 1 FROM nsf_finance_accounts WHERE account_name='Cash in Hand');
    INSERT INTO nsf_finance_accounts(account_name, account_type, created_by)
    SELECT 'Online Donations Clearing','ONLINE_CLEARING','system'
    WHERE NOT EXISTS (SELECT 1 FROM nsf_finance_accounts WHERE account_name='Online Donations Clearing');
  `);
})();

const financeUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = ['application/pdf','image/jpeg','image/png','image/webp'];
    cb(allowed.includes(file.mimetype) ? null : new Error('Only PDF, JPG, PNG and WEBP documents are allowed.'), allowed.includes(file.mimetype));
  }
});

app.get('/api/finance/summary', financeSession, async (req,res) => {
  try {
    await Promise.all([financeTablesReady, donationsTableReady]);
    const [donations, income, expenses, pending, accounts] = await Promise.all([
      pool.query("SELECT COALESCE(SUM(amount),0)::numeric(14,2) AS total, COUNT(*)::int AS count FROM donations WHERE payment_status='PAID'"),
      pool.query('SELECT COALESCE(SUM(amount),0)::numeric(14,2) AS total, COUNT(*)::int AS count FROM nsf_finance_income'),
      pool.query("SELECT COALESCE(SUM(amount),0)::numeric(14,2) AS total, COUNT(*)::int AS count FROM nsf_finance_expenses WHERE status='PAID'"),
      pool.query("SELECT COUNT(*)::int AS count, COALESCE(SUM(amount),0)::numeric(14,2) AS total FROM nsf_finance_expenses WHERE status='PENDING'"),
      pool.query('SELECT COALESCE(SUM(opening_balance),0)::numeric(14,2) AS opening FROM nsf_finance_accounts')
    ]);
    const d=donations.rows[0], i=income.rows[0], e=expenses.rows[0], p=pending.rows[0];
    const gross=Number(d.total)+Number(i.total);
    return res.set('Cache-Control','no-store').json({
      donations:{total:Number(d.total),count:d.count},
      otherIncome:{total:Number(i.total),count:i.count},
      paidExpenses:{total:Number(e.total),count:e.count},
      pendingExpenses:{total:Number(p.total),count:p.count},
      bookBalance:Number(accounts.rows[0].opening)+gross-Number(e.total),
      totalIncome:gross, currency:'INR'
    });
  } catch(e) { console.error('FINANCE SUMMARY ERROR:',e); return res.status(500).json({error:'Finance summary could not be loaded.'}); }
});

app.get('/api/finance/donations', financeSession, async (req,res) => {
  try {
    await donationsTableReady;
    const r=await pool.query(`SELECT order_id,receipt_no,donor_name,donor_phone,donor_email,amount,currency,payment_status,payment_time,sms_status,created_at
      FROM donations ORDER BY created_at DESC LIMIT 1000`);
    return res.set('Cache-Control','no-store').json({donations:r.rows});
  } catch(e) { console.error('FINANCE DONATIONS ERROR:',e); return res.status(500).json({error:'Donation records could not be loaded.'}); }
});

app.get('/api/finance/income', financeSession, async (req,res) => {
  try {
    await financeTablesReady;
    const r=await pool.query(`SELECT i.*,a.account_name FROM nsf_finance_income i LEFT JOIN nsf_finance_accounts a ON a.id=i.account_id ORDER BY i.income_date DESC,i.id DESC LIMIT 1000`);
    return res.set('Cache-Control','no-store').json({income:r.rows});
  } catch(e) { console.error('FINANCE INCOME LIST ERROR:',e); return res.status(500).json({error:'Income records could not be loaded.'}); }
});

app.post('/api/finance/income', financeSession, async (req,res) => {
  try {
    await financeTablesReady;
    const b=req.body||{}, amount=financeAmount(b.amount), date=financeDate(b.incomeDate);
    const payer=String(b.payerName||'').trim().slice(0,140), category=String(b.category||'').trim().slice(0,60);
    const modes=['CASH','BANK_TRANSFER','UPI','CHEQUE','OTHER'];
    if(!amount||!date||payer.length<2||!category||!modes.includes(b.paymentMode)) return res.status(400).json({error:'Valid payer, category, amount, date and payment mode are required.'});
    if(b.accountId && !/^\d+$/.test(String(b.accountId))) return res.status(400).json({error:'Invalid account.'});
    if(b.accountId) {
      const account=(await pool.query('SELECT id FROM nsf_finance_accounts WHERE id=$1 AND active=true',[b.accountId])).rows[0];
      if(!account) return res.status(400).json({error:'Selected finance account is inactive or unavailable.'});
    }
    const receiptNo='NSF-INC-'+new Date().getFullYear()+'-'+crypto.randomBytes(4).toString('hex').toUpperCase();
    const r=await pool.query(`INSERT INTO nsf_finance_income(receipt_no,source,payer_name,category,amount,income_date,payment_mode,account_id,reference_no,notes,created_by)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
      [receiptNo,String(b.source||'OFFLINE').slice(0,40),payer,category,amount,date,b.paymentMode,b.accountId||null,String(b.referenceNo||'').slice(0,120)||null,String(b.notes||'').slice(0,2000)||null,req.userRole]);
    await financeAudit(req,'INCOME_CREATED','income',r.rows[0].id,{amount,receiptNo});
    return res.status(201).json({income:r.rows[0]});
  } catch(e) { console.error('FINANCE INCOME CREATE ERROR:',e); return res.status(500).json({error:'Income record could not be saved.'}); }
});

app.put('/api/finance/income/:id', financeSession, async (req,res) => {
  try {
    await financeTablesReady;
    if(!/^\d+$/.test(String(req.params.id))) return res.status(400).json({error:'Invalid income record.'});
    const b=req.body||{}, amount=financeAmount(b.amount), date=financeDate(b.incomeDate);
    const payer=String(b.payerName||'').trim().slice(0,140), category=String(b.category||'').trim().slice(0,60);
    const modes=['CASH','BANK_TRANSFER','UPI','CHEQUE','OTHER'];
    if(!amount||!date||payer.length<2||!category||!modes.includes(b.paymentMode)) return res.status(400).json({error:'Valid payer, category, amount, date and payment mode are required.'});
    if(b.accountId && !/^\d+$/.test(String(b.accountId))) return res.status(400).json({error:'Invalid account.'});
    if(b.accountId) { const account=(await pool.query('SELECT id FROM nsf_finance_accounts WHERE id=$1 AND active=true',[b.accountId])).rows[0]; if(!account) return res.status(400).json({error:'Selected finance account is inactive or unavailable.'}); }
    const before=(await pool.query('SELECT payer_name,category,amount,income_date,payment_mode,account_id,reference_no,notes FROM nsf_finance_income WHERE id=$1',[req.params.id])).rows[0];
    if(!before) return res.status(404).json({error:'Income record not found.'});
    const r=await pool.query(`UPDATE nsf_finance_income SET payer_name=$2,category=$3,amount=$4,income_date=$5,payment_mode=$6,account_id=$7,reference_no=$8,notes=$9 WHERE id=$1 RETURNING *`,
      [req.params.id,payer,category,amount,date,b.paymentMode,b.accountId||null,String(b.referenceNo||'').slice(0,120)||null,String(b.notes||'').slice(0,2000)||null]);
    await financeAudit(req,'INCOME_UPDATED','income',req.params.id,{before,after:{payer,category,amount,date,paymentMode:b.paymentMode}});
    return res.json({income:r.rows[0]});
  } catch(e) { console.error('FINANCE INCOME UPDATE ERROR:',e); return res.status(500).json({error:'Income record could not be updated.'}); }
});

app.get('/api/finance/income/:id/receipt', financeSession, async (req,res) => {
  try {
    await financeTablesReady;
    const r=await pool.query('SELECT i.*,a.account_name FROM nsf_finance_income i LEFT JOIN nsf_finance_accounts a ON a.id=i.account_id WHERE i.id=$1',[req.params.id]);
    if(!r.rows.length) return res.status(404).send('Receipt not found.');
    const x=r.rows[0], fmt=Number(x.amount).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
    const html=`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safeText(x.receipt_no)}</title><style>body{font-family:Arial;background:#eef5f1;padding:20px;color:#17372c}.paper{max-width:720px;margin:20px auto;background:white;border:2px solid #16845e;border-radius:18px;padding:34px}.brand{text-align:center;color:#08764f}.line{display:flex;justify-content:space-between;border-bottom:1px solid #e5eee9;padding:12px 0;gap:20px}.print{text-align:center;margin:20px}.print button{background:#08764f;color:white;padding:12px 20px;border:0;border-radius:10px}@media print{body{background:white}.paper{margin:0 auto;box-shadow:none}.print{display:none}}</style></head><body><main class="paper"><header class="brand"><h1>NISHA SEVA FOUNDATION</h1><h2>INCOME RECEIPT</h2></header><div class="line"><span>Receipt No.</span><b>${safeText(x.receipt_no)}</b></div><div class="line"><span>Received From</span><b>${safeText(x.payer_name)}</b></div><div class="line"><span>Category</span><b>${safeText(x.category)}</b></div><div class="line"><span>Amount</span><b>₹${fmt}</b></div><div class="line"><span>Date</span><b>${safeText(x.income_date)}</b></div><div class="line"><span>Payment Mode</span><b>${safeText(x.payment_mode)}</b></div><div class="line"><span>Reference</span><b>${safeText(x.reference_no||'-')}</b></div><p style="text-align:center;margin-top:28px">Thank you for supporting Nisha Seva Foundation.</p><div class="print"><button onclick="window.print()">Print / Save PDF</button></div></main></body></html>`;
    return res.set('Cache-Control','no-store').type('html').send(html);
  } catch(e) { console.error('FINANCE RECEIPT ERROR:',e); return res.status(500).send('Receipt could not be generated.'); }
});

app.get('/api/finance/expenses', financeSession, async (req,res) => {
  try {
    await financeTablesReady;
    const r=await pool.query(`SELECT e.*,a.account_name FROM nsf_finance_expenses e LEFT JOIN nsf_finance_accounts a ON a.id=e.account_id ORDER BY e.expense_date DESC,e.id DESC LIMIT 1000`);
    return res.set('Cache-Control','no-store').json({expenses:r.rows});
  } catch(e) { console.error('FINANCE EXPENSE LIST ERROR:',e); return res.status(500).json({error:'Expense records could not be loaded.'}); }
});

app.post('/api/finance/attachments', financeSession, financeUpload.single('file'), async (req,res) => {
  try {
    if(!req.file) return res.status(400).json({error:'Please choose a PDF or image bill.'});
    const bucket='finance-private';
    const created=await supabase.storage.createBucket(bucket,{public:false,fileSizeLimit:8*1024*1024,allowedMimeTypes:['application/pdf','image/jpeg','image/png','image/webp']});
    if(created.error && !/already exists|duplicate/i.test(created.error.message||'')) {
      const check=await supabase.storage.getBucket(bucket);
      if(check.error) throw created.error;
    }
    const ext=path.extname(req.file.originalname||'').toLowerCase().replace(/[^.a-z0-9]/g,'').slice(0,10) || (req.file.mimetype==='application/pdf'?'.pdf':'.img');
    const objectPath=`expense-bills/${Date.now()}-${crypto.randomUUID()}${ext}`;
    const uploaded=await supabase.storage.from(bucket).upload(objectPath,req.file.buffer,{contentType:req.file.mimetype,upsert:false});
    if(uploaded.error) throw uploaded.error;
    await financeAudit(req,'BILL_UPLOADED','attachment',objectPath,{mimeType:req.file.mimetype,size:req.file.size});
    return res.status(201).json({ok:true,billPath:objectPath});
  } catch(e) { console.error('FINANCE BILL UPLOAD ERROR:',e); return res.status(500).json({error:'Bill upload failed. Check private Supabase Storage bucket permissions.'}); }
});

app.get('/api/finance/attachments/:id', financeSession, async (req,res) => {
  try {
    const objectPath=String(req.params.id||'').replace(/^\/+/,'');
    if(!objectPath.startsWith('expense-bills/')) return res.status(400).json({error:'Invalid attachment path.'});
    const signed=await supabase.storage.from('finance-private').createSignedUrl(objectPath,60);
    if(signed.error) throw signed.error;
    return res.json({url:signed.data.signedUrl,expiresIn:60});
  } catch(e) { console.error('FINANCE BILL SIGN ERROR:',e); return res.status(404).json({error:'Bill document could not be opened.'}); }
});

app.post('/api/finance/expenses', financeSession, async (req,res) => {
  try {
    await financeTablesReady;
    const b=req.body||{}, amount=financeAmount(b.amount), date=financeDate(b.expenseDate);
    const vendor=String(b.vendorName||'').trim().slice(0,140), category=String(b.category||'').trim().slice(0,60), desc=String(b.description||'').trim().slice(0,3000);
    if(!amount||!date||vendor.length<2||!category||desc.length<4) return res.status(400).json({error:'Vendor, category, description, valid amount and date are required.'});
    if(b.billPath && !String(b.billPath).startsWith('expense-bills/')) return res.status(400).json({error:'Invalid bill attachment.'});
    if(b.accountId && !/^\d+$/.test(String(b.accountId))) return res.status(400).json({error:'Invalid finance account.'});
    if(b.accountId) {
      const account=(await pool.query('SELECT id FROM nsf_finance_accounts WHERE id=$1 AND active=true',[b.accountId])).rows[0];
      if(!account) return res.status(400).json({error:'Selected finance account is inactive or unavailable.'});
    }
    const expenseNo='NSF-EXP-'+new Date().getFullYear()+'-'+crypto.randomBytes(4).toString('hex').toUpperCase();
    const r=await pool.query(`INSERT INTO nsf_finance_expenses(expense_no,vendor_name,category,amount,expense_date,description,account_id,bill_path,requested_by)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [expenseNo,vendor,category,amount,date,desc,b.accountId||null,b.billPath||null,req.userRole]);
    await financeAudit(req,'EXPENSE_SUBMITTED','expense',r.rows[0].id,{amount,expenseNo});
    return res.status(201).json({expense:r.rows[0]});
  } catch(e) { console.error('FINANCE EXPENSE CREATE ERROR:',e); return res.status(500).json({error:'Expense request could not be saved.'}); }
});

app.put('/api/finance/expenses/:id', financeSession, async (req,res) => {
  try {
    await financeTablesReady;
    if(!/^\d+$/.test(String(req.params.id))) return res.status(400).json({error:'Invalid expense.'});
    const b=req.body||{}, amount=financeAmount(b.amount), date=financeDate(b.expenseDate);
    const vendor=String(b.vendorName||'').trim().slice(0,140), category=String(b.category||'').trim().slice(0,60), desc=String(b.description||'').trim().slice(0,3000);
    if(!amount||!date||vendor.length<2||!category||desc.length<4) return res.status(400).json({error:'Vendor, category, description, valid amount and date are required.'});
    if(b.accountId && !/^\d+$/.test(String(b.accountId))) return res.status(400).json({error:'Invalid finance account.'});
    if(b.accountId) { const account=(await pool.query('SELECT id FROM nsf_finance_accounts WHERE id=$1 AND active=true',[b.accountId])).rows[0]; if(!account) return res.status(400).json({error:'Selected finance account is inactive or unavailable.'}); }
    const before=(await pool.query('SELECT vendor_name,category,amount,expense_date,description,account_id,status FROM nsf_finance_expenses WHERE id=$1',[req.params.id])).rows[0];
    if(!before) return res.status(404).json({error:'Expense not found.'});
    if(before.status!=='PENDING') return res.status(409).json({error:'Only a pending expense can be edited. Approved, rejected or paid expenses are locked for audit.'});
    const r=await pool.query(`UPDATE nsf_finance_expenses SET vendor_name=$2,category=$3,amount=$4,expense_date=$5,description=$6,account_id=$7,updated_at=NOW() WHERE id=$1 AND status='PENDING' RETURNING *`,
      [req.params.id,vendor,category,amount,date,desc,b.accountId||null]);
    if(!r.rows.length) return res.status(409).json({error:'Expense is no longer pending.'});
    await financeAudit(req,'EXPENSE_UPDATED','expense',req.params.id,{before,after:{vendor,category,amount,date}});
    return res.json({expense:r.rows[0]});
  } catch(e) { console.error('FINANCE EXPENSE UPDATE ERROR:',e); return res.status(500).json({error:'Expense could not be updated.'}); }
});

app.post('/api/finance/expenses/:id/decision', financeSession, financeAdmin, async (req,res) => {
  const client=await pool.connect();
  try {
    await financeTablesReady;
    const decision=String(req.body?.decision||'').toUpperCase(), note=String(req.body?.note||'').trim().slice(0,1000);
    if(!['APPROVE','REJECT'].includes(decision)) return res.status(400).json({error:'Decision must be APPROVE or REJECT.'});
    if(decision==='REJECT' && !note) return res.status(400).json({error:'A rejection reason is required.'});
    await client.query('BEGIN');
    const r=await client.query('UPDATE nsf_finance_expenses SET status=$2,approved_by=$3,approved_at=NOW(),admin_note=$4,updated_at=NOW() WHERE id=$1 AND status=$5 RETURNING *',
      [req.params.id,decision==='APPROVE'?'APPROVED':'REJECTED','admin',note||null,'PENDING']);
    if(!r.rows.length){await client.query('ROLLBACK');return res.status(409).json({error:'Expense is no longer pending or was not found.'});}
    await client.query('INSERT INTO nsf_finance_audit_logs(actor_role,action,entity_type,entity_id,details) VALUES($1,$2,$3,$4,$5::jsonb)',
      ['admin',`EXPENSE_${decision} `,'expense',String(req.params.id),JSON.stringify({note,amount:r.rows[0].amount})]);
    await client.query('COMMIT');
    return res.json({expense:r.rows[0]});
  } catch(e) { try{await client.query('ROLLBACK');}catch{} console.error('FINANCE EXPENSE DECISION ERROR:',e); return res.status(500).json({error:'Expense decision could not be saved.'}); }
  finally {client.release();}
});

app.post('/api/finance/expenses/:id/mark-paid', financeSession, async (req,res) => {
  try {
    await financeTablesReady;
    const b=req.body||{}, mode=String(b.paymentMode||'').toUpperCase();
    if(!['CASH','BANK_TRANSFER','UPI','CHEQUE','OTHER'].includes(mode)) return res.status(400).json({error:'Select a valid payment mode.'});
    const ref=String(b.paymentReference||'').trim().slice(0,120);
    const proof=String(b.paymentProofPath||'');
    if(!ref) return res.status(400).json({error:'Payment reference / transaction ID is required.'});
    if(proof && !proof.startsWith('expense-bills/')) return res.status(400).json({error:'Invalid payment proof attachment.'});
    const r=await pool.query(`UPDATE nsf_finance_expenses SET status='PAID',payment_mode=$2,payment_reference=$3,payment_proof_path=$4,paid_by=$5,paid_at=NOW(),updated_at=NOW()
      WHERE id=$1 AND status='APPROVED' RETURNING *`,[req.params.id,mode,ref,proof||null,req.userRole]);
    if(!r.rows.length) return res.status(409).json({error:'Only an approved expense can be marked paid.'});
    await financeAudit(req,'EXPENSE_MARKED_PAID','expense',r.rows[0].id,{amount:r.rows[0].amount,reference:ref});
    return res.json({expense:r.rows[0]});
  } catch(e) { console.error('FINANCE EXPENSE PAID ERROR:',e); return res.status(500).json({error:'Payment status could not be updated.'}); }
});

app.get('/api/finance/accounts', financeSession, async (req,res) => {
  try { await financeTablesReady; const r=await pool.query('SELECT id,account_name,account_type,bank_name,account_last4,opening_balance,active,created_at FROM nsf_finance_accounts ORDER BY id'); return res.json({accounts:r.rows}); }
  catch(e){console.error('FINANCE ACCOUNTS ERROR:',e);return res.status(500).json({error:'Accounts could not be loaded.'});}
});
app.post('/api/finance/accounts', financeSession, financeAdmin, async (req,res) => {
  try {
    await financeTablesReady;
    const b=req.body||{}, name=String(b.accountName||'').trim().slice(0,100), type=String(b.accountType||'').toUpperCase();
    const allowed=['CASH','BANK','UPI','ONLINE_CLEARING','OTHER'];
    const opening=Number(b.openingBalance||0);
    if(name.length<2||!allowed.includes(type)||!Number.isFinite(opening)||opening<0||opening>100000000) return res.status(400).json({error:'Valid account name, type and opening balance are required.'});
    const last4=String(b.accountLast4||'').replace(/\D/g,'').slice(-4);
    const r=await pool.query('INSERT INTO nsf_finance_accounts(account_name,account_type,bank_name,account_last4,opening_balance,created_by) VALUES($1,$2,$3,$4,$5,$6) RETURNING id,account_name,account_type,bank_name,account_last4,opening_balance,active',
      [name,type,String(b.bankName||'').slice(0,100)||null,last4||null,opening,req.userRole]);
    await financeAudit(req,'ACCOUNT_CREATED','account',r.rows[0].id,{accountName:name,type});
    return res.status(201).json({account:r.rows[0]});
  } catch(e){console.error('FINANCE ACCOUNT CREATE ERROR:',e);return res.status(500).json({error:'Account could not be created.'});}
});

app.post('/api/finance/accounts/:id/toggle', financeSession, financeAdmin, async (req,res) => {
  try {
    await financeTablesReady;
    const r=await pool.query('UPDATE nsf_finance_accounts SET active=NOT active,updated_at=NOW() WHERE id=$1 RETURNING id,account_name,active',[req.params.id]);
    if(!r.rows.length)return res.status(404).json({error:'Account not found.'});
    await financeAudit(req,'ACCOUNT_STATUS_CHANGED','account',req.params.id,{active:r.rows[0].active});
    return res.json({account:r.rows[0]});
  } catch(e){console.error('FINANCE ACCOUNT STATUS ERROR:',e);return res.status(500).json({error:'Account status could not be changed.'});}
});

app.get('/api/finance/ledger', financeSession, async (req,res) => {
  try {
    await Promise.all([financeTablesReady,donationsTableReady]);
    const r=await pool.query(`
      SELECT * FROM (
        SELECT 'DONATION'::text AS entry_type, d.id::text AS entry_id, d.receipt_no AS reference_no,
          d.donor_name AS party, 'Donation'::text AS category, d.amount::numeric(14,2) AS amount,
          'INCOME'::text AS direction, COALESCE(d.payment_time,d.created_at)::date AS entry_date,
          d.payment_status AS status, d.order_id AS note
        FROM donations d WHERE d.payment_status='PAID'
        UNION ALL
        SELECT 'OTHER_INCOME', i.id::text, i.receipt_no, i.payer_name, i.category, i.amount,
          'INCOME', i.income_date, 'RECEIVED', COALESCE(i.reference_no,i.notes,'')
        FROM nsf_finance_income i
        UNION ALL
        SELECT 'EXPENSE', e.id::text, e.expense_no, e.vendor_name, e.category, e.amount,
          'EXPENSE', e.expense_date, e.status, COALESCE(e.payment_reference,e.description)
        FROM nsf_finance_expenses e WHERE e.status='PAID'
      ) ledger ORDER BY entry_date DESC LIMIT 2000`);
    return res.set('Cache-Control','no-store').json({entries:r.rows});
  } catch(e){console.error('FINANCE LEDGER ERROR:',e);return res.status(500).json({error:'Ledger could not be loaded.'});}
});

app.get('/api/finance/reports', financeSession, async (req,res) => {
  try {
    await Promise.all([financeTablesReady,donationsTableReady]);
    const from=financeDate(req.query.from)||'2000-01-01', to=financeDate(req.query.to)||'2099-12-31';
    const r=await pool.query(`
      SELECT category, direction, COUNT(*)::int AS count, COALESCE(SUM(amount),0)::numeric(14,2) AS total
      FROM (
        SELECT 'Donation'::text AS category,'INCOME'::text AS direction,amount,COALESCE(payment_time,created_at)::date AS d FROM donations WHERE payment_status='PAID'
        UNION ALL SELECT category,'INCOME',amount,income_date FROM nsf_finance_income
        UNION ALL SELECT category,'EXPENSE',amount,expense_date FROM nsf_finance_expenses WHERE status='PAID'
      ) x WHERE d BETWEEN $1::date AND $2::date GROUP BY category,direction ORDER BY direction,category`,[from,to]);
    return res.json({from,to,rows:r.rows});
  } catch(e){console.error('FINANCE REPORT ERROR:',e);return res.status(500).json({error:'Financial report could not be generated.'});}
});

app.get('/api/finance/bank-lines', financeSession, async (req,res) => {
  try {await financeTablesReady;const r=await pool.query('SELECT * FROM nsf_finance_bank_lines ORDER BY statement_date DESC,id DESC LIMIT 2000');return res.json({lines:r.rows});}
  catch(e){console.error('FINANCE BANK LINES ERROR:',e);return res.status(500).json({error:'Bank statement records could not be loaded.'});}
});
app.post('/api/finance/bank-lines/import', financeSession, async (req,res) => {
  const client=await pool.connect();
  try {
    await financeTablesReady;
    const rows=Array.isArray(req.body?.rows)?req.body.rows:[];
    if(!rows.length||rows.length>2000) return res.status(400).json({error:'Upload between 1 and 2,000 statement rows.'});
    await client.query('BEGIN');
    let count=0;
    for(const row of rows){
      const date=financeDate(row.date), amount=Number(row.amount), description=String(row.description||'').trim().slice(0,1000);
      if(!date||!Number.isFinite(amount)||amount===0||Math.abs(amount)>100000000||!description) continue;
      await client.query('INSERT INTO nsf_finance_bank_lines(statement_date,description,amount,reference_no,imported_by) VALUES($1,$2,$3,$4,$5)',
        [date,description,amount,String(row.reference||'').slice(0,140)||null,req.userRole]);
      count++;
    }
    await client.query('COMMIT');
    await financeAudit(req,'BANK_STATEMENT_IMPORTED','bank_statement',null,{rows:count});
    return res.status(201).json({ok:true,imported:count});
  } catch(e){try{await client.query('ROLLBACK');}catch{}console.error('FINANCE BANK IMPORT ERROR:',e);return res.status(500).json({error:'Bank statement could not be imported.'});}
  finally{client.release();}
});
app.post('/api/finance/bank-lines/:id/match', financeSession, async (req,res) => {
  try {
    await financeTablesReady;
    const b=req.body||{}, type=String(b.entryType||'').toUpperCase(), id=Number(b.entryId);
    if(!['DONATION','OTHER_INCOME','EXPENSE'].includes(type)||!Number.isSafeInteger(id)||id<1) return res.status(400).json({error:'Select a valid ledger entry.'});
    const line=(await pool.query('SELECT * FROM nsf_finance_bank_lines WHERE id=$1 AND status=\'UNMATCHED\'',[req.params.id])).rows[0];
    if(!line) return res.status(404).json({error:'Unmatched bank line not found.'});
    let actual;
    if(type==='DONATION') actual=(await pool.query("SELECT amount FROM donations WHERE id=$1 AND payment_status='PAID'",[id])).rows[0]?.amount;
    if(type==='OTHER_INCOME') actual=(await pool.query('SELECT amount FROM nsf_finance_income WHERE id=$1',[id])).rows[0]?.amount;
    if(type==='EXPENSE') actual=(await pool.query("SELECT amount FROM nsf_finance_expenses WHERE id=$1 AND status='PAID'",[id])).rows[0]?.amount;
    if(actual===undefined||Math.round(Number(actual)*100)!==Math.round(Math.abs(Number(line.amount))*100)) return res.status(409).json({error:'Bank line amount does not match the selected paid ledger entry.'});
    const expectedDirection=type==='EXPENSE'?'debit':'credit';
    const description=String(line.description||'').toLowerCase();
    if((Number(line.amount)<0)!==(expectedDirection==='debit')) return res.status(409).json({error:'Bank line direction does not match the selected ledger entry.'});
    const r=await pool.query("UPDATE nsf_finance_bank_lines SET status='MATCHED',matched_type=$2,matched_id=$3 WHERE id=$1 AND status='UNMATCHED' RETURNING *",[req.params.id,type,id]);
    if(!r.rows.length)return res.status(409).json({error:'Bank line was matched by another request.'});
    await financeAudit(req,'BANK_LINE_MATCHED','bank_line',req.params.id,{entryType:type,entryId:id});
    return res.json({line:r.rows[0]});
  } catch(e){console.error('FINANCE BANK MATCH ERROR:',e);return res.status(500).json({error:'Bank line could not be matched.'});}
});
app.post('/api/finance/bank-lines/:id/ignore', financeSession, financeAdmin, async (req,res) => {
  try {const r=await pool.query("UPDATE nsf_finance_bank_lines SET status='IGNORED' WHERE id=$1 AND status='UNMATCHED' RETURNING *",[req.params.id]);if(!r.rows.length)return res.status(404).json({error:'Unmatched bank line not found.'});await financeAudit(req,'BANK_LINE_IGNORED','bank_line',req.params.id,{});return res.json({line:r.rows[0]});}
  catch(e){console.error('FINANCE BANK IGNORE ERROR:',e);return res.status(500).json({error:'Bank line could not be ignored.'});}
});

app.get('/api/finance/audit', financeSession, async (req,res) => {
  try {await financeTablesReady;const r=await pool.query('SELECT id,actor_role,action,entity_type,entity_id,details,created_at FROM nsf_finance_audit_logs ORDER BY created_at DESC LIMIT 500');return res.json({logs:r.rows});}
  catch(e){console.error('FINANCE AUDIT ERROR:',e);return res.status(500).json({error:'Audit history could not be loaded.'});}
});

/* Inventory Management (Treasurer / Finance panel) */
try { require('./nsf-inventory-routes')({ app, pool, financeSession, financeAdmin }); } catch (e) { console.error('NSF INVENTORY NOT LOADED:', e.message); }

/* Admin Approval Module (Treasurer / Secretary / Education / Coordinator requests) */
try { require('./nsf-approvals-routes')({ app, pool, sessions }); } catch (e) { console.error('NSF APPROVALS NOT LOADED:', e.message); }

/* =========================================================
   START SERVER
   ========================================================= */

// Hostinger expects the HTTP listener to start immediately. Do not wait for
// Supabase/PostgreSQL DDL or schema initialization before calling listen().
/* AK-SA Student Credentials: separately protected admin-only feature */
const aksSessions = new Map();
const AKSA_TTL = 30 * 60 * 1000;
function requireAKSA(req,res,next){
  const h=req.headers.authorization||''; const t=h.startsWith('Bearer ')?h.slice(7):'';
  const exp=t&&aksSessions.get(t);
  if(!exp||exp<Date.now()){if(t)aksSessions.delete(t);return res.status(401).json({error:'AK-SA session expired. Login again.'});}
  next();
}
app.post('/api/aksa/login', authLimiter, (req,res)=>{
  const u=String((req.body||{}).username||''), p=String((req.body||{}).password||'');
  if(!process.env.AKSA_USERNAME||!process.env.AKSA_PASSWORD){return res.status(503).json({error:'AK-SA credentials are not configured in backend environment.'});}
  if(u!==process.env.AKSA_USERNAME||p!==process.env.AKSA_PASSWORD)return res.status(401).json({error:'Invalid AK-SA credentials'});
  const t=crypto.randomBytes(32).toString('hex');aksSessions.set(t,Date.now()+AKSA_TTL);return res.json({token:t,expiresIn:AKSA_TTL});
});
app.post('/api/aksa/logout',requireAKSA,(req,res)=>{const h=req.headers.authorization||'';aksSessions.delete(h.startsWith('Bearer ')?h.slice(7):'');res.json({ok:true});});
app.get('/api/aksa/students',requireAKSA,async(req,res)=>{
 try{await Promise.all([studentAccountsTableReady,internshipTableReady]);
 const q=String(req.query.q||'').trim().slice(0,100);const like='%'+q.replace(/[\\%_]/g,'\\$&')+'%';
 const result=await pool.query(`SELECT a.id,a.username,a.email,a.public_id,a.internship_id,a.created_at,COALESCE(i.data->>'studentName',i.data->>'name',a.username) AS student_name,COALESCE(i.data->>'mobile',i.data->>'phone','') AS phone,COALESCE(i.data->>'collegeName',i.data->>'educationCollege','') AS college FROM internship_student_accounts a LEFT JOIN internships i ON i.id=a.internship_id WHERE ($1='' OR a.username ILIKE $2 OR a.email ILIKE $2 OR COALESCE(i.data->>'studentName',i.data->>'name',a.username) ILIKE $2 OR COALESCE(i.data->>'mobile',i.data->>'phone','') ILIKE $2 OR CAST(a.id AS TEXT) ILIKE $2) ORDER BY a.created_at DESC LIMIT 200`,[q,like]);
 return res.json({students:result.rows});}catch(e){console.error('AK-SA list error',e);return res.status(500).json({error:'Student accounts could not be loaded.'});}
});
app.post('/api/aksa/students/:id/reset-password',requireAKSA,async(req,res)=>{
 try{await studentAccountsTableReady;const id=Number(req.params.id);if(!Number.isSafeInteger(id)||id<1)return res.status(400).json({error:'Invalid student ID'});
 const generated='NSF-'+crypto.randomBytes(9).toString('base64url')+'!';const salt=crypto.randomBytes(16).toString('hex');const hash=await hashStudentPassword(generated,salt);
 const upd=await pool.query('UPDATE internship_student_accounts SET password_salt=$1,password_hash=$2,updated_at=NOW() WHERE id=$3 RETURNING id,username,email',[salt,hash,id]);if(!upd.rowCount)return res.status(404).json({error:'Student account not found'});
 return res.json({ok:true,student:upd.rows[0],temporaryPassword:generated});}catch(e){console.error('AK-SA reset error',e);return res.status(500).json({error:'Password reset failed'});}
});


/* JAN-SAMADHAN module: safe additive schema + routes */
const janSamadhanReady = (async () => {
  await pool.query(`CREATE TABLE IF NOT EXISTS nsf_jansamadhan_cases (
    id BIGSERIAL PRIMARY KEY,
    tracking_id VARCHAR(40) UNIQUE NOT NULL,
    applicant_name VARCHAR(100) NOT NULL,
    mobile VARCHAR(10) NOT NULL,
    email VARCHAR(150),
    state VARCHAR(80) NOT NULL,
    district VARCHAR(80) NOT NULL,
    block VARCHAR(80),
    village VARCHAR(100),
    category VARCHAR(100) NOT NULL,
    title VARCHAR(180) NOT NULL,
    description TEXT NOT NULL,
    department VARCHAR(120),
    location VARCHAR(250),
    status VARCHAR(40) NOT NULL DEFAULT 'Submitted',
    admin_note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`);
  await pool.query(`CREATE INDEX IF NOT EXISTS nsf_jansamadhan_mobile_idx ON nsf_jansamadhan_cases(mobile)`);
  await pool.query(`CREATE INDEX IF NOT EXISTS nsf_jansamadhan_status_idx ON nsf_jansamadhan_cases(status)`);
  await pool.query(`CREATE TABLE IF NOT EXISTS nsf_jansamadhan_timeline (
    id BIGSERIAL PRIMARY KEY, case_id BIGINT REFERENCES nsf_jansamadhan_cases(id) ON DELETE CASCADE,
    status VARCHAR(40) NOT NULL, note TEXT, actor VARCHAR(40) NOT NULL DEFAULT 'admin',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`);
})();
function jsClean(v,n=100){return String(v||'').trim().slice(0,n);}
app.get('/jansamadhan',(req,res)=>res.sendFile(path.join(__dirname,'jansamadhan.html')));
app.post('/api/jansamadhan',publicFormLimiter,async(req,res)=>{
 try{await janSamadhanReady;const b=req.body||{};
 const name=jsClean(b.name,100),mobile=jsClean(b.mobile,10),email=jsClean(b.email,150),state=jsClean(b.state,80),district=jsClean(b.district,80),category=jsClean(b.category,100),title=jsClean(b.title,180),description=jsClean(b.description,5000);
 if(!b.consent||!name||!/^[0-9]{10}$/.test(mobile)||!state||!district||!category||!title||description.length<10)return res.status(400).json({error:'Required fields, valid mobile and consent are required.'});
 const year=new Date().getFullYear();let trackingId;let inserted;
 for(let attempt=0;attempt<5;attempt++){trackingId=`NSF-JS-${year}-${String(Math.floor(Math.random()*900000)+100000).padStart(6,'0')}`;
 inserted=await pool.query(`INSERT INTO nsf_jansamadhan_cases(tracking_id,applicant_name,mobile,email,state,district,block,village,category,title,description,department,location) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) ON CONFLICT(tracking_id) DO NOTHING RETURNING id,tracking_id,status,created_at`,[trackingId,name,mobile,email||null,state,district,jsClean(b.block,80)||null,jsClean(b.village,100)||null,category,title,description,jsClean(b.department,120)||null,jsClean(b.location,250)||null]);if(inserted.rowCount)break;}
 if(!inserted?.rowCount)return res.status(500).json({error:'Tracking ID could not be created. Please retry.'});
 await pool.query('INSERT INTO nsf_jansamadhan_timeline(case_id,status,note,actor) VALUES($1,$2,$3,$4)',[inserted.rows[0].id,'Submitted','Request submitted','public']);
 res.status(201).json({trackingId:inserted.rows[0].tracking_id,status:inserted.rows[0].status});
 }catch(e){console.error('JanSamadhan submit error:',e.message);res.status(500).json({error:'Request could not be saved. Please try again later.'});}
});
app.post('/api/jansamadhan/track',publicFormLimiter,async(req,res)=>{
 try{await janSamadhanReady;const id=jsClean(req.body?.trackingId,40),mobile=jsClean(req.body?.mobile,10);
 const q=await pool.query(`SELECT tracking_id,status,category,title,created_at FROM nsf_jansamadhan_cases WHERE tracking_id=$1 AND mobile=$2`,[id,mobile]);
 if(!q.rowCount)return res.status(404).json({error:'Tracking ID or mobile number not matched.'});const r=q.rows[0];res.json({trackingId:r.tracking_id,status:r.status,category:r.category,title:r.title,createdAt:r.created_at});
 }catch(e){console.error('JanSamadhan tracking error:',e.message);res.status(500).json({error:'Tracking lookup unavailable.'});}
});
app.get('/api/admin/jansamadhan',requireAdmin,async(req,res)=>{
 try{await janSamadhanReady;const q=await pool.query(`SELECT id,tracking_id,applicant_name,mobile,email,state,district,block,village,category,title,description,department,location,status,admin_note,created_at,updated_at FROM nsf_jansamadhan_cases ORDER BY created_at DESC LIMIT 500`);res.json({cases:q.rows});}
 catch(e){console.error('JanSamadhan admin list error:',e.message);res.status(500).json({error:'Cases unavailable.'});}
});
app.post('/api/admin/jansamadhan/:id/status',requireAdmin,async(req,res)=>{
 try{await janSamadhanReady;const allowed=['Submitted','Verification Pending','Verified','Under NSF Review','Assistance in Progress','Government Portal Referral','Follow-up Required','Resolved','Closed','Rejected'];const status=jsClean(req.body?.status,40),note=jsClean(req.body?.note,2000);if(!allowed.includes(status))return res.status(400).json({error:'Invalid status'});
 const q=await pool.query('UPDATE nsf_jansamadhan_cases SET status=$2,admin_note=$3,updated_at=NOW() WHERE id=$1 RETURNING id,tracking_id,status',[req.params.id,status,note||null]);if(!q.rowCount)return res.status(404).json({error:'Case not found'});
 await pool.query('INSERT INTO nsf_jansamadhan_timeline(case_id,status,note,actor) VALUES($1,$2,$3,$4)',[q.rows[0].id,status,note||null,req.userRole||'admin']);res.json({case:q.rows[0]});
 }catch(e){console.error('JanSamadhan status error:',e.message);res.status(500).json({error:'Status update failed.'});}
});
app.get('/api/admin/jansamadhan/:id/timeline',requireAdmin,async(req,res)=>{
 try{await janSamadhanReady;const q=await pool.query('SELECT status,note,actor,created_at FROM nsf_jansamadhan_timeline WHERE case_id=$1 ORDER BY created_at',[req.params.id]);res.json({timeline:q.rows});}
 catch(e){console.error('JanSamadhan timeline error:',e.message);res.status(500).json({error:'Timeline unavailable.'});}
});

process.on('uncaughtException', (e) => { console.error('UNCAUGHT', e); if (global.nsfPanels) global.nsfPanels.logError('process', '', '', '', 500, 'uncaughtException: ' + (e && e.message)); });
process.on('unhandledRejection', (e) => { console.error('UNHANDLED REJECTION', e); if (global.nsfPanels) global.nsfPanels.logError('process', '', '', '', 500, 'unhandledRejection: ' + (e && e.message ? e.message : e)); });

// Make sure the compact list tables behind the admin lists exist, are in sync and back-filled.
nsfStability.setupListSidecars(pool, Promise.all([internshipTableReady, projectSubmissionTableReady]));

const server = app.listen(PORT, () => {
  console.log('======================================');
  console.log('Nisha Seva backend running');
  console.log(`Port: ${PORT}`);
  console.log('Admin panel: /admin');
  console.log(`Volunteer verification: ${PUBLIC_BASE_URL}/verify/volunteer/<code>`);
  console.log('Student internship API: /api/internships');
  console.log('======================================');
});

/* Hostinger (LiteSpeed) stops a Node app that has seen no request for 300 seconds ("lsnode: no request in 300 seconds, exit").
   Every 2 minutes the app calls its own public address: this counts as traffic (so the app never sleeps) and, one by one,
   refreshes the public-page caches so visitors never wait for the database. Results are written to the runtime log as [KEEPALIVE]. */
if (!process.env.NSF_NO_KEEPALIVE) {
  const base = (process.env.KEEPALIVE_BASE || PUBLIC_BASE_URL).replace(/\/$/, '');
  const paths = ['/api/health', '/api/public-impact-stats', '/api/public/donor-wall', '/api/public/transparency', '/api/public/impact', '/api/programs', '/api/events', '/api/gallery', '/api/public/members', '/api/public/site-settings'];
  let runs = 0, busy = false, lastOk = true;
  const warm = async () => {
    if (busy) return; busy = true; runs++;
    let ok = 0, failed = 0, firstErr = '';
    for (const p of paths) {
      try { const r = await fetch(base + p, { headers: { 'user-agent': 'nsf-keepalive', 'x-nsf-warm': '1' }, signal: AbortSignal.timeout(20000) }); if (r.status < 500) ok++; else { failed++; firstErr = firstErr || (p + ' -> ' + r.status); } await r.arrayBuffer().catch(() => {}); }
      catch (e) { failed++; firstErr = firstErr || (p + ' -> ' + ((e && (e.cause && e.cause.code || e.name)) || 'error')); }
    }
    if (runs <= 3 || failed || !lastOk) console.log('[KEEPALIVE] ' + base + ' ok=' + ok + ' failed=' + failed + (firstErr ? ' first=' + firstErr : ''));
    lastOk = !failed; busy = false;
  };
  setTimeout(warm, 5000).unref();
  setInterval(warm, 2 * 60 * 1000).unref();
}

// Database schema initialization continues in the background. Routes that
// depend on a schema already await their corresponding *Ready promise.
Promise.all([
  secretaryTableReady,
  internshipTableReady,
  projectSubmissionTableReady,
  studentAccountsTableReady,
  passwordResetTableReady,
  donationsTableReady,
  communityRequestsTableReady,
  financeTablesReady
]).then(() => {
  console.log('[STARTUP] Database schema initialization completed.');
}).catch((error) => {
  // Keep the HTTP process alive so Hostinger does not restart-loop the app.
  // The affected database-backed routes will report their own errors.
  console.error('[STARTUP] Database schema initialization failed:', error.message || error);
});

server.on('error', (error) => {
  console.error('[SERVER LISTEN ERROR]:', error);
});

/* ADDITIVE NSF SevaConnect + GramVikas Intelligence */
const nsfExtraReady=(async()=>{
 await pool.query(`CREATE TABLE IF NOT EXISTS nsf_sevaconnect_requests(id BIGSERIAL PRIMARY KEY, code TEXT UNIQUE, name TEXT, mobile TEXT, district TEXT, village TEXT, category TEXT, details TEXT, request_type TEXT DEFAULT 'help', status TEXT DEFAULT 'Submitted', admin_note TEXT, created_at TIMESTAMPTZ DEFAULT NOW(), updated_at TIMESTAMPTZ DEFAULT NOW())`);
 await pool.query(`CREATE TABLE IF NOT EXISTS nsf_sevaconnect_volunteers(id BIGSERIAL PRIMARY KEY, name TEXT, mobile TEXT, district TEXT, skills TEXT, availability TEXT, status TEXT DEFAULT 'Submitted', created_at TIMESTAMPTZ DEFAULT NOW())`);
 await pool.query(`CREATE TABLE IF NOT EXISTS nsf_gramvillage(id BIGSERIAL PRIMARY KEY, village TEXT NOT NULL, district TEXT NOT NULL, block TEXT, population TEXT, description TEXT, created_at TIMESTAMPTZ DEFAULT NOW(), UNIQUE(village,district))`);
 await pool.query(`CREATE TABLE IF NOT EXISTS nsf_gramvikas_items(id BIGSERIAL PRIMARY KEY, village_id BIGINT REFERENCES nsf_gramvillage(id) ON DELETE CASCADE, type TEXT NOT NULL, title TEXT NOT NULL, details TEXT, status TEXT DEFAULT 'Submitted', budget TEXT, progress INTEGER DEFAULT 0, created_at TIMESTAMPTZ DEFAULT NOW(), updated_at TIMESTAMPTZ DEFAULT NOW())`);
})();
const extraClean=(v,n=1000)=>String(v||'').trim().replace(/[<>]/g,'').slice(0,n);
app.get('/seva-connect',(req,res)=>res.sendFile(path.join(__dirname,'seva-connect.html')));
app.get('/gramvikas',(req,res)=>res.sendFile(path.join(__dirname,'gramvikas.html')));
app.post('/api/sevaconnect/request',publicFormLimiter,async(req,res)=>{try{await nsfExtraReady;const b=req.body||{},name=extraClean(b.name,100),mobile=extraClean(b.mobile,20),district=extraClean(b.district,100),category=extraClean(b.category,80),details=extraClean(b.details,2000);if(!name||!mobile||!district||!category||details.length<10)return res.status(400).json({error:'Please complete required fields.'});const code='SC-'+Date.now().toString(36).toUpperCase();const q=await pool.query(`INSERT INTO nsf_sevaconnect_requests(code,name,mobile,district,village,category,details,request_type) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING code,status`,[code,name,mobile,district,extraClean(b.village,100),category,details,extraClean(b.request_type,20)||'help']);res.json({success:true,request:q.rows[0]});}catch(e){console.error('SevaConnect submit:',e.message);res.status(500).json({error:'Could not save request.'});}});
app.post('/api/sevaconnect/volunteer',publicFormLimiter,async(req,res)=>{try{await nsfExtraReady;const b=req.body||{};if(!extraClean(b.name,100)||!extraClean(b.mobile,20)||!extraClean(b.district,100))return res.status(400).json({error:'Name, mobile and district are required.'});await pool.query(`INSERT INTO nsf_sevaconnect_volunteers(name,mobile,district,skills,availability) VALUES($1,$2,$3,$4,$5)`,[extraClean(b.name,100),extraClean(b.mobile,20),extraClean(b.district,100),extraClean(b.skills,500),extraClean(b.availability,200)]);res.json({success:true,message:'Volunteer application received.'});}catch(e){res.status(500).json({error:'Could not save volunteer application.'});}});
app.get('/api/sevaconnect/stats',async(req,res)=>{try{await nsfExtraReady;const q=await pool.query(`SELECT status,count(*)::int n FROM nsf_sevaconnect_requests GROUP BY status`);res.json({stats:q.rows});}catch(e){res.status(500).json({error:'Stats unavailable'});}});
app.get('/api/admin/sevaconnect',requireAdmin,async(req,res)=>{try{await nsfExtraReady;const [a,b]=await Promise.all([pool.query(`SELECT * FROM nsf_sevaconnect_requests ORDER BY created_at DESC LIMIT 500`),pool.query(`SELECT * FROM nsf_sevaconnect_volunteers ORDER BY created_at DESC LIMIT 300`)]);res.json({requests:a.rows,volunteers:b.rows});}catch(e){res.status(500).json({error:'SevaConnect data unavailable'});}});
app.post('/api/admin/sevaconnect/:id/status',requireAdmin,async(req,res)=>{try{await nsfExtraReady;const status=extraClean(req.body.status,60),note=extraClean(req.body.note,1500);const q=await pool.query(`UPDATE nsf_sevaconnect_requests SET status=$2,admin_note=$3,updated_at=NOW() WHERE id=$1 RETURNING id,code,status`,[req.params.id,status,note]);if(!q.rowCount)return res.status(404).json({error:'Request not found'});res.json({request:q.rows[0]});}catch(e){res.status(500).json({error:'Update failed'});}});
app.get('/api/gramvikas',async(req,res)=>{try{await nsfExtraReady;const v=await pool.query(`SELECT * FROM nsf_gramvillage ORDER BY district,village`);const i=await pool.query(`SELECT i.*,v.village,v.district FROM nsf_gramvikas_items i JOIN nsf_gramvillage v ON v.id=i.village_id ORDER BY i.created_at DESC LIMIT 500`);res.json({villages:v.rows,items:i.rows});}catch(e){res.status(500).json({error:'GramVikas data unavailable'});}});
app.post('/api/gramvikas/village',publicFormLimiter,async(req,res)=>{try{await nsfExtraReady;const b=req.body||{},v=extraClean(b.village,120),d=extraClean(b.district,120);if(!v||!d)return res.status(400).json({error:'Village and district required'});const q=await pool.query(`INSERT INTO nsf_gramvillage(village,district,block,population,description) VALUES($1,$2,$3,$4,$5) ON CONFLICT(village,district) DO UPDATE SET block=EXCLUDED.block,population=EXCLUDED.population,description=EXCLUDED.description RETURNING id`,[v,d,extraClean(b.block,120),extraClean(b.population,50),extraClean(b.description,1000)]);res.json({success:true,village_id:q.rows[0].id});}catch(e){res.status(500).json({error:'Village save failed'});}});
app.post('/api/gramvikas/item',publicFormLimiter,async(req,res)=>{try{await nsfExtraReady;const b=req.body||{},vid=Number(b.village_id),type=extraClean(b.type,50),title=extraClean(b.title,180);if(!vid||!type||!title)return res.status(400).json({error:'Village, type and title required'});const q=await pool.query(`INSERT INTO nsf_gramvikas_items(village_id,type,title,details,budget,progress) VALUES($1,$2,$3,$4,$5,$6) RETURNING id`,[vid,type,title,extraClean(b.details,2000),extraClean(b.budget,100),Math.max(0,Math.min(100,Number(b.progress)||0))]);res.json({success:true,item_id:q.rows[0].id});}catch(e){res.status(500).json({error:'Item save failed'});}});
app.get('/api/admin/gramvikas',requireAdmin,async(req,res)=>{try{await nsfExtraReady;const v=await pool.query(`SELECT * FROM nsf_gramvillage ORDER BY district,village`);const i=await pool.query(`SELECT i.*,v.village,v.district FROM nsf_gramvikas_items i JOIN nsf_gramvillage v ON v.id=i.village_id ORDER BY i.created_at DESC LIMIT 500`);res.json({villages:v.rows,items:i.rows});}catch(e){res.status(500).json({error:'Admin data unavailable'});}});
app.post('/api/admin/gramvikas/item/:id',requireAdmin,async(req,res)=>{try{await nsfExtraReady;const b=req.body||{};const q=await pool.query(`UPDATE nsf_gramvikas_items SET status=$2,progress=$3,details=$4,updated_at=NOW() WHERE id=$1 RETURNING id,status,progress`,[req.params.id,extraClean(b.status,60),Math.max(0,Math.min(100,Number(b.progress)||0)),extraClean(b.details,2000)]);if(!q.rowCount)return res.status(404).json({error:'Item not found'});res.json({item:q.rows[0]});}catch(e){res.status(500).json({error:'Update failed'});}});
