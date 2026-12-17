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
