import test from 'node:test';
import assert from 'node:assert/strict';
import { center, createGame, step } from '../game.js';

// The right racket smashes from just behind the net (as the server judges it), so the shuttle reaches the left side
// well inside the short pause that follows a hit. That pause is the hitter's only.
const frameNow = (game, time) => ({ ...game.contactFrame(), time, age: 0 });
const smashed = () => {
  const game = createGame();
  game.setShuttle?.({ shape: 0, size: 1 });
  game.restart(0);
  game.testShot({ x: 480, y: 200, vx: 0, vy: 0, hitter: 'left' });
  game.moveRacket('right', { x: 520, y: 180, time: 0 }, frameNow(game, 1000));
  game.moveRacket('right', { x: 475, y: 205, time: 40 }, frameNow(game, 1000));
  assert.equal(game.view().shuttle.touchesBy, 'right', 'the smash was struck');
  game.moveRacket('right', null);
  return game;
};

test('a smash that arrives at once is still met by the other racket', () => {
  const game = smashed();
  let waited = 0;
  while (game.view().shuttle.x > center - 40 && waited < 0.2) { game.simulate(step); waited += step; }
  assert.ok(waited < 0.1, 'the shot arrives inside the pause: ' + waited);
  const frame = frameNow(game, 2000);
  assert.equal(frame.canHit, false);
  assert.equal(frame.heldSide, 'right');
  game.moveRacket('left', { x: frame.x, y: frame.y, time: 100 }, frame);
  assert.equal(game.view().shuttle.touchesBy, 'left');
});

test('the side that just hit still has to wait', () => {
  const game = smashed();
  const { x, y, flight } = game.view().shuttle;
  game.moveRacket('right', { x: x + 60, y, time: 60 }, frameNow(game, 1001));
  game.moveRacket('right', { x, y, time: 80 }, frameNow(game, 1001));
  assert.equal(game.view().shuttle.flight, flight);
  assert.equal(game.view().shuttle.heldSide, 'right');
});

test('on one screen, the other player meets a smash inside the pause too', () => {
  const smash = () => {
    const game = createGame({ twoPlayers: true });
    game.setShuttle({ shape: 0, size: 1 });
    game.restart(0);
    game.testShot({ x: 480, y: 200, vx: 0, vy: 0, hitter: 'left' });
    game.moveRacket('right', { x: 520, y: 180, time: 0 });
    game.moveRacket('right', { x: 475, y: 205, time: 40 });
    assert.equal(game.view().shuttle.touchesBy, 'right');
    game.moveRacket('right', null);
    return game;
  };
  const probe = smash();
  let seconds = 0;
  while (probe.view().shuttle.x > center - 40 && seconds < 0.2) { probe.simulate(step); seconds += step; }
  const spot = probe.view().shuttle;
  assert.ok(seconds < 0.1);
  const game = smash();
  game.moveRacket('left', { x: spot.x, y: spot.y, time: 0 });
  for (let t = 0; t < 0.14; t += step) game.simulate(step);
  assert.equal(game.view().shuttle.touchesBy, 'left');
});
