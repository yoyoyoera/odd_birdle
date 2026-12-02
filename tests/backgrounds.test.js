import test from 'node:test';
import assert from 'node:assert/strict';
import { catalog } from '../rackets.js';
import { drawBackdrop, backdropIds } from '../backgrounds.js';

// A canvas that remembers what it was asked to draw and complains about nothing.
function fakeContext() {
  const calls = [];
  return new Proxy({ calls, stack: 0 }, {
    get(object, name) {
      if (name in object) return object[name];
      if (name === 'save') return () => { object.stack++; };
      if (name === 'restore') return () => { object.stack--; };
      if (name === 'createLinearGradient' || name === 'createRadialGradient') return () => ({ addColorStop() {} });
      return (...args) => { calls.push([name, ...args]); };
    },
    set(object, name, value) { object[name] = value; return true; }
  });
}

const facts = (extra = {}) => ({ t: 3.2, lead: 0, state: {}, reduced: false, width: 900, floor: 480, half: 0, area: { x0: -120, y0: -40, x1: 450, y1: 560 }, ...extra });

test('every background in the shop but the plain stadium has a drawing, and every drawing is in the shop', () => {
  const shop = catalog.filter(item => item.kind === 'background' && item.id !== 'stadium').map(item => item.id);
  assert.deepEqual([...backdropIds].sort(), shop.sort());
  assert.equal(drawBackdrop(fakeContext(), 'stadium', facts(), 'overlay'), false);
});

test('backgrounds draw in every situation and leave the canvas balanced', () => {
  for (const id of backdropIds) {
    for (const layer of ['scenery', 'overlay', 'adorn']) {
      for (const extra of [{}, { lead: 2 }, { lead: -3 }, { reduced: true }, { t: 0 }]) {
        const c = fakeContext();
        const drew = drawBackdrop(c, id, facts(extra), layer, { x: 100, y: 80, s: 1, row: 1, hair: 2 });
        assert.equal(drew, !(id === 'vault' && layer === 'scenery'));   // the vault has no wall of its own
        assert.equal(c.stack, 0, `${id} ${layer} leaves saves unbalanced`);
      }
    }
  }
});

test('the weather follows the score: sun ahead, cloud level, rain behind, turning over about a second', () => {
  const state = {};
  const weights = lead => { drawBackdrop(fakeContext(), 'weather', facts({ state, lead, t: state.t === undefined ? 0 : state.t + 0.05 }), 'overlay'); return state.w; };
  let w = weights(0);
  assert.ok(w.cloud > 0.99, 'level starts cloudy');
  for (let i = 0; i < 60; i++) w = weights(2);
  assert.ok(w.sun > 0.95 && w.cloud < 0.05, 'ahead: sun');
  w = weights(-1);
  assert.ok(w.sun > 0.8, 'one frame later it has barely moved');
  for (let i = 0; i < 60; i++) w = weights(-1);
  assert.ok(w.rain > 0.95, 'behind: rain');
});

test('a point for you and a point against you are noticed once each, and a comeback raises the rainbow', () => {
  const state = {};
  let t = 0;
  const frame = lead => { t += 0.05; drawBackdrop(fakeContext(), 'weather', facts({ state, lead, t }), 'overlay'); };
  frame(0); frame(1);
  const first = state.sunAt;
  assert.equal(first, t, 'the point for you');
  frame(1);
  assert.equal(state.sunAt, first, 'not again while nothing changes');
  frame(0);
  assert.equal(state.zapAt, t, 'the point against you');
  frame(-1); frame(-1);
  assert.equal(state.rainbowAt, undefined);
  frame(1);
  assert.equal(state.rainbowAt, t, 'sun after rain');
});

test('each half keeps its own weather, and the crowd puts on raincoats only in rain', () => {
  const left = {}, right = {};
  for (let i = 0; i < 60; i++) {
    drawBackdrop(fakeContext(), 'weather', facts({ state: left, lead: 2, t: i * 0.05, half: 0 }), 'overlay');
    drawBackdrop(fakeContext(), 'weather', facts({ state: right, lead: -2, t: i * 0.05, half: 1 }), 'overlay');
  }
  assert.ok(left.w.sun > 0.9 && right.w.rain > 0.9);
  const person = { x: 100, y: 80, s: 1, row: 0, hair: 0 };
  const dry = fakeContext(), wet = fakeContext();
  drawBackdrop(dry, 'weather', facts({ state: left, lead: 2, t: 3.1 }), 'adorn', person);
  drawBackdrop(wet, 'weather', facts({ state: right, lead: -2, t: 3.1 }), 'adorn', person);
  assert.ok(dry.calls.some(call => call[0] === 'fillRect'), 'sunglasses in the sun');
  assert.ok(wet.calls.some(call => call[0] === 'arc'), 'a raincoat in the rain');
});
