const express = require('express');
const { pool, init } = require('./db');
const simulator = require('./simulator');
const hub = require('./hub');
const auth = require('./auth');
const ai = require('./ai');
const predictions = require('./predictions');
const chat = require('./chat');

const app = express();
app.use(express.json());
app.use(express.static('public'));

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
app.use('/api/auth', auth.router);

app.use('/api/matches/:id', (req, res, next) =>
  req.params.id === 'demo' ? next() : res.status(404).json({ error: 'No such match' }));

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

app.use('/api/matches/:id', predictions.router);
app.use('/api/matches/:id', chat(hub.broadcast));

const asked = new Map(); // user id -> recent question times

app.post('/api/matches/:id/ask', auth.requireRole('fan', 'admin'), async (req, res) => {
  const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
  if (!question || question.length > 200)
    return res.status(400).json({ error: 'Ask a question (max 200 characters)' });
  const times = (asked.get(req.user.id) || []).filter(t => Date.now() - t < 60000);
  if (times.length >= 5) return res.status(429).json({ error: 'Too many questions. Wait a minute.' });
  asked.set(req.user.id, [...times, Date.now()]);
  try {
    const { rows } = await pool.query(
      `SELECT * FROM balls WHERE match_id=$1 AND game=
         (SELECT MAX(game) FROM balls WHERE match_id=$1) ORDER BY seq`,
      [req.params.id]);
    res.json({ answer: await ai.ask(question, rows) });
  } catch (e) {
    console.error(e.message);
    res.status(500).json({ error: 'Could not answer right now' });
  }
});

const PORT = process.env.PORT || 3000;
init().then(auth.seedAdmin).then(() => {
  const server = app.listen(PORT, () => console.log(`Server on port ${PORT}`));
  hub.attach(server, simulator.wake);
  simulator.start(ball => {
    hub.broadcast(ball);
    predictions.score(ball).catch(e => console.error(e.message));
    // Not awaited: the live feed never waits for the AI
    if (hub.count()) ai.commentary(ball, hub.broadcast).catch(e => console.error(e.message));
  }, hub.count);
}).catch(e => { console.error(e); process.exit(1); });
