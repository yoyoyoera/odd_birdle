import test from 'node:test';
import assert from 'node:assert/strict';
import { createExitGlide } from '../playback.js';

const make = () => createExitGlide({ width: 900, floor: 460 });

test('a shuttle leaving by a side keeps going instead of jumping back inside', () => {
  const glide = make();
  glide({ x: 880, y: 200 }, true, 1000);
  glide({ x: 900, y: 200 }, true, 1016);
  const first = glide({ x: 892, y: 205 }, false, 1032);
  const later = glide({ x: 892, y: 205 }, false, 1200);
  assert.ok(first.x > 900);
  assert.ok(later.x > first.x);
});

test('a shuttle that lands or stops inside is drawn where the game says', () => {
  const glide = make();
  glide({ x: 440, y: 300 }, true, 1000);
  glide({ x: 450, y: 320 }, true, 1016);
  assert.deepEqual(glide({ x: 460, y: 440 }, false, 1032), { x: 460, y: 440 });
});

test('the next serve ends the glide at once', () => {
  const glide = make();
  glide({ x: 880, y: 200 }, true, 1000);
  glide({ x: 900, y: 200 }, true, 1016);
  glide({ x: 892, y: 205 }, false, 1032);
  assert.deepEqual(glide({ x: 200, y: 260 }, false, 1500), { x: 200, y: 260 });
});
