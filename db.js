const { Pool } = require('pg');

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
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
}

module.exports = { pool, init };
