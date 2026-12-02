import test from 'node:test';
import assert from 'node:assert/strict';
import { aimFlame } from '../hot-flame.js';

const fresh = () => ({ angle: -Math.PI / 2, spin: 0, time: undefined });
const dist = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

test('the flame turns over a moment after a hit instead of snapping', () => {
  const move = fresh();
  aimFlame(0, -1, 0, move);
  const first = aimFlame(1, 0, 1 / 60, move);
  assert.ok(dist(first, -Math.PI / 2) < 0.2, 'one frame later it has barely turned');
  let angle = first;
  for (let i = 2; i < 60; i++) angle = aimFlame(1, 0, i / 60, move);
  assert.ok(dist(angle, 0) < 0.15, 'after a second it points the new way');
});

test('a nearly still bird with a jittering direction does not make the flame flip back and forth', () => {
  const move = fresh();
  aimFlame(0, -1, 0, move);
  let travelled = 0, last = move.angle;
  for (let i = 1; i < 240; i++) {
    // The wanted direction jumps between opposite ways every frame, the way a noisy speed reading does near zero.
    const wanted = i % 2 ? [0.0004, 0] : [-0.0004, 0];
    const angle = aimFlame(wanted[0], wanted[1], i / 60, move);
    travelled += dist(angle, last);
    last = angle;
  }
  assert.ok(travelled < 0.05, 'it stays put: ' + travelled);
});

test('even opposite pushes turn the flame no faster than the speed limit', () => {
  const move = fresh();
  aimFlame(0, -1, 0, move);
  let last = move.angle;
  for (let i = 1; i < 120; i++) {
    const angle = aimFlame(i % 8 < 4 ? 1 : -1, 0, i / 60, move);
    assert.ok(dist(angle, last) <= 12 / 20 + 1e-9);
    last = angle;
  }
});

test('a new bird or a long pause shows the wanted way at once', () => {
  const move = fresh();
  aimFlame(0, -1, 0, move);
  assert.ok(dist(aimFlame(-1, 0, 5, move), Math.PI) < 1e-9);
});
