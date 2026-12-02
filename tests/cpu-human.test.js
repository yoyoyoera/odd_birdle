import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, humanCpu, pickShot, step } from '../game.js';

test('higher levels vary and jump more, and Lv.1 never jumps', () => {
  assert.equal(humanCpu.levels.length, 5);
  assert.equal(humanCpu.levels[0].jump, 0);
  for (let i = 1; i < 5; i++) {
    assert.ok(humanCpu.levels[i].variety > humanCpu.levels[i - 1].variety);
    assert.ok(humanCpu.levels[i].jump > humanCpu.levels[i - 1].jump);
  }
});

test('a smash is only picked when the shuttle is high', () => {
  for (let i = 0; i < 100; i++) assert.notEqual(pickShot({ high: false, flat: true }, () => i / 100), 'smash');
  assert.ok(Array.from({ length: 100 }, (_, i) => pickShot({ high: true, flat: true }, () => i / 100)).includes('smash'));
});

test('every Free Play level keeps playing a rally match to its end', () => {
  for (let level = 1; level <= 5; level++) {
    const game = createGame({ withCpu: true });
    game.restart(0, level, null, { freePlayCpu: true });
    for (let t = 0; t < 400 && game.view().phase !== 'finished'; t += step) game.simulate(step);
    assert.equal(game.view().phase, 'finished', 'Lv.' + level);
  }
});
