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

test('after a smash the tail draws back in smoothly, then is gone; a jump draws none', () => {
  const state = {};
  const frame = (x, t) => { flameTrail(state, { x, y: 0, r: 10, t }); return state.reach; };
  const swing = Array.from({ length: 8 }, (_, i) => frame(i * 12, i / 60));
  const full = swing.at(-1);
  assert.ok(full > 4);
  const after = Array.from({ length: 60 }, (_, i) => frame(84, (8 + i) / 60));
  let last = full;
  for (const reach of after) {
    assert.ok(reach <= last && last - reach < 0.5, 'no sudden loss');
    last = reach;
  }
  assert.ok(after.at(-1) < 0.3, 'a racket that holds still has no tail');
  frame(900, 69 / 60);
  assert.equal(state.reach, 0);
});

test('the copy drawn past the court edge, in other units at the same moment, keeps the same path', () => {
  const state = {};
  const main = run(state, [[0, 0, 0], [10, 0, 0.02]]);
  assert.deepEqual(flameTrail(state, { x: 900, y: 500, r: 33, t: 0.02 }), main);
});
