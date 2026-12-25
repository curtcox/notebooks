import test from 'node:test';
import assert from 'node:assert/strict';
import {Epoch} from '../src/epoch.js';

test('a token lasts until the epoch advances, and the latest advance wins', () => {
  const epoch = new Epoch();
  const joined = epoch.token();
  assert.ok(joined());
  const first = epoch.advance();
  assert.ok(!joined() && first());
  const second = epoch.advance();
  assert.ok(!first() && second());
  assert.equal(epoch.number, 2);
});
