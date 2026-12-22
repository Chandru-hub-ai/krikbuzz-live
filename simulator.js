const { pool } = require('./db');

const TEAMS = [
  ['Arun','Bala','Charan','Dinesh','Eswar','Farook','Gokul','Hari','Irfan','Jeeva','Karthik'],
  ['Amit','Bharat','Chirag','Deepak','Gaurav','Harsh','Ishan','Jatin','Kunal','Manish','Nitin']
];

const fresh = () => ({ runs: 0, wickets: 0, legal: 0, striker: 0, other: 1, next: 2 });
const swap = s => { [s.striker, s.other] = [s.other, s.striker]; };

function apply(s, b) {
  s.runs += b.runs + b.extras;
  if (b.legal) s.legal++;
  if (b.wicket) { s.wickets++; s.striker = s.next++; }
  else if (b.runs % 2) swap(s);
  if (b.legal && s.legal % 6 === 0) swap(s);

  const chased = s.innings === 2 && s.runs > s.target;
  if (s.wickets === 10 || s.legal === 120 || chased) {
    if (s.innings === 1) { s.target = s.runs; s.innings = 2; }
    else { s.game++; s.innings = 1; s.target = 0; }
    Object.assign(s, fresh());
  }
}

function makeBall(s) {
  const over = Math.floor(s.legal / 6);
  const r = Math.random();
  const wide = r < 0.04;
  const wicket = !wide && r < 0.09;
  const options = [0,0,0,1,1,1,1,2,2,3,4,4,6];
  return {
    match_id: 'demo', seq: s.seq + 1, game: s.game, innings: s.innings,
    over_no: over, ball_no: (s.legal % 6) + 1,
    batter: TEAMS[s.innings - 1][s.striker],
    bowler: TEAMS[2 - s.innings][6 + (over % 5)],
    runs: wide || wicket ? 0 : options[Math.floor(Math.random() * options.length)],
    extras: wide ? 1 : 0, legal: !wide, wicket
  };
}

async function load() {
  const last = (await pool.query(
    "SELECT seq, game FROM balls WHERE match_id='demo' ORDER BY seq DESC LIMIT 1"
  )).rows[0];
  const s = { ...fresh(), seq: last?.seq || 0, game: last?.game || 1, innings: 1, target: 0 };
  if (last) {
    const { rows } = await pool.query(
      "SELECT * FROM balls WHERE match_id='demo' AND game=$1 ORDER BY seq", [last.game]);
    rows.forEach(b => apply(s, b));
  }
  return s;
}

function start(onBall = () => {}) {
  let state = null;
  async function tick() {
    try {
      if (!state) state = await load();
      const b = makeBall(state);
      const cols = Object.keys(b);
      await pool.query(
        `INSERT INTO balls (${cols}) VALUES (${cols.map((_, i) => '$' + (i + 1))})`,
        Object.values(b));
      state.seq = b.seq;
      apply(state, b);
      onBall({ type: 'ball', ...b });
    } catch (e) {
      console.error(e.message);
      state = null;
    }
    setTimeout(tick, 2000);
  }
  tick();
}

module.exports = { start };
