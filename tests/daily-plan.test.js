import test from 'node:test';
import assert from 'node:assert/strict';
import { minimumSeconds } from '../daily-plan.js';

test('a one point daily win straight off the serve counts', () => {
  assert.ok(minimumSeconds(1) <= 3.5);
  assert.ok(minimumSeconds(1) < minimumSeconds(5));
});
