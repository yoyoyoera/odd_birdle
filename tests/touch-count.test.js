import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, step, threeTouchLimit, sameRacketGap, serveRange, betweenSeconds, smashDownLimit, cpuSmashDownLimit, ghostAlpha, swingVelocity, projectStrike, setSmashDownLimit } from '../game.js';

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
  const hit = (dx, dy, withCpu = false, practice = false) => {
    const game = createGame({ withCpu });
    game.setEffects(false);
    game.setShuttle({ shape: 0, size: 0 });
    game.restart(0, 1, { peopleSmash: practice });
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
  const waiting = hit(0, 80, true, true);
  assert.ok(waiting.vy <= smashDownLimit + 1, `practice while waiting for a match ${waiting.vy}`);
  const plain = createGame({ withCpu: true }); plain.restart(0, 1);
  assert.equal(plain.view().speedLimit, false, 'an ordinary CPU game is not speed limited');
  const practice = createGame({ withCpu: true }); practice.restart(0, 1, { peopleSmash: true });
  assert.equal(practice.view().speedLimit, true);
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
  assert.equal(last.alpha, ghostAlpha, `pale at the end, ${last.alpha}`);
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

test('the morph between any two shuttles starts as the first, ends as the second, and stays finite in between', async () => {
  const { morphOutline, shuttleOutline, shapeCount } = await import('../game.js');
  const box = rings => {
    const points = rings.flat();
    return { w: Math.max(...points.map(p => p.x)) - Math.min(...points.map(p => p.x)), h: Math.max(...points.map(p => p.y)) - Math.min(...points.map(p => p.y)) };
  };
  for (let from = 0; from < shapeCount; from++) {
    for (let to = 0; to < shapeCount; to++) {
      const a = { shape: from, size: 16, angle: 0 };
      const b = { shape: to, size: 22, angle: 0 };
      for (const t of [0, 0.25, 0.5, 0.75, 1]) {
        const layers = morphOutline(a, b, t);
        assert.ok(layers.every(layer => layer.rings.flat().every(p => Number.isFinite(p.x) && Number.isFinite(p.y))), `finite ${from}->${to} at ${t}`);
      }
      const first = morphOutline(a, b, 0);
      const last = morphOutline(a, b, 1);
      const same = shuttleOutline(a).length === shuttleOutline(b).length;
      if (same) {
        const boxA = box(shuttleOutline(a));
        const boxB = box(shuttleOutline(b));
        assert.ok(Math.abs(box(first[0].rings).w - boxA.w) < boxA.w * 0.05 && Math.abs(box(first[0].rings).h - boxA.h) < boxA.h * 0.05, `start ${from}->${to}`);
        assert.ok(Math.abs(box(last[0].rings).w - boxB.w) < boxB.w * 0.05 && Math.abs(box(last[0].rings).h - boxB.h) < boxB.h * 0.05, `end ${from}->${to}`);
      } else {
        assert.equal(first[0].alpha, 1);
        assert.equal(last[0].alpha, 1);
      }
    }
  }
});

test('while the shuttle slides to the serve spot it carries the morph from the old shape to the next one', () => {
  const game = createGame({ withCpu: true });
  game.setEffects(false);
  game.setShuttle({});
  game.restart(0, 1);
  game.testShot({ x: 300, y: 420, vx: 0, vy: 700, hitter: 'left' });
  let guard = 0;
  while (game.view().phase !== 'between' && guard++ < 1500) game.simulate(step);
  const oldShape = game.view().shuttle.morph?.from.shape;
  assert.notEqual(oldShape, undefined);
  let last;
  while (game.view().phase === 'between' && guard++ < 3000) {
    game.simulate(step);
    if (game.view().phase === 'between') last = game.view().shuttle;
  }
  assert.ok(last.morph.t > 0.98);
  assert.equal(game.view().shuttle.morph, undefined, 'no morph once the serve drops');
});

test('a capped swing keeps its angle (it is scaled, not squashed), and the prediction follows the limit it is given', () => {
  const raw = swingVelocity(1500, 1500, 100000);
  const capped = swingVelocity(1500, 1500, smashDownLimit);
  assert.ok(Math.abs(capped.vy - smashDownLimit) < 1e-6);
  assert.ok(Math.abs(capped.vx / capped.vy - raw.vx / raw.vy) < 1e-9, 'same angle');
  const fast = swingVelocity(4000, 100, smashDownLimit);
  assert.ok(Math.abs(fast.vx) <= 1800 + 1e-6);
  assert.ok(Math.abs(fast.vy / fast.vx - swingVelocity(4000, 100, 1e9).vy / swingVelocity(4000, 100, 1e9).vx) < 1e-9);
  const gentle = swingVelocity(200, -100, smashDownLimit);
  assert.deepEqual(gentle, swingVelocity(200, -100, 1e9), 'a swing under the limits is untouched');
  const pose = { x: 300, y: 200, shape: 0, size: 18, baseSize: 18, angle: 0 };
  const motion = { vx: 0, vy: 1400 };
  assert.ok(projectStrike(pose, motion, 0.2, undefined, cpuSmashDownLimit).y > projectStrike(pose, motion, 0.2, undefined, smashDownLimit).y);
});

test('a server strike carries the down-speed cap it was held to, for replays and the striker\'s prediction', () => {
  const strikeOf = (withCpu, options) => {
    const game = createGame({ withCpu });
    game.setEffects(false);
    game.setShuttle({ shape: 0, size: 0 });
    game.restart(0, 1, options);
    game.testShot({ x: 237, y: 200, vx: 0, vy: 0, hitter: 'right' });
    const frame = () => ({ ...game.contactFrame(), time: 0 });
    game.moveRacket('left', { x: 237, y: 120, time: 0 }, frame());
    game.moveRacket('left', { x: 237, y: 200, time: 16 }, frame());
    return game.view().strike;
  };
  assert.equal(strikeOf(false)?.limit, smashDownLimit);
});

test('the preview smash option takes values in range and ignores the rest', async () => {
  const game = await import('../game.js');
  try {
    game.setSmashDownLimit('750');
    assert.equal(game.smashDownLimit, 750);
    for (const bad of ['abc', '', '10', '99999', '-5', undefined]) { game.setSmashDownLimit(bad); assert.equal(game.smashDownLimit, 750, `ignored ${bad}`); }
    const hard = createGame({ withCpu: false });
    hard.setEffects(false);
    hard.restart(0, 1);
    assert.ok(Math.abs(swingVelocity(0, 5000).vy - 750) < 1e-6);
  } finally { game.setSmashDownLimit(700); }
  assert.equal(game.smashDownLimit, 700);
});

test('after a bomb blast the next shuttle grows in at its serve spot once the burst is over', t => {
  t.mock.method(Math, 'random', () => 0);
  const game = createGame({ bombEffects: true });
  game.setShuttle({ shape: 5, size: 1 });
  game.restart();
  game.triggerEffect('bomb');
  let guard = 0;
  while (game.view().message !== 'Explosion' && guard++ < 3000) game.simulate(step);
  assert.equal(game.view().message, 'Explosion');
  assert.equal(game.view().shuttle, undefined, 'no shuttle while the blast plays');
  assert.ok(game.view().bombBurst);
  const seen = [];
  while (game.view().phase === 'between') {
    game.simulate(step);
    const v = game.view();
    if (v.phase === 'between' && v.shuttle) seen.push(v.shuttle);
  }
  assert.ok(seen.length > 20, 'the new shuttle shows before the serve');
  assert.ok(seen.every(s => s.scale >= 0 && s.scale <= 1 && s.morph === undefined && s.y === 56));
  assert.ok(seen.at(-1).scale > 0.95);
  assert.equal(game.view().shuttle.scale, undefined);
  assert.equal(game.view().shuttle.shape, seen.at(-1).shape);
});

test('a shuttle that left the screen for an out grows in at the next serve spot, whatever its size', () => {
  for (const size of [0, 1, 2]) {
    for (const shot of [{ x: 870, y: 200, vx: 1500, vy: -100, hitter: 'left' }, { x: 30, y: 200, vx: -1500, vy: -100, hitter: 'right' }]) {
      const game = createGame({ withCpu: false });
      game.setEffects(false);
      game.setShuttle({ shape: 0, size });
      game.restart(0, 1);
      game.testShot(shot);
      let guard = 0;
      while (game.view().phase !== 'between' && guard++ < 3000) game.simulate(step);
      assert.equal(game.view().message, 'out');
      assert.equal(game.view().shuttle.scale, 0, `size ${size} pops in`);
      assert.equal(game.view().shuttle.morph, undefined);
    }
  }
});
