const express = require('express');
const { pool } = require('./db');
const auth = require('./auth');
const ai = require('./ai');

// 5 messages per 10 seconds per fan. Kept in memory: one server only.
const recent = new Map();
function allow(userId, now = Date.now()) {
  const times = (recent.get(userId) || []).filter(t => now - t < 10000);
  if (times.length >= 5) return false;
  recent.set(userId, [...times, now]);
  return true;
}

module.exports = broadcast => {
  const router = express.Router({ mergeParams: true });

  router.get('/chat', async (req, res) => {
    try {
      const { rows } = await pool.query(
        'SELECT id, name, text FROM chat WHERE match_id=$1 ORDER BY id DESC LIMIT 50',
        [req.params.id]);
      res.json({ messages: rows.reverse() });
    } catch (e) {
      console.error(e.message);
      res.status(500).json({ error: 'Could not load the chat' });
    }
  });

  router.post('/chat', auth.requireRole('fan', 'admin'), async (req, res) => {
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (!text || text.length > 200)
      return res.status(400).json({ error: 'Write a message (max 200 characters)' });
    if (!allow(req.user.id))
      return res.status(429).json({ error: 'Slow down: 5 messages per 10 seconds' });
    try {
      if (await ai.isAbusive(text))
        return res.status(422).json({ error: 'Message blocked: keep it respectful' });
      const { rows } = await pool.query(
        'INSERT INTO chat (match_id, name, text) VALUES ($1,$2,$3) RETURNING id, name, text',
        [req.params.id, req.user.name, text]);
      broadcast({ type: 'chat', match_id: req.params.id, ...rows[0] });
      res.status(201).json({ message: rows[0] });
    } catch (e) {
      console.error(e.message);
      res.status(500).json({ error: 'Could not send your message' });
    }
  });

  return router;
};
module.exports.allow = allow;
