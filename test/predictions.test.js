const test = require('node:test');
const assert = require('node:assert');

process.env.DATABASE_URL = 'postgresql://test:test@localhost/test';
const { isOpen } = require('../predictions');

const last = { innings: 1, over_no: 3 };

test('only the next over is open', () => {
  assert.ok(isOpen(last, 1, 4));
  assert.ok(!isOpen(last, 1, 3), 'current over is locked');
  assert.ok(!isOpen(last, 1, 9), 'far future is closed');
  assert.ok(isOpen(last, 2, 0), 'first over of the chase');
  assert.ok(!isOpen({ innings: 2, over_no: 0 }, 1, 1), 'old innings is locked');
});
