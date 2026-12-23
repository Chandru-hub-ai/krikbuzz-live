const { Pool } = require('pg');

// Accepts the value even if it was pasted with quotes or a leading "psql"
const raw = process.env.DATABASE_URL || '';
const url = (raw.match(/postgres(ql)?:\/\/[^\s'"]+/) || [])[0];
if (!url) {
  console.error(raw
    ? 'DATABASE_URL is set but is not a postgresql:// string'
    : 'DATABASE_URL is missing. Add it in Render > Environment');
  process.exit(1);
}
if (url.includes('****')) {
  console.error('DATABASE_URL has a masked password (****). Copy it again from Neon');
  process.exit(1);
}

const pool = new Pool({ connectionString: url });
// Neon closes idle connections; without this the server would crash
pool.on('error', e => console.error('DB:', e.message));

async function init() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS balls (
      match_id TEXT, seq INT, game INT, innings INT,
      over_no INT, ball_no INT, batter TEXT, bowler TEXT,
      runs INT, extras INT, legal BOOLEAN, wicket BOOLEAN,
      PRIMARY KEY (match_id, seq)
    )`);
  await pool.query('ALTER TABLE balls ADD COLUMN IF NOT EXISTS commentary TEXT');
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'fan' CHECK (role IN ('fan','admin'))
    )`);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS predictions (
      user_id INT NOT NULL REFERENCES users(id), match_id TEXT NOT NULL,
      game INT NOT NULL, innings INT NOT NULL, over_no INT NOT NULL,
      bucket INT NOT NULL, points INT,
      PRIMARY KEY (user_id, match_id, game, innings, over_no)
    )`);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS chat (
      id SERIAL PRIMARY KEY, match_id TEXT NOT NULL,
      name TEXT NOT NULL, text TEXT NOT NULL
    )`);
}

module.exports = { pool, init };
