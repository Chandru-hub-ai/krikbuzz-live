const test = require('node:test');
const assert = require('node:assert');

process.env.DATABASE_URL = 'postgresql://test:test@localhost/test';
process.env.JWT_SECRET = 'test-secret';
const auth = require('../auth');

test('token round trip', () => {
  assert.strictEqual(auth.verify(auth.sign(7)), 7);
});

test('tampered and expired tokens are rejected', () => {
  const [h, , s] = auth.sign(7).split('.');
  const forged = Buffer.from('{"sub":1,"exp":9999999999}').toString('base64url');
  assert.strictEqual(auth.verify(`${h}.${forged}.${s}`), null);
  assert.strictEqual(auth.verify(auth.sign(7, -1)), null);
});

test('passwords are hashed and checked', async () => {
  const hash = await auth.hashPassword('secret123');
  assert.ok(!hash.includes('secret123'));
  assert.ok(await auth.checkPassword('secret123', hash));
  assert.ok(!(await auth.checkPassword('wrong', hash)));
});
