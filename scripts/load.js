// 50 fans on one match: node scripts/load.js https://your-app
const WebSocket = require('ws');

const base = process.argv[2] || 'http://localhost:3000';
const FANS = 50;
const SECONDS = 30;

(async () => {
  const res = await fetch(`${base}/api/matches/demo/balls?since=0`);
  const since = (await res.json()).balls.at(-1)?.seq || 0;
  const arrivals = new Map(); // seq -> arrival times
  const sockets = Array.from({ length: FANS }, () => {
    const ws = new WebSocket(`${base.replace(/^http/, 'ws')}/ws?matchId=demo&since=${since}`);
    ws.on('message', m => {
      const b = JSON.parse(m);
      if (b.type !== 'ball') return;
      if (!arrivals.has(b.seq)) arrivals.set(b.seq, []);
      arrivals.get(b.seq).push(Date.now());
    });
    ws.on('error', e => console.error(e.message));
    return ws;
  });

  setTimeout(() => {
    sockets.forEach(s => s.close());
    // ignore balls in flight when the test started or stopped
    const balls = [...arrivals.values()].slice(1, -1);
    const missed = balls.reduce((n, t) => n + FANS - t.length, 0);
    const spread = Math.max(0, ...balls.map(t => Math.max(...t) - Math.min(...t)));
    console.log({ fans: FANS, balls: balls.length, missed, worstSpreadMs: spread });
    process.exit(balls.length && !missed && spread < 1000 ? 0 : 1);
  }, SECONDS * 1000);
})();
