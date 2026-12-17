import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, step, threeTouchLimit, sameRacketGap, serveRange, betweenSeconds, smashDownLimit, cpuSmashDownLimit, ghostAlpha } from '../game.js';

function makeGame() {
  const game = createGame({ withCpu: false, touchLimit: threeTouchLimit });
  game.setEffects(false);
  game.setShuttle({ shape: 0, size: 0 });
  game.restart(0, 4);
  return game;
}
const advance = (game, frames) => { for (let i = 0; i < frames; i++) game.simulate(step); };
const flight = game => game.view().shuttle.flight;
function swing(game, time) {
  const frame = { ...game.contactFrame(), time };
  game.moveRacket('left', { x: frame.x, y: frame.y, time }, frame);
}

test('a racket staying on the shuttle after a hit is still one touch', () => {
  const game = makeGame();
  game.testShot({ x: 237, y: 250, vx: 0, vy: 0, hitter: 'right' });
  swing(game, 0);
  const counted = flight(game);
  assert.equal(game.view().shuttle.touchLimitReachedFor, undefined);
  // The racket keeps following the shuttle around for a good while.
  for (let i = 0; i < 30; i++) {
    swing(game, 8 * (i + 1));
    game.simulate(step);
  }
  assert.equal(flight(game), counted);
  assert.deepEqual(game.view().score, { left: 0, right: 0 });
});

test('the same racket cannot touch again inside the minimum gap, even after leaving and returning', () => {
  const game = makeGame();
  game.testShot({ x: 237, y: 250, vx: 0, vy: 0, hitter: 'right' });
  swing(game, 0);
  const counted = flight(game);
  const gapFrames = Math.floor(sameRacketGap / step);
  for (let i = 0; i < gapFrames - 2; i++) {
    game.moveRacket('left', null);
    game.simulate(step);
    assert.equal(game.view().shuttle.locked?.left, true);
  }
  assert.equal(flight(game), counted);
});

test('after the shuttle has separated and the gap has passed, a new hit counts as touch 2, and the fourth is a fault', () => {
  const game = makeGame();
  game.testShot({ x: 237, y: 250, vx: 0, vy: 0, hitter: 'right' });
  for (let touch = 1; touch <= 3; touch++) {
    const before = flight(game);
    game.moveRacket('left', null);
    swing(game, touch * 400);
    assert.equal(flight(game), before + 1, `touch ${touch} counts`);
    game.moveRacket('left', null);
    advance(game, 40);
    assert.equal(game.view().shuttle.locked?.left, undefined);
    game.testShot({ x: 237, y: 250, vx: 0, vy: 0, hitter: 'left' });
  }
  assert.equal(game.view().shuttle.touchLimitReachedFor, 'left');
});

test("the other racket's hit clears the lock", () => {
  const game = makeGame();
  game.testShot({ x: 237, y: 250, vx: 0, vy: 0, hitter: 'right' });
  swing(game, 0);
  assert.equal(game.view().shuttle.locked?.left, true);
  game.testShot({ x: 660, y: 250, vx: 0, vy: 0, hitter: 'left' });
  assert.equal(game.view().shuttle.locked?.left, undefined);
});

test('a shuttle that keeps bouncing on a still racket is hit again each time it drops back', () => {
  const game = createGame({ withCpu: false });
  game.setEffects(false);
  game.setShuttle({ shape: 0, size: 0 });
  game.restart(0, 4);
  game.testShot({ x: 237, y: 300, vx: 0, vy: 0, hitter: 'right' });
  const start = flight(game);
  let time = 0;
  for (let i = 0; i < 120 * 4; i++) {
    const frame = game.contactFrame();
    time += 8;
    // The racket sits still under where the shuttle falls and is jabbed up through it when it arrives.
    if (frame?.canHit && frame.y > 290 && frame.y < 330) {
      game.moveRacket('left', { x: 237, y: 300 + 20, time: time - 16 }, frame);
      game.moveRacket('left', { x: 237, y: 300 - 4, time }, frame);
    } else game.moveRacket('left', { x: 237, y: 330, time }, frame);
    game.simulate(step);
  }
  assert.ok(flight(game) - start >= 3, `only ${flight(game) - start} hits`);
});

test('one slow, long swing through a floating shuttle is one touch, and the next swing is a new one', () => {
  const game = createGame({ withCpu: true });
  game.setEffects(false);
  game.setShuttle({ shape: 0, size: 0 });
  game.restart(0, 1);
  game.testShot({ x: 237, y: 340, vx: 0, vy: 0, hitter: 'right' });
  let time = 0;
  const move = (x, y) => { time += 50; game.moveRacket('left', { x, y, time }); for (let i = 0; i < 6; i++) game.simulate(step); };
  // 20 fps: the racket goes up through the shuttle and keeps going.
  for (let i = 0; i < 6; i++) move(237 + i * 2, 410 - i * 70);
  assert.equal(game.view().shuttle.touches, 1);
  assert.equal(game.view().shuttle.touchesBy, 'left');
});

test('a serve comes down anywhere on the server half, and the pause before it is longer', () => {
  const game = createGame({ withCpu: false });
  game.setEffects(false);
  const xs = { left: [], right: [] };
  for (let i = 0; i < 60; i++) {
    game.restart(0, 1);
    const view = game.view();
    xs[view.message.startsWith('left') ? 'left' : 'right'].push(view.shuttle.x);
  }
  assert.ok(xs.left.length > 0);
  assert.ok(Math.max(...xs.left) - Math.min(...xs.left) > 50, 'the left serve moves around a little');
  assert.ok(xs.left.every(x => x >= serveRange.left[0] && x <= serveRange.left[1]));
  assert.ok(betweenSeconds >= 1.1 && betweenSeconds <= 1.3);
});

test('a hard downward swing is capped at smashDownLimit between people, and keeps the old limit against the CPU', () => {
  const hit = (dx, dy, withCpu = false) => {
    const game = createGame({ withCpu });
    game.setEffects(false);
    game.setShuttle({ shape: 0, size: 0 });
    game.restart(0, 1);
    game.testShot({ x: 237, y: 200, vx: 0, vy: 0, hitter: 'right' });
    const frame = () => (withCpu ? undefined : { ...game.contactFrame(), time: 0 });
    game.moveRacket('left', { x: 237 - dx, y: 200 - dy, time: 0 }, frame());
    game.moveRacket('left', { x: 237, y: 200, time: 16 }, frame());
    return game.view().shuttle;
  };
  const down = hit(0, 80);
  assert.ok(down.vy <= smashDownLimit + 1 && down.vy > 500, `down ${down.vy}`);
  const cpu = hit(0, 80, true);
  assert.ok(cpu.vy > smashDownLimit + 100 && cpu.vy <= cpuSmashDownLimit + 1, `cpu ${cpu.vy}`);
  const side = hit(110, 0);
  assert.ok(Math.abs(side.vx) > 900, `side ${side.vx}`);
});

test('after a point the shuttle goes pale, glides to the next serve spot, and drops there solid', () => {
  const game = createGame({ withCpu: false });
  game.setEffects(false);
  game.setShuttle({ shape: 0, size: 0 });
  game.restart(0, 1);
  game.testShot({ x: 300, y: 420, vx: 0, vy: 700, hitter: 'right' });
  let guard = 0;
  while (game.view().phase !== 'between' && guard++ < 600) game.simulate(step);
  assert.equal(game.view().phase, 'between');
  const restX = game.view().shuttle.x;
  const seen = [];
  while (game.view().phase === 'between' && guard++ < 2000) {
    game.simulate(step);
    const v = game.view();
    if (v.phase === 'between') seen.push({ x: v.shuttle.x, y: v.shuttle.y, alpha: v.shuttleAlpha });
  }
  assert.equal(seen[0].alpha, ghostAlpha, 'pale at once, not fading');
  const last = seen.at(-1);
  assert.ok(Math.abs(last.y - 56) < 3, `ends at the serve height, ${last.y}`);
  assert.ok(last.alpha <= 0.4, `pale at the end, ${last.alpha}`);
  assert.notEqual(Math.round(seen[10].x), Math.round(last.x));
  assert.ok(serveRange.left[0] <= last.x + 0.5 || serveRange.right[0] <= last.x + 0.5);
  const live = game.view();
  assert.equal(live.phase, 'live');
  assert.ok(Math.abs(live.shuttle.x - last.x) < 3, 'the serve drops where the shuttle glided to');
  assert.equal(live.shuttleAlpha, undefined, 'solid the moment it drops');
  assert.ok(restX >= 0);
});

test('the opening countdown shows the pale shuttle at its serve spot', () => {
  const game = createGame({ withCpu: false });
  game.restart(3, 1);
  const v = game.view();
  assert.equal(v.phase, 'starting');
  assert.ok(v.shuttle && v.shuttleAlpha === ghostAlpha);
});

test('when the net was raised or lowered, the shuttle still glides to the next serve spot after the point', () => {
  const game = createGame({ withCpu: true });
  game.setEffects(false);
  game.setShuttle({ shape: 0, size: 0 });
  game.restart(0, 1);
  assert.ok(game.triggerEffect('highNet'));
  game.testShot({ x: 300, y: 420, vx: 0, vy: 700, hitter: 'left' });
  let guard = 0;
  while (game.view().phase !== 'between' && guard++ < 800) game.simulate(step);
  assert.equal(game.view().phase, 'between');
  for (let i = 0; i < 48; i++) game.simulate(step);
  assert.ok(game.view().shuttle.y < 400, `already on its way up, ${game.view().shuttle.y}`);
});

test('a shuttle that flew off the screen grows in pale at the next serve spot, one that stopped on court glides there', () => {
  const play = shot => {
    const game = createGame({ withCpu: true });
    game.setEffects(false);
    game.setShuttle({ shape: 0, size: 0 });
    game.restart(0, 1);
    game.testShot(shot);
    let guard = 0;
    while (game.view().phase !== 'between' && guard++ < 1500) game.simulate(step);
    assert.equal(game.view().phase, 'between');
    const seen = [];
    while (game.view().phase === 'between' && guard++ < 3000) {
      game.simulate(step);
      if (game.view().phase === 'between') seen.push(game.view().shuttle);
    }
    return { seen, live: game.view().shuttle };
  };
  const off = play({ x: 380, y: 200, vx: 1500, vy: -300, hitter: 'left' });
  assert.equal(off.seen[0].scale, 0);
  assert.equal(off.seen[0].y, 56, 'it appears at the serve height, with no travelling');
  assert.ok(off.seen.at(-1).scale > 0.99);
  assert.ok(off.seen.every(s => Math.abs(s.x - off.seen.at(-1).x) < 0.5), 'the spot never moves');
  assert.equal(off.live.scale, undefined);
  const floor = play({ x: 300, y: 420, vx: 0, vy: 700, hitter: 'left' });
  assert.equal(floor.seen[0].scale, undefined);
  assert.ok(floor.seen[0].y > 300 && floor.seen.at(-1).y < 60);
});

test('the waiting shuttle already has the next serve\'s shape and size, so nothing changes when it drops', () => {
  for (const shot of [{ x: 300, y: 420, vx: 0, vy: 700, hitter: 'left' }, { x: 380, y: 200, vx: 1500, vy: -300, hitter: 'left' }]) {
    const game = createGame({ withCpu: true, bombEffects: true });
    game.setEffects(false);
    game.restart(0, 1);
    game.testShot(shot);
    let guard = 0;
    while (game.view().phase !== 'between' && guard++ < 1500) game.simulate(step);
    const waiting = game.view().shuttle;
    const middle = [];
    while (game.view().phase === 'between' && guard++ < 3000) {
      game.simulate(step);
      if (game.view().phase === 'between') middle.push(game.view().shuttle);
    }
    assert.ok(middle.every(s => s.shape === waiting.shape && s.size === waiting.size), 'one shape and size all through the wait');
    const live = game.view().shuttle;
    assert.equal(live.shape, waiting.shape);
    assert.equal(live.size, waiting.size);
    assert.equal(game.view().bomb, undefined);
  }
});
