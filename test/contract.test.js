// Runs against a real server: BASE_URL=https://your-app npm test
const test = require('node:test');
const assert = require('node:assert');
const WebSocket = require('ws');

const BASE = process.env.BASE_URL;

async function api(path, body, token) {
  const res = await fetch(BASE + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body)
  });
  return { status: res.status, data: await res.json() };
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

test('API contract', { skip: !BASE && 'set BASE_URL to run', timeout: 90000 }, async t => {
  const fan = { email: `t${Date.now()}@example.com`, password: 'secret123', name: 'Tester' };
  let token;

  await t.test('health', async () => {
    assert.deepStrictEqual((await api('/api/health')).data, { status: 'ok' });
  });
  await t.test('signup and login', async () => {
    assert.ok((await api('/api/auth/signup', fan)).data.token);
    const login = await api('/api/auth/login', fan);
    assert.strictEqual(login.data.user.role, 'fan');
    token = login.data.token;
  });
  await t.test('matches and balls', async () => {
    assert.ok((await api('/api/matches')).data.matches.some(m => m.id === 'demo'));
    await sleep(5000);
    const { balls } = (await api('/api/matches/demo/balls?since=0')).data;
    assert.ok(balls.length > 0);
    balls.slice(1).forEach((b, i) => assert.ok(b.seq > balls[i].seq));
  });
  await t.test('websocket replays in order, then goes live', async () => {
    const all = (await api('/api/matches/demo/balls?since=0')).data.balls;
    const since = all.at(-1).seq - 3;
    const got = [];
    const ws = new WebSocket(`${BASE.replace(/^http/, 'ws')}/ws?matchId=demo&since=${since}`);
    ws.on('message', m => { const b = JSON.parse(m); if (b.type === 'ball') got.push(b.seq); });
    await sleep(7000);
    ws.close();
    assert.ok(got.length >= 4);
    got.forEach((seq, i) => assert.strictEqual(seq, since + 1 + i));
  });
  await t.test('simulate is admin only', async () => {
    assert.strictEqual((await api('/api/matches/demo/simulate', {}, token)).status, 403);
  });
  await t.test('predictions, leaderboard, chat, ask', async () => {
    const last = (await api('/api/matches/demo/balls?since=0')).data.balls.at(-1);
    const pick = { innings: last.innings, over: last.over_no, bucket: '0-5' };
    assert.strictEqual((await api('/api/matches/demo/predictions', pick, token)).status, 409);
    assert.ok(Array.isArray((await api('/api/matches/demo/leaderboard')).data.leaderboard));
    assert.strictEqual((await api('/api/matches/demo/chat', { text: 'great shot' }, token)).status, 201);
    assert.strictEqual((await api('/api/matches/demo/chat', { text: 'you idiot' }, token)).status, 422);
    const { data } = await api('/api/matches/demo/ask', { question: 'What is the score?' }, token);
    assert.match(data.answer, /score/i);
  });
});
