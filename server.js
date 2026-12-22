const express = require('express');
const { pool, init } = require('./db');
const simulator = require('./simulator');
const hub = require('./hub');
const auth = require('./auth');

const app = express();
app.use(express.json());
app.use(express.static('public'));

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
app.use('/api/auth', auth.router);

// Any match request wakes the simulator
app.use('/api/matches', (req, res, next) => { simulator.wake(); next(); });

app.get('/api/matches', (req, res) => {
  res.json({ matches: [{ id: 'demo', name: 'Demo Match', status: 'live' }] });
});

app.get('/api/matches/:id/balls', async (req, res) => {
  try {
    const since = parseInt(req.query.since, 10) || 0;
    const { rows } = await pool.query(
      'SELECT * FROM balls WHERE match_id=$1 AND seq>$2 ORDER BY seq',
      [req.params.id, since]);
    res.json({ balls: rows.map(b => ({ type: 'ball', ...b })) });
  } catch (e) {
    console.error(e.message);
    res.status(500).json({ error: 'Could not load balls' });
  }
});

// All balls of the game in progress, so the scoreboard never loads old games
app.get('/api/matches/:id/current', async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT * FROM balls WHERE match_id=$1 AND game=
         (SELECT MAX(game) FROM balls WHERE match_id=$1) ORDER BY seq`,
      [req.params.id]);
    res.json({ balls: rows.map(b => ({ type: 'ball', ...b })) });
  } catch (e) {
    console.error(e.message);
    res.status(500).json({ error: 'Could not load the match' });
  }
});

app.post('/api/matches/:id/simulate', auth.requireRole('admin'), async (req, res) => {
  if (req.params.id !== 'demo') return res.status(404).json({ error: 'No such match' });
  try {
    res.json({ ball: { type: 'ball', ...(await simulator.bowl()) } });
  } catch (e) {
    console.error(e.message);
    res.status(500).json({ error: 'Could not bowl' });
  }
});

const PORT = process.env.PORT || 3000;
init().then(auth.seedAdmin).then(() => {
  const server = app.listen(PORT, () => console.log(`Server on port ${PORT}`));
  hub.attach(server, simulator.wake);
  simulator.start(hub.broadcast, hub.count);
}).catch(e => { console.error(e); process.exit(1); });
