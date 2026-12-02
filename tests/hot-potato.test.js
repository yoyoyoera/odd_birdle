import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, hotPotatoSettings, step } from '../game.js';
import { hotPotatoRules } from '../stages.js';

const start = () => {
  const game = createGame({ withCpu: false });
  game.restart(0, undefined, hotPotatoRules);
  return game;
};
const run = (game, seconds) => { for (let t = 0; t < seconds && game.view().phase !== 'finished'; t += step) game.simulate(step); };
// The bird held in the air on one side, as if it had just been hit by that side.
const hold = (game, hitter, x, seconds) => {
  for (let t = 0; t < seconds && game.view().phase === 'live'; t += step) {
    if (Math.round(t / step) % 20 === 0) game.testShot({ x, y: 120, vx: 0, vy: -60, hitter });
    game.simulate(step);
  }
};

test('both sides start full and nothing drains before the serve is hit', () => {
  const game = start();
  assert.deepEqual(game.view().hot, { left: 100, right: 100, heat: 0 });
  game.simulate(step);
  assert.equal(game.view().hot.left, 100);
});

test('only the side that has the bird loses health, and faster the longer it keeps it', () => {
  const game = start();
  hold(game, 'left', 230, 1);
  const first = 100 - game.view().hot.left;
  assert.ok(first > 5 && game.view().hot.right === 100);
  assert.ok(game.view().hot.heat > 0.2);
  hold(game, 'left', 230, 1);
  assert.ok(100 - game.view().hot.left - first > first);
});

test('losing a rally is a point as usual, and costs no health', () => {
  const game = start();
  game.testShot({ x: 600, y: 300, vx: 0, vy: 400, hitter: 'left' });
  run(game, 0.6);
  const view = game.view();
  assert.equal(view.score.left, 1);
  assert.ok(view.hot.right > 85, "only the short fall is paid for: " + view.hot.right);
});

test('burning out gives the other side one point, not the match, and the next rally starts full', () => {
  const game = start();
  hold(game, 'left', 230, 30);
  let view = game.view();
  assert.equal(view.score.right, 1);
  assert.equal(view.phase, 'between');
  assert.equal(view.hot.left, 0);
  assert.equal(view.eventText, 'BURNT!');
  for (let t = 0; t < 3 && game.view().phase === 'between'; t += step) game.simulate(step);
  view = game.view();
  assert.deepEqual([view.hot.left, view.hot.right], [100, 100]);
});

test('a bigger bird burns faster', () => {
  const lost = size => {
    const game = createGame({ withCpu: false });
    game.setShuttle({ shape: 1, size });
    game.restart(0, undefined, hotPotatoRules);
    hold(game, 'left', 230, 1);
    return 100 - game.view().hot.left;
  };
  assert.ok(lost(0) < lost(1) && lost(1) < lost(2));
});

test('an ordinary match carries no health', () => {
  const game = createGame({ withCpu: true });
  game.restart(0, 2);
  assert.equal(game.view().hot, undefined);
});
