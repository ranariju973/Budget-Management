// Run from backend/: DATABASE_URL=... npm run migrate:finance
require('dotenv').config({ quiet: true });
const fs = require('node:fs');
const path = require('node:path');
const { Client } = require('pg');
(async () => {
  if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL in backend/.env, or run migrations/002_manual_finance.sql in the Supabase SQL Editor.');
  const db = new Client({ connectionString: process.env.DATABASE_URL });
  try { await db.connect(); await db.query(fs.readFileSync(path.join(__dirname, '../migrations/002_manual_finance.sql'), 'utf8')); console.log('Finance migration applied. Existing monthly income was preserved.'); }
  finally { await db.end(); }
})().catch(e => { console.error(e.message); process.exitCode = 1; });
