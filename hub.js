const { WebSocketServer } = require('ws');
const { pool } = require('./db');

const clients = new Set();

function send(ws, data) {
  if (ws.readyState === 1) ws.send(JSON.stringify(data));
}

// A ball already sent during replay is skipped, so order stays strict
function deliver(c, msg) {
  if (msg.type === 'ball') {
    if (msg.seq <= c.last) return;
    c.last = msg.seq;
  }
  send(c.ws, msg);
}

function attach(server, onConnect = () => {}) {
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', async (ws, req) => {
    const url = new URL(req.url, 'http://x');
    const since = parseInt(url.searchParams.get('since'), 10) || 0;
    const client = { ws, matchId: url.searchParams.get('matchId'), queue: [], last: since };
    clients.add(client);
    onConnect();
    ws.on('close', () => clients.delete(client));
    ws.on('error', () => clients.delete(client));

    try {
      const { rows } = await pool.query(
        'SELECT * FROM balls WHERE match_id=$1 AND seq>$2 ORDER BY seq',
        [client.matchId, since]);
      for (const b of rows) deliver(client, { type: 'ball', ...b });
      client.queue.forEach(m => deliver(client, m));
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
    else deliver(c, ball);
  }
}

module.exports = { attach, broadcast, count: () => clients.size };
