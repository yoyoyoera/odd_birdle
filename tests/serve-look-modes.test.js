import test from 'node:test';
import assert from 'node:assert/strict';
import { checkMode, modes } from '../tools/serve-check.mjs';

// tools/serve-check.mjs plays each mode with the simulated player and checks every frame between points (pale waiting
// shuttle, slide, shape/size blend, pop-in, hidden bomb, serve spot, 1.25 s pause). Here a short run of the modes most
// likely to break it: the bomb (blast, then the next shuttle grows in), hot potato, a shrinking shuttle, doubles (a
// shuttle can leave the screen whole), the twin shuttles (one slides, one grows in) and a stage full of effects.
for (const name of ['CPU bomb', 'CPU hot potato', 'stage 7 Bomb Rally', 'stage 17 Shrinking Bird', 'stage 18 Doubles III',
  'stage 15 Twin Shuttles', 'stage 20 Final Boss']) {
  test(`between points looks right: ${name}`, () => {
    const mode = modes().find(one => one.label === name);
    let points = 0;
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const { issues, stats } = checkMode(mode.label, mode.rules, { seed, seconds: 600, twin: mode.twin });
      assert.deepEqual(issues, [], `seed ${seed}`);
      points += stats.points;
    }
    assert.ok(points >= 3, `enough points were played (${points})`);
  });
}

test('after a bomb blast the next shuttle grows in at its serve spot, full size before the drop', () => {
  const { stats, issues } = checkMode('CPU bomb', modes().find(one => one.label === 'CPU bomb').rules, { seed: 1, seconds: 60 });
  assert.deepEqual(issues, []);
  assert.ok(stats.points >= 3);
});

import { createGame, step, ghostAlpha } from '../game.js';
import { bombRallyRules } from '../stages.js';

// Bomb Rally: whatever ends the point (out, in the net, on the floor, a blast), the next bomb shows before its serve: pale,
// unlit, growing in at the serve spot, full size by the drop, and served exactly there.
for (const [label, shot] of [
  ['out past the far line', { x: 300, y: 150, vx: 900, vy: -300 }],
  ['out over the side', { x: 300, y: 150, vx: 520, vy: -150 }],
  ['into the net', { x: 300, y: 300, vx: 300, vy: 0 }],
  ['onto its own floor', { x: 200, y: 300, vx: 0, vy: 300 }]
]) {
  test(`Bomb Rally, a bomb ${label}: the next bomb waits visibly at its serve spot`, t => {
    let r = 7;
    t.mock.method(Math, 'random', () => (r = (r * 16807) % 2147483647) / 2147483647);
    const game = createGame({ withCpu: true, bombEffects: true, touchLimit: 3 });
    game.restart(0, 1, { ...bombRallyRules, cpuLevel: 1, points: 5 }, { touchLimit: 3 });
    game.simulate(0.5);
    game.testShot({ ...shot, hitter: 'left' });
    let waited, waitedBomb, shown = 0, lastScale = 0;
    for (let i = 0; i < 1200; i++) {
      game.simulate(step);
      const v = game.view();
      if (v.phase === 'between') {
        waited = true;
        if (v.shuttle && v.bomb?.waiting) {
          shown++;
          assert.equal(v.shuttleAlpha, ghostAlpha);
          assert.equal(v.shuttle.y, 56);
          assert.ok(v.shuttle.scale >= lastScale - 1e-9, 'it only grows');
          lastScale = v.shuttle.scale;
          waited = v.shuttle;
          waitedBomb = v.bomb;
        }
      } else if (waited) {
        assert.equal(v.phase, 'live');
        assert.ok(shown > 20, `the waiting bomb was on screen (${shown} frames)`);
        assert.ok(lastScale > 0.99, 'full size by the serve');
        assert.ok(Math.abs(v.shuttle.x - waited.x) < 1, 'served where it waited');
        // Drawn the same way round as the served bomb (its fuse points the same way), and with the same fuse length.
        assert.equal(waited.angle, v.shuttle.angle, 'same turn as the served bomb');
        assert.equal(waitedBomb.remaining, v.bomb.remaining, 'same fuse length');
        assert.ok(v.bomb?.lit, 'the served bomb is lit');
        return;
      }
    }
    assert.fail('the point never ended');
  });
}
