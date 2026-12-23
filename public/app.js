const $ = id => document.getElementById(id);
const TEAMS = ['Team A', 'Team B'];
let balls = [];   // balls of the game in progress
let last = 0;

function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
const overs = n => `${Math.floor(n / 6)}.${n % 6}`;
const total = list => list.reduce((s, b) => s + b.runs + b.extras, 0);

function chip(b) {
  const [text, cls, say] =
    b.wicket ? ['W', 'out', 'Wicket'] :
    !b.legal ? ['Wd', 'wide', 'Wide'] :
    b.runs === 6 ? ['6', 'six', 'Six'] :
    b.runs === 4 ? ['4', 'four', 'Four'] :
    [String(b.runs), '', `${b.runs} runs`];
  const node = el('span', text, `ball ${cls}`);
  node.setAttribute('aria-label', say);
  return node;
}

function describe(b) {
  const who = `${b.bowler} to ${b.batter}, `;
  if (b.wicket) return who + 'OUT!';
  if (!b.legal) return who + 'wide';
  if (b.runs === 6) return who + 'SIX!';
  if (b.runs === 4) return who + 'FOUR!';
  return who + (b.runs === 0 ? 'no run' : `${b.runs} run${b.runs > 1 ? 's' : ''}`);
}

function row(cells) {
  const tr = el('tr');
  cells.forEach(c => tr.append(el('td', c)));
  return tr;
}

function render(fresh) {
  if (!balls.length) { $('empty').textContent = 'Waiting for the first ball…'; return; }
  $('empty').hidden = true;
  $('score').classList.remove('skeleton');

  const now = balls[balls.length - 1];
  const inn = balls.filter(b => b.innings === now.innings);
  const runs = total(inn);
  const wickets = inn.filter(b => b.wicket).length;
  const legal = inn.filter(b => b.legal).length;
  const rate = legal ? runs * 6 / legal : 0;

  $('team').textContent = `${TEAMS[now.innings - 1]} batting · Innings ${now.innings}`;
  $('runs').textContent = `${runs}/${wickets}`;
  $('overs').textContent = `${overs(legal)} ov`;
  $('crr').textContent = legal ? rate.toFixed(2) : '–';

  if (now.innings === 2) {
    const target = total(balls.filter(b => b.innings === 1)) + 1;
    $('target').textContent = target;
    $('needLabel').textContent = `Need (${120 - legal} balls)`;
    $('need').textContent = Math.max(target - runs, 0);
  } else {
    $('target').textContent = '–';
    $('needLabel').textContent = 'Projected';
    $('need').textContent = legal ? Math.round(rate * 20) : '–';
  }

  window.onLatestBall?.(now);

  $('over').replaceChildren(...inn.filter(b => b.over_no === now.over_no).map(b => {
    const li = el('li');
    li.append(chip(b));
    return li;
  }));

  const out = new Set(inn.filter(b => b.wicket).map(b => b.batter));
  const crease = [...new Set(inn.map(b => b.batter))].filter(n => !out.has(n));
  $('batters').replaceChildren(...crease.map(name => {
    const mine = inn.filter(b => b.batter === name);
    const faced = mine.filter(b => b.legal).length;
    const scored = mine.reduce((s, b) => s + b.runs, 0);
    return row([name, scored, faced,
      mine.filter(b => b.runs === 4).length,
      mine.filter(b => b.runs === 6).length,
      faced ? Math.round(scored * 100 / faced) : '–']);
  }));

  const spell = inn.filter(b => b.bowler === now.bowler);
  const bowled = spell.filter(b => b.legal).length;
  $('bowler').replaceChildren(row([now.bowler, overs(bowled), total(spell),
    spell.filter(b => b.wicket).length,
    bowled ? (total(spell) * 6 / bowled).toFixed(2) : '–']));

  $('feed').replaceChildren(...balls.slice(-40).reverse().map((b, i) => {
    const li = el('li', undefined, fresh && i === 0 ? 'new' : '');
    li.append(el('span', `${b.over_no}.${b.ball_no}`, 'num'), chip(b), el('p', describe(b)));
    if (b.commentary) li.lastChild.append(el('small', b.commentary));
    return li;
  }));
}

function add(b) {
  if (b.seq <= last) return;
  if (balls.length && b.game !== balls[0].game) balls = [];
  balls.push(b);
  last = b.seq;
  render(true);
}

function setStatus(state, text) {
  $('status').dataset.state = state;
  $('status').textContent = text;
}

function connect() {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  const ws = new WebSocket(`${proto}://${location.host}/ws?matchId=demo&since=${last}`);
  ws.onopen = () => {
    setStatus('live', 'Live');
    window.onReconnect?.(); // fetch chat missed while offline
  };
  ws.onmessage = e => {
    const msg = JSON.parse(e.data);
    if (msg.type === 'ball') add(msg);
    if (msg.type === 'chat') window.onChat?.(msg);
    if (msg.type === 'commentary') {
      const ball = balls.find(b => b.seq === msg.seq);
      if (ball) { ball.commentary = msg.text; render(false); }
    }
  };
  ws.onclose = () => {
    setStatus('wait', 'Reconnecting');
    setTimeout(connect, 1000);
  };
}

async function load() {
  $('retry').hidden = true;
  $('empty').hidden = false;
  $('empty').textContent = 'Loading the match…';
  try {
    const res = await fetch('/api/matches/demo/current');
    if (!res.ok) throw new Error(res.status);
    balls = (await res.json()).balls;
    last = balls.length ? balls[balls.length - 1].seq : 0;
    render(false);
    connect();
  } catch {
    setStatus('wait', 'Offline');
    $('empty').textContent = 'Could not load the match. Check your network.';
    $('retry').hidden = false;
  }
}

$('retry').addEventListener('click', load);
load();
