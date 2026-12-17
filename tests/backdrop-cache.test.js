import test from 'node:test';
import assert from 'node:assert/strict';
import { backdropIds, backdropOverlayTick } from '../backgrounds.js';

// The app keeps the strips beside the court as they are while a background's overlay would draw the same picture.
test('the vault overlay is still between its treasure sparkles and changes while one shows', () => {
  const ticks = [];
  for (let t = 0; t < 6.4; t += 1 / 120) ticks.push(backdropOverlayTick('vault', { t, edge: 'left', noTreasure: false, reduced: false }));
  const still = ticks.filter(tick => tick === 'still').length;
  assert.ok(still > ticks.length * 0.15, `still for a good part of the time (${still}/${ticks.length})`);
  const changes = ticks.filter((tick, i) => i && tick !== ticks[i - 1]).length;
  assert.ok(changes < ticks.length / 2.5, `drawn again at most every third frame at 120 Hz (${changes})`);
  assert.ok(changes > 20, 'the sparkles still move');
});

test('without the treasure, or with reduced motion, the vault overlay never changes', () => {
  for (let t = 0; t < 6.4; t += 0.05) {
    assert.equal(backdropOverlayTick('vault', { t, edge: 'left', noTreasure: true }), 'still');
    assert.equal(backdropOverlayTick('vault', { t, edge: 'left', reduced: true }), 'still');
  }
});

test('the other backgrounds animate their overlay, so they are drawn every frame as before', () => {
  for (const id of backdropIds.filter(id => id !== 'vault')) assert.equal(backdropOverlayTick(id, { t: 1, edge: 'left' }), undefined);
});
