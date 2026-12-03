import test from 'node:test';
import assert from 'node:assert/strict';
import { flameTrail } from '../racket-skins.js';

const run = (state, moves, extra = {}) => moves.map(([x, y, t]) => flameTrail(state, { x, y, r: 10, t, ...extra })).at(-1);

test('the flame trails behind the way the racket came', () => {
  const points = run({}, [[0, 0, 0], [10, 0, 0.02], [20, 0, 0.04]]);
  assert.deepEqual(points.map(p => p.x), [0, -1, -2]);
  // A mirrored view shows court-right as screen-left, so the tail is on the other side.
  assert.deepEqual(run({}, [[0, 0, 0], [10, 0, 0.02]], { mirror: true }).map(p => p.x), [0, 1]);
});

test('a racket that holds still loses its tail, and a jump does not draw one', () => {
  const state = {};
  run(state, [[0, 0, 0], [30, 0, 0.02]]);
  const still = run(state, Array.from({ length: 20 }, (_, i) => [30, 0, 0.04 + i * 0.02]));
  assert.ok(still.every(p => p.x === 0 && p.y === 0));
  assert.equal(run(state, [[400, 0, 0.5]]).length, 1);
});

test('the copy drawn past the court edge, in other units at the same moment, keeps the same path', () => {
  const state = {};
  const main = run(state, [[0, 0, 0], [10, 0, 0.02]]);
  assert.deepEqual(flameTrail(state, { x: 900, y: 500, r: 33, t: 0.02 }), main);
});
