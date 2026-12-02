'use strict';

const { Pool } = require('pg');

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is required. Configure it in your environment; never commit credentials.');
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  // Keep the pool deliberately small for Supabase Session Pooler.
  max: Math.min(8, Math.max(1, Number.parseInt(process.env.PGPOOL_MAX || '5', 10) || 5)),
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
  // Bound slow statements and abandoned transactions so a stalled request
  // cannot occupy one of the few available pool connections indefinitely.
  // Hostinger's proxy answers with a 504 after roughly 30-60 s, so a query that
  // is still running after 20 s is already useless: stop it and free the connection.
  statement_timeout: Number.parseInt(process.env.PG_STATEMENT_TIMEOUT_MS || '20000', 10) || 20000,
  query_timeout: Number.parseInt(process.env.PG_QUERY_TIMEOUT_MS || '24000', 10) || 24000,
  idle_in_transaction_session_timeout: 15000,
  keepAlive: true,
  keepAliveInitialDelayMillis: 10000,
  application_name: 'nisha-seva-backend',
  ...(process.env.PGSSLMODE === 'require'
    ? { ssl: { rejectUnauthorized: process.env.PGSSL_REJECT_UNAUTHORIZED !== 'false' } }
    : {})
});

pool.on('error', (error) => {
  console.error('Unexpected PostgreSQL pool error:', error.message);
});

const ready = pool.query(`
  CREATE TABLE IF NOT EXISTS nsf_app_state (
    id SMALLINT PRIMARY KEY CHECK (id = 1),
    data JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )
`).then(() => pool.query(`
  INSERT INTO nsf_app_state (id, data)
  VALUES (1, '{}'::jsonb)
  ON CONFLICT (id) DO NOTHING
`)).then(() => undefined);

let writeQueue = Promise.resolve();

async function readDB() {
  await ready;
  const result = await pool.query('SELECT data FROM nsf_app_state WHERE id = 1');
  return result.rows[0]?.data && typeof result.rows[0].data === 'object'
    ? result.rows[0].data
    : {};
}

// Read only one collection from the JSONB document for list endpoints.
// This preserves the existing schema and records while avoiding transfer and
// parsing of unrelated collections on every Admin Panel tab load.
async function readCollection(name) {
  if (typeof name !== 'string' || !/^[a-zA-Z][a-zA-Z0-9_]{0,63}$/.test(name)) {
    throw new TypeError('Invalid collection name');
  }
  await ready;
  const result = await pool.query(
    `SELECT COALESCE(data -> $1, '[]'::jsonb) AS items FROM nsf_app_state WHERE id = 1`,
    [name]
  );
  const items = result.rows[0]?.items;
  return Array.isArray(items) ? items : [];
}

/*
 * The existing CRUD handlers read the complete collection object and then
 * write it back. Serialize writes in this Node process so overlapping admin
 * saves do not overwrite each other. For horizontal scaling, replace this
 * legacy whole-document interface with row-level CRUD operations.
 */
async function writeDB(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new TypeError('writeDB expects a collection object');
  }
  const snapshot = JSON.stringify(data);
  const operation = writeQueue.then(async () => {
    await ready;
    await pool.query(
      'UPDATE nsf_app_state SET data = $1::jsonb, updated_at = NOW() WHERE id = 1',
      [snapshot]
    );
  });
  writeQueue = operation.catch(() => undefined);
  return operation;
}

function nextId(items) {
  if (!Array.isArray(items) || items.length === 0) return 1;
  let max = 0;
  for (const item of items) {
    const id = Number(item?.id);
    if (Number.isSafeInteger(id) && id > max) max = id;
  }
  return max + 1;
}

module.exports = { pool, readDB, readCollection, writeDB, nextId };
