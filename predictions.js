const express = require('express');
const { pool } = require('./db');
const auth = require('./auth');

const BUCKETS = ['0-5', '6-10', '11+'];

// Only the next over can be predicted (or the first over of the 2nd innings).
// `over` counts from 0, the same as over_no on each ball.
function isOpen(last, innings, over) {
  if (innings === last.innings) return over === last.over_no + 1 && over < 20;
  return innings === 2 && last.innings === 1 && over === 0;
}

// Scores every finished over. 10 for the right bucket, 3 for the one beside it.
async function score(ball) {
  await pool.query(`
    UPDATE predictions p SET points = COALESCE((
      SELECT CASE abs(t.actual - p.bucket) WHEN 0 THEN 10 WHEN 1 THEN 3 ELSE 0 END
      FROM (SELECT CASE WHEN SUM(runs + extras) <= 5 THEN 0
                        WHEN SUM(runs + extras) <= 10 THEN 1 ELSE 2 END AS actual,
                   COUNT(*) AS n
            FROM balls b WHERE b.match_id = p.match_id AND b.game = p.game
              AND b.innings = p.innings AND b.over_no = p.over_no) t
      WHERE t.n > 0), 0)
    WHERE p.match_id = $1 AND p.points IS NULL AND (
      (p.game, p.innings, p.over_no) < ($2::int, $3::int, $4::int)
      OR ((p.game, p.innings, p.over_no) = ($2::int, $3::int, $4::int)
          AND (SELECT COUNT(*) FROM balls b WHERE b.match_id = p.match_id AND b.game = p.game
               AND b.innings = p.innings AND b.over_no = p.over_no AND b.legal) = 6))`,
    [ball.match_id, ball.game, ball.innings, ball.over_no]);
}

const router = express.Router({ mergeParams: true });

router.post('/predictions', auth.requireRole('fan', 'admin'), async (req, res) => {
  const { innings, over, bucket } = req.body || {};
  const pick = BUCKETS.indexOf(bucket);
  if (![1, 2].includes(innings) || !Number.isInteger(over) || over < 0 || over > 19 || pick < 0)
    return res.status(400).json({ error: 'Send innings 1-2, over 0-19 and bucket 0-5, 6-10 or 11+' });
  try {
    const last = (await pool.query(
      'SELECT game, innings, over_no FROM balls WHERE match_id=$1 ORDER BY seq DESC LIMIT 1',
      [req.params.id])).rows[0];
    if (!last) return res.status(404).json({ error: 'Match has not started' });
    if (!isOpen(last, innings, over))
      return res.status(409).json({ error: 'That over is locked or not open yet' });

    // The lock is checked again inside the insert, in case a ball just landed
    const done = await pool.query(`
      INSERT INTO predictions (user_id, match_id, game, innings, over_no, bucket)
      SELECT $1::int, $2::text, $3::int, $4::int, $5::int, $6::int WHERE NOT EXISTS (
        SELECT 1 FROM balls WHERE match_id=$2 AND game=$3 AND innings=$4 AND over_no=$5)
      ON CONFLICT DO NOTHING`,
      [req.user.id, req.params.id, last.game, innings, over, pick]);
    if (!done.rowCount)
      return res.status(409).json({ error: 'Already predicted, or the over has started' });
    res.status(201).json({ prediction: { innings, over, bucket } });
  } catch (e) {
    console.error(e.message);
    res.status(500).json({ error: 'Could not save your prediction' });
  }
});

router.get('/leaderboard', async (req, res) => {
  try {
    const { rows } = await pool.query(`
      SELECT u.name, SUM(p.points)::int AS points FROM predictions p
      JOIN users u ON u.id = p.user_id
      WHERE p.match_id=$1 AND p.points IS NOT NULL
      GROUP BY u.id ORDER BY points DESC, u.name LIMIT 20`, [req.params.id]);
    res.json({ leaderboard: rows.map((r, i) => ({ rank: i + 1, ...r })) });
  } catch (e) {
    console.error(e.message);
    res.status(500).json({ error: 'Could not load the leaderboard' });
  }
});

module.exports = { router, score, isOpen };
