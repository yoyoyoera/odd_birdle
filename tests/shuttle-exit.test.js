import test from 'node:test';
import assert from 'node:assert/strict';
import { createExitGlide } from '../playback.js';

const make = () => createExitGlide({ width: 900, floor: 460 });

test('a shuttle leaving by a side keeps flying on its own copy', () => {
  const glide = make();
  glide({ x: 880, y: 200, shape: 3 }, true, 1000);
  glide({ x: 900, y: 200, shape: 3 }, true, 1016, { bomb: true });
  const first = glide({ x: 250, y: 56 }, false, 1032);
  const later = glide({ x: 250, y: 56 }, false, 1200);
  assert.ok(first.shuttle.x > 900);
  assert.ok(later.shuttle.x > first.shuttle.x);
  assert.equal(later.shuttle.shape, 3, 'it keeps the look it flew off with');
  assert.deepEqual(later.extra, { bomb: true });
});

test('a shuttle that lands or stops inside has no flying copy', () => {
  const glide = make();
  glide({ x: 440, y: 300 }, true, 1000);
  glide({ x: 450, y: 320 }, true, 1016);
  assert.equal(glide({ x: 460, y: 440 }, false, 1032), undefined);
});

test('the copy stops once well past the screen, and the next serve clears it', () => {
  const glide = make();
  glide({ x: 880, y: 200 }, true, 1000);
  glide({ x: 900, y: 200 }, true, 1016);
  assert.ok(glide({ x: 250, y: 56 }, false, 1032));
  assert.equal(glide({ x: 250, y: 56 }, false, 3000), undefined);
  glide({ x: 880, y: 200 }, true, 4000);
  glide({ x: 900, y: 200 }, true, 4016);
  glide({ x: 250, y: 56 }, false, 4032);
  assert.equal(glide({ x: 250, y: 56 }, true, 4500), undefined);
});
