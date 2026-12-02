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

const facts = (extra = {}) => ({ t: 3.2, lead: 0, state: {}, reduced: false, width: 900, floor: 480, ...extra });

test('every background in the shop but the plain stadium has a drawing, and every drawing is in the shop', () => {
  const shop = catalog.filter(item => item.kind === 'background' && item.id !== 'stadium').map(item => item.id);
  assert.deepEqual([...backdropIds].sort(), shop.sort());
  assert.equal(drawBackdrop(fakeContext(), 'stadium', facts(), 'overlay'), false);
});

test('backgrounds draw in every situation and leave the canvas balanced', () => {
  for (const id of backdropIds) {
    for (const layer of ['scenery', 'overlay']) {
      for (const extra of [{}, { lead: 2 }, { lead: -3 }, { reduced: true }, { t: 0 }]) {
        const c = fakeContext();
        assert.equal(drawBackdrop(c, id, facts(extra), layer), true);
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
