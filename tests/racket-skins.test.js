import test from 'node:test';
import assert from 'node:assert/strict';
import { catalog, dailyMedals, shelfFor, racketById } from '../rackets.js';
import { drawSkin, skinIds, eyesMood } from '../racket-skins.js';

// A canvas that remembers what it was asked to draw and complains about nothing, so a skin can be run with no screen.
function fakeContext() {
  const calls = [];
  const target = { calls, canvasStack: 0 };
  const proxy = new Proxy(target, {
    get(object, name) {
      if (name in object) return object[name];
      if (name === 'save') return () => { object.canvasStack++; calls.push('save'); };
      if (name === 'restore') return () => { object.canvasStack--; calls.push('restore'); };
      if (name === 'createRadialGradient' || name === 'createLinearGradient') return () => ({ addColorStop() {} });
      return (...args) => { calls.push([name, ...args]); return undefined; };
    },
    set(object, name, value) { object[name] = value; return true; }
  });
  return proxy;
}

const facts = (extra = {}) => ({
  x: 100, y: 100, r: 22, t: 1.3, ink: '#1c3b2c', score: 7, toward: { dx: 60, dy: -40, dist: 72 }, vx: 120, vy: -90, sinceHit: 9,
  flash: undefined, mirror: false, reduced: false, state: {}, ...extra
});

test('every skin in the catalog has a drawing, and every drawing is in the catalog', () => {
  assert.deepEqual([...skinIds].sort(), catalog.filter(item => item.kind === 'racket' && item.id !== 'classic').map(item => item.id).sort());
});

test('every skin draws in every situation without leaving the canvas unbalanced', () => {
  const situations = [
    {}, { toward: undefined }, { mirror: true }, { reduced: true }, { sinceHit: 0.05 }, { flash: { mine: true, age: 0.2 } },
    { flash: { mine: false, age: 0.5 } }, { vx: 0, vy: 0 }, { vx: 2000, vy: -2000 }, { r: 60 }, { t: 0 }
  ];
  for (const id of skinIds) {
    for (const extra of situations) {
      const c = fakeContext();
      assert.equal(drawSkin(c, id, facts(extra)), true, id);
      assert.equal(c.canvasStack, 0, `${id} left a save() open`);
      assert.ok(c.calls.length > 5, `${id} drew something`);
    }
  }
  assert.equal(drawSkin(fakeContext(), 'nonsense', facts()), false);
});

test('the billiard ball follows the score, from the cue ball to the new designs past fifteen', () => {
  const numbers = score => {
    const c = fakeContext();
    drawSkin(c, 'billiard', facts({ score }));
    return c.calls.filter(call => Array.isArray(call) && call[0] === 'fillText').map(call => call[1]);
  };
  assert.deepEqual(numbers(0), [], 'the cue ball has no number');
  for (const score of [1, 8, 9, 15, 16, 20]) assert.deepEqual(numbers(score), [String(score)]);
  assert.deepEqual(numbers(35), ['20'], 'past twenty it stays on the last ball');
  assert.deepEqual(numbers(-3), []);
});

test('eyes look the way the shuttle is, and settle over a few frames', () => {
  const state = {};
  const pupil = x => {
    const c = fakeContext();
    drawSkin(c, 'eyes', facts({ state, t: x.t, toward: x.toward }));
    return c.calls.filter(call => Array.isArray(call) && call[0] === 'arc').map(call => call[1]);
  };
  pupil({ t: 0, toward: { dx: 1, dy: 0, dist: 50 } });
  let last;
  for (let i = 1; i < 30; i++) last = pupil({ t: i / 60, toward: { dx: 1, dy: 0, dist: 50 } });
  assert.ok(state.gx > 0.9, 'looking right: ' + state.gx);
  for (let i = 30; i < 90; i++) pupil({ t: i / 60, toward: { dx: -1, dy: 0, dist: 50 } });
  assert.ok(state.gx < -0.9, 'looking left: ' + state.gx);
  assert.ok(last);
});

test('the compass needle turns toward the shuttle without jumping', () => {
  const state = {};
  const draw = (t, toward) => drawSkin(fakeContext(), 'compass', facts({ state, t, toward }));
  draw(0, { dx: 0, dy: -1, dist: 50 });
  const start = state.needle;
  draw(1 / 60, { dx: 1, dy: 0, dist: 50 });
  assert.ok(Math.abs(state.needle - start) < 0.4, 'one frame turns it only a little');
  for (let i = 2; i < 80; i++) draw(i / 60, { dx: 1, dy: 0, dist: 50 });
  assert.ok(Math.abs(state.needle) < 0.05, 'then it points right');
});

test('the flame skin keeps its own flame, apart from the shuttle\'s', () => {
  const a = {}, b = {};
  for (let i = 0; i < 40; i++) {
    drawSkin(fakeContext(), 'flame', facts({ state: a, t: i / 60, x: 100 + i * 6, vx: 400, vy: 0 }));
    drawSkin(fakeContext(), 'flame', facts({ state: b, t: i / 60, x: 400 - i * 6, vx: -400, vy: 0 }));
  }
  assert.ok(a.path && b.path && a.path !== b.path);
  assert.ok(a.path.at(-1).x < a.path[0].x && b.path.at(-1).x > b.path[0].x, 'the two tails trail opposite ways');
  assert.ok(a.heat > 0.6, 'a fast racket burns brighter');
});

test('the shelf shows three skins for sale, the same for everyone on a day', () => {
  const a = shelfFor('2026-12-02');
  assert.equal(a.length, 3);
  assert.ok(a.every(item => item.price > 0 && racketById(item.id)));
  assert.deepEqual(a.map(item => item.id), shelfFor('2026-12-02').map(item => item.id));
  assert.ok(new Set(Array.from({ length: 12 }, (_, i) => shelfFor('2026-12-' + String(i + 1).padStart(2, '0')).map(item => item.id).join())).size > 1);
});

test('Mint Court medals keep their ranks and never enter the shop rotation', () => {
  assert.deepEqual(dailyMedals.map(item => [item.id, item.dailyRank]), [
    ['mint-court-gold', 1], ['mint-court-silver', 2], ['mint-court-bronze', 3]
  ]);
  const fullShelf = shelfFor('2026-12-19', catalog.length);
  for (const item of dailyMedals) {
    assert.equal(item.price, 0);
    assert.ok(!fullShelf.includes(item));
    const c = fakeContext();
    drawSkin(c, item.id, facts({ score: 15, mirror: true }));
    assert.deepEqual([...new Set(c.calls.filter(call => call[0] === 'fillText').map(call => call[1]))], [String(item.dailyRank)]);
  }
});

test('the medal rally accelerates on hits, celebrates only its own point and respects reduced motion', () => {
  const frame = extra => {
    const c = fakeContext();
    drawSkin(c, dailyMedals[0].id, facts({ state: { t: 1.25 }, ...extra }));
    return c.calls;
  };
  const normal = frame({});
  const point = { flash: { mine: true, age: 0.12 } };
  const players = calls => calls.filter(call => call[0] === 'arc' && call[3] === 18);
  const shuttleX = calls => calls.filter(call => call[0] === 'translate').at(-1)[1];
  assert.ok(shuttleX(frame({ sinceHit: 0.01 })) > shuttleX(normal));
  assert.ok(players(frame(point)).every((player, i) => player[2] < players(normal)[i][2]));
  assert.deepEqual(frame({ flash: { mine: false, age: 0.12 } }), normal);
  assert.deepEqual(frame({ ...point, sinceHit: 0, reduced: true }), frame({ reduced: true, t: 3 }));
});

test('prices follow the plan: plain is free, shop rackets cost 120 to 240 coins', () => {
  assert.equal(racketById('classic').price, 0);
  for (const item of catalog.filter(entry => entry.kind === 'racket' && entry.id !== 'classic' && !dailyMedals.includes(entry))) assert.ok(item.price >= 120 && item.price <= 240, item.id);
  for (const item of catalog.filter(entry => entry.kind === 'background' && entry.id !== 'stadium')) assert.ok(item.price >= 360 && item.price <= 600, item.id);
  assert.equal(racketById('billiard').price, 180);
  assert.equal(racketById('flame').price, 240);
});

test('eyes draw two eyes, and the face follows the moment', () => {
  const c = fakeContext();
  drawSkin(c, 'eyes', facts({ colour: '#3f6fb0' }));
  assert.ok(c.calls.filter(call => call[0] === 'ellipse').length >= 2, 'two eyes');
  assert.equal(eyesMood(facts({ effect: 'shock' })).squeeze, 1);
  assert.equal(eyesMood(facts({ effect: 'freeze' })).worry, 1);
  assert.equal(eyesMood(facts({ effect: 'balloon' })).surprise, 1);
  assert.equal(eyesMood(facts({ flash: { mine: true, age: 0.2 } })).happy, 1);
  assert.equal(eyesMood(facts({ flash: { mine: false, age: 0.2 } })).worry, 1);
  assert.equal(eyesMood(facts()).squeeze, 0);
  for (const effect of [undefined, 'shock', 'freeze', 'invisible', 'decoy', 'balloon']) drawSkin(fakeContext(), 'eyes', facts({ effect, mirror: true }));
});

test('skins with a colour list have a default first; fixed-look skins have none', () => {
  for (const id of ['classic', 'eyes', 'swirl', 'minicourt', 'compass']) assert.match(racketById(id).colours[0], /^#[0-9a-f]{6}$/i, id);
  for (const id of ['billiard', 'eclipse', 'flame', 'wings']) assert.equal(racketById(id).colours, undefined, id);
});
