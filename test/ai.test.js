const test = require('node:test');
const assert = require('node:assert');

process.env.DATABASE_URL = 'postgresql://test:test@localhost/test';
const ai = require('../ai');

const ball = (batter, runs, extra = {}) =>
  ({ innings: 1, batter, bowler: 'Ishan', runs, extras: 0, legal: true, wicket: false, ...extra });
const balls = [ball('Arun', 6), ball('Arun', 4), ball('Bala', 1), ball('Bala', 0, { wicket: true })];

test('answers come from the ball data', async () => {
  assert.match(await ai.ask('Who is the top scorer?', balls), /Arun has 10 from 2 balls/);
  assert.match(await ai.ask('What is the score?', balls), /11\/1 after 0\.4 overs/);
  assert.match(await ai.ask('How is Ishan bowling?', balls), /1 wickets for 11 runs/);
});

test('refuses what the data cannot answer', async () => {
  assert.strictEqual(await ai.ask('Who will win?', balls), ai.REFUSAL);
  assert.strictEqual(await ai.ask('What is the weather?', balls), ai.REFUSAL);
});
