const { WebSocketServer } = require('ws');
const { pool } = require('./db');

const clients = new Set();

function send(ws, data) {
  if (ws.readyState === 1) ws.send(JSON.stringify(data));
}

function attach(server, onConnect = () => {}) {
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', async (ws, req) => {
    const url = new URL(req.url, 'http://x');
    const since = parseInt(url.searchParams.get('since'), 10) || 0;
    const client = { ws, matchId: url.searchParams.get('matchId'), queue: [] };
    clients.add(client);
    onConnect();
    ws.on('close', () => clients.delete(client));
    ws.on('error', () => clients.delete(client));

    try {
      const { rows } = await pool.query(
        'SELECT * FROM balls WHERE match_id=$1 AND seq>$2 ORDER BY seq',
        [client.matchId, since]);
      let last = since;
      for (const b of rows) { send(ws, { type: 'ball', ...b }); last = b.seq; }
      client.queue.filter(b => b.seq > last).forEach(b => send(ws, b));
      client.queue = null;
    } catch (e) {
      console.error(e.message);
      ws.close(1011);
    }
  });
}

function broadcast(ball) {
  for (const c of clients) {
    if (c.matchId !== ball.match_id) continue;
    if (c.queue) c.queue.push(ball);
    else send(c.ws, ball);
  }
}

module.exports = { attach, broadcast, count: () => clients.size };
