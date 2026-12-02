import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, step } from '../game.js';
import { lobPlayer } from './lob-player.js';

test('net height follows the opponent and survives rallies', () => {
  // Lv.1-2 the plain net, Lv.3 a middle one, Lv.4-5 the highest; online the highest.
  const expected = [[1, 342], [2, 342], [3, 321], [4, 300], [5, 300]];
  for (const [level, netTop] of expected) {
    const game = createGame({ withCpu: true });
    game.restart(3, level);
    assert.equal(game.view().netTop, netTop, 'Lv.' + level);
    for (let i = 0; i < 600; i++) {
      game.simulate(step);
      assert.equal(game.view().netTop, netTop);
    }
  }
  const online = createGame();
  online.restart(3);
  assert.equal(online.view().netTop, 300);
});

test('explicit CPU levels survive restarts and random remains available', t => {
  t.mock.method(Math, 'random', () => 0.85);
  const game = createGame({ withCpu: true });
  for (let level = 1; level <= 5; level++) {
    for (let replay = 0; replay < 2; replay++) {
      game.restart(3, level);
      assert.equal(game.view().cpuLevel, level);
      assert.equal(game.view().eventText, '3');
    }
  }
  game.restart(3);
  assert.equal(game.view().cpuLevel, 5);
});

test('Free Play profiles also apply to RANDOM, and only Free Play plays like a person', t => {
  t.mock.method(Math, 'random', () => 0.15);
  const trace = (level, freePlayCpu = false, rules = null) => {
    const game = createGame({ withCpu: true });
    const play = lobPlayer();
    game.restart(0, level, rules, { freePlayCpu });
    const samples = [];
    for (let tick = 0; tick < 12 / step; tick++) {
      play(game);
      game.simulate(step);
      if (tick % 24 === 0) {
        const { right, shuttle, score } = game.view();
        samples.push([right?.x, right?.y, shuttle?.x, shuttle?.y, score.left, score.right]);
      }
    }
    return samples;
  };

  const warmUp = trace(1, true);
  const faster = trace(2, true);
  const previousLv1 = trace(1);
  assert.deepEqual(warmUp, trace(undefined, true));
  assert.notDeepEqual(warmUp, previousLv1);
  assert.notDeepEqual(faster, warmUp);
  assert.notDeepEqual(faster, previousLv1);
  assert.notDeepEqual(trace(4, true), trace(4));
  assert.notDeepEqual(trace(5, true), trace(5));
  const stageRules = { cpuLevel: 1, cpuEase: 1 };
  assert.deepEqual(trace(1, true, stageRules), trace(1, false, stageRules));
});

test('the same low shot passes the plain net and hits the highest net', t => {
  const results = [];
  for (const online of [false, true]) {
    t.mock.method(Math, 'random', () => 0.1);
    const game = createGame({ withCpu: !online });
    game.restart(0, 1);
    while (game.contactFrame().y < 290) game.simulate(step);
    const frame = game.contactFrame();
    game.moveRacket('left', { x: frame.x - 50, y: frame.y, time: 0 }, frame);
    game.moveRacket('left', { x: frame.x, y: frame.y, time: 20 }, { ...frame, time: 0, age: 0 });
    for (let i = 0; i < 300 && game.view().phase === 'live'; i++) game.simulate(step);
    results.push([game.view().message, game.view().cord.count > 0]);
    t.mock.restoreAll();
  }
  // Over the plain net it flies long; the highest net stops it: it meets the end of the tape and drops back (Net).
  assert.deepEqual(results, [['out', false], ['Net', true]]);
});
