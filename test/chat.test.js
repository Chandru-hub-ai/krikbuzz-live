const test = require('node:test');
const assert = require('node:assert');

process.env.DATABASE_URL = 'postgresql://test:test@localhost/test';
delete process.env.GROQ_API_KEY;
delete process.env.LLM_API_KEY;
const { allow } = require('../chat');
const { isAbusive } = require('../ai');

test('5 messages per 10 seconds', () => {
  for (let i = 0; i < 5; i++) assert.ok(allow(1, 1000 + i));
  assert.ok(!allow(1, 2000));
  assert.ok(allow(2, 2000), 'another fan is not affected');
  assert.ok(allow(1, 12000));
});

test('obvious abuse is blocked without the AI', async () => {
  assert.ok(await isAbusive('you idiot'));
  assert.ok(!(await isAbusive('What a shot by Arun!')));
});
