import test from 'node:test';
import assert from 'node:assert/strict';
import { catalog } from '../rackets.js';
import { drawBackdrop, backdropIds, gamePaletteForBackdrop } from '../backgrounds.js';
import { auctionArm, auctionBidders, auctionSeatHidden } from '../auction-backdrop.js';
import { pavilionArm, pavilionStyle, pavilionUmbrellas } from '../pavilion-backdrop.js';
import { drawPlatformTicket, platformDetectives, platformTrainAge } from '../platform-backdrop.js';
import { christmasGiftsAt, christmasId, christmasSeats, launchChristmasGifts } from '../christmas-backdrop.js';
import { makeStands } from '../stands.js';

// A canvas that remembers what it was asked to draw and complains about nothing.
function fakeContext() {
  const calls = [];
  return new Proxy({ calls, stack: 0, globalAlpha: 1 }, {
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

const facts = (extra = {}) => ({ t: 3.2, lead: 0, state: {}, reduced: false, width: 900, floor: 448, half: 0,
  span: [0, 450], area: { x0: -120, y0: -40, x1: 450, y1: 560 }, ...extra });

test('every background in the shop but the plain stadium has a drawing, and every drawing is in the shop', () => {
  const shop = catalog.filter(item => item.kind === 'background' && item.id !== 'stadium').map(item => item.id);
  assert.deepEqual([...backdropIds].sort(), shop.sort());
  assert.equal(drawBackdrop(fakeContext(), 'stadium', facts(), 'overlay'), false);
});

test('each themed background supplies its own fixed game palette', () => {
  const inks = new Set();
  for (const id of backdropIds) {
    const style = gamePaletteForBackdrop(id);
    for (const key of ['page', 'pageHover', 'court', 'courtHover', 'ink', 'floor', 'line', 'net']) {
      assert.match(style[key], /^#[0-9a-f]{6}$/i, `${id} supplies ${key}`);
    }
    assert.equal(gamePaletteForBackdrop(id), style);
    inks.add(style.ink);
  }
  assert.equal(inks.size, backdropIds.length);
  assert.equal(gamePaletteForBackdrop('stadium'), undefined);
});

test('backgrounds draw in every situation and leave the canvas balanced', () => {
  for (const [id, layers] of [
    ['weather', ['scenery', 'court', 'overlay', 'front', 'trim', 'adorn']],
    ['night-platform', ['scenery', 'court', 'overlay', 'trim', 'adorn']],
    [christmasId, ['scenery', 'court', 'overlay', 'trim', 'seat', 'adorn']],
    ['vault', ['scenery', 'court', 'overlay', 'front', 'trim', 'adorn']]
  ]) {
    for (const layer of layers) {
      for (const extra of [{}, { lead: 2 }, { lead: -3 }, { reduced: true }, { t: 0 }]) {
        const c = fakeContext();
        const drew = drawBackdrop(c, id, facts({ trim: { kind: 'step', top: 150, h: 24 }, edge: 'left', ...extra }),
          layer, { x: 100, y: 80, s: 1, row: 1, hair: 2 });
        assert.equal(drew, true);
        assert.equal(c.stack, 0, `${id} ${layer} leaves saves unbalanced`);
      }
    }
  }
});

test('every Rudolph sits directly next to Santa on the same themed half', () => {
  for (let seed = 1; seed <= 24; seed++) {
    const { people } = makeStands(seed * 18719, 0.7);
    for (const half of [0, 1]) {
      const cast = christmasSeats(people, half, true);
      const rudolf = [...cast].find(([, role]) => role === 'rudolf')[0];
      const row = people.filter(person => person.row === rudolf.row && +(person.x >= 450) === half);
      const neighbor = row[row.indexOf(rudolf) + (half ? 1 : -1)];
      assert.equal(cast.get(neighbor), 'santa');
      assert.ok(Math.abs(neighbor.x - rudolf.x) <= 50 * rudolf.s + 20);
    }
  }
  const alone = { x: 180, row: 3, s: 1.12 };
  assert.deepEqual([...christmasSeats([alone], 0)], [[alone, 'santa']]);
});

test('both Christmas halves seat a snowman that moves only its pupils toward the shuttle', () => {
  const { people } = makeStands(8831743, .82);
  for (const half of [0, 1]) {
    const cast = christmasSeats(people, half, true);
    const [[person]] = [...cast].filter(([, role]) => role === 'snowman');
    assert.equal(+(person.x >= 450), half);
    const draw = x => {
      const c = fakeContext();
      drawBackdrop(c, christmasId, facts({ half, cast }), 'seat', person, { x, y: 238 });
      return c.calls;
    };
    const left = draw(person.x - 160);
    const right = draw(person.x + 160);
    const changed = left.map((call, index) => [call, right[index]])
      .filter(([first, second]) => JSON.stringify(first) !== JSON.stringify(second));
    assert.equal(changed.length, 2);
    for (const [first, second] of changed) {
      assert.equal(first[0], 'ellipse');
      assert.ok(second[1] > first[1]);
      assert.deepEqual(first.slice(2), second.slice(2));
    }
  }
});

test('the last Christmas gift is larger, bounces once and stays settled on the winner’s half', () => {
  for (const side of ['left', 'right']) {
    const show = launchChristmasGifts(side, 5000, () => .5);
    const normal = christmasGiftsAt(show, 6500);
    const finalGift = time => christmasGiftsAt(show, 5000 + time).at(-1);
    assert.equal(normal.length, 18);
    assert.ok(finalGift(1700).size > Math.max(...normal.map(gift => gift.size)));
    for (const gift of christmasGiftsAt(show, 7800)) assert.equal(gift.x < 450, side === 'left');
    assert.ok(finalGift(2620).y > finalGift(2780).y, 'floor contact followed by a bounce');
    assert.equal(finalGift(2980).y, finalGift(3400).y, 'the box settles after one bounce');
    assert.deepEqual(christmasGiftsAt(show, 65000), christmasGiftsAt(show, 8400));
  }
});

test('the station stays inside its half and the train stops at the same alignment', () => {
  for (const half of [0, 1]) {
    const p = facts({ half, split: true, span: [half * 450, (half + 1) * 450] });
    const backdrop = extra => {
      const ctx = fakeContext();
      drawBackdrop(ctx, 'night-platform', { ...p, ...extra }, 'scenery');
      return ctx.calls;
    };
    const court = fakeContext();
    drawBackdrop(court, 'night-platform', p, 'court');
    assert.deepEqual(court.calls.find(call => call[0] === 'rect'), ['rect', p.span[0], 0, 450, 500]);
    assert.deepEqual(court.calls.find(call => call[0] === 'fillRect' && call[2] === 448), ['fillRect', p.span[0], 448, 450, 52]);
    const idle = backdrop({});
    assert.notDeepEqual(backdrop({ trainAge: 1.5 }), idle);
    assert.deepEqual(backdrop({ trainAge: 3.2 }), idle);
    assert.deepEqual(backdrop({ reduced: true, t: 0, trainAge: 1.5 }), backdrop({ reduced: true, t: 0 }));
  }
});

test('the train runs when its player scores and clears between games', () => {
  const state = {};
  const age = (t, score) => platformTrainAge({ state, t }, score);
  assert.equal(age(8, 1), Infinity);
  assert.equal(age(9, 2), 0);
  assert.equal(age(10, 3), 1, 'another point during the same roll does not jump the windows backwards');
  assert.equal(age(12, 3), 3);
  assert.equal(age(13, 0), Infinity);
  assert.equal(age(15, 1), 0);
});

test('the station casts detectives on each side', () => {
  const people = [[157, 3], [337, 2], [743, 3], [563, 2]].map(([x, row]) => ({ x, row, y: 112, s: 1 }));
  for (const half of [0, 1]) {
    const p = facts({ half, split: true });
    p.detectives = platformDetectives(people, p);
    assert.deepEqual(p.detectives, people.slice(half * 2, half * 2 + 2));
    const c = fakeContext();
    drawBackdrop(c, 'night-platform', p, 'adorn', p.detectives[1]);
    assert.ok(c.calls.some(call => call[0] === 'fillRect'));
    assert.equal(c.stack, 0);
  }
});

test('the enlarged Busan map stays on its half without labels and faces the screen when the court flips', () => {
  for (const [half, split, display, mirrored, x] of [
    [0, false, true, false, 105.4], [0, false, true, true, 412.6],
    [1, false, false, false, undefined], [1, true, true, false, 487.4]
  ]) {
    const c = fakeContext();
    const p = facts({ half, split, display, mirrored, span: [half * 450, (half + 1) * 450] });
    drawBackdrop(c, 'night-platform', p, 'court');
    const origin = c.calls.find(call => call[0] === 'translate' && call[2] === 235);
    assert.equal(origin && Math.round(origin[1] * 10) / 10, x);
    assert.deepEqual(c.calls.find(call => call[0] === 'scale' && call[2] === 1.28),
      x === undefined ? undefined : ['scale', mirrored ? -1.28 : 1.28, 1.28]);
    assert.ok(!c.calls.some(call => call[0] === 'fillText'));
  }
});

test('the station lights both sides of the centre with one lamp per side', () => {
  for (const [span, expected] of [
    [[0, 900], [227, 673]], [[0, 450], [227]], [[450, 900], [673]]
  ]) {
    const c = fakeContext();
    drawBackdrop(c, 'night-platform', facts({ span, display: false }), 'court');
    assert.deepEqual(c.calls.filter(call => call[0] === 'translate' && call[2] === 178).map(call => call[1]), expected);
    const ceiling = fakeContext();
    drawBackdrop(ceiling, 'night-platform', facts({ span }), 'scenery');
    assert.deepEqual(ceiling.calls.filter(call => call[0] === 'fillRect' && call[2] === 9 && call[3] === 154)
      .map(call => call[1] + 77), expected);
  }
});

test('a platform victory ticket has two notched ends and a printed stub', () => {
  const c = fakeContext();
  drawPlatformTicket(c, 8);
  assert.equal(c.calls.filter(call => call[0] === 'quadraticCurveTo').length, 2);
  assert.ok(c.calls.some(call => call[0] === 'fillRect' && call[1] === 4));
  assert.equal(c.stack, 0);
});

test('the auction fills its exact half and keeps the display and bidders on that side', () => {
  const leftSeat = { x: 125, row: 2 };
  const rightSeat = { x: 775, row: 2 };
  const bidders = [240, 300, 360, 540, 600, 660].map(x => ({ x, row: 3 }));
  for (const half of [0, 1]) {
    const span = [half * 450, (half + 1) * 450];
    const p = facts({ half, span });
    const c = fakeContext();
    drawBackdrop(c, 'vault', p, 'court');
    assert.deepEqual(c.calls.find(call => call[0] === 'fillRect'), ['fillRect', span[0], 178, 450, 270]);
    assert.equal(auctionSeatHidden(half ? rightSeat : leftSeat, p), true);
    assert.equal(auctionSeatHidden(half ? leftSeat : rightSeat, p), false);
    p.bidders = auctionBidders(bidders, p);
    assert.equal(p.bidders.length, 2);
    assert.ok(p.bidders.every(person => person.x > span[0] && person.x < span[1]));
    assert.equal(auctionArm(p.bidders[0], p), half ? -1 : 1);
    assert.deepEqual(auctionBidders(bidders, { ...p, display: false }), []);
  }
});

test('turning the court around unmirrors only the numbers on the auction signs', () => {
  const bidders = [{ x: 240, y: 130, s: 1, row: 3 }, { x: 360, y: 130, s: 1, row: 3 }];
  for (const mirrored of [false, true]) {
    for (const [index, person] of bidders.entries()) {
      const c = fakeContext();
      drawBackdrop(c, 'vault', facts({ bidders, mirrored }), 'adorn', person);
      const number = c.calls.findIndex(call => call[0] === 'fillText');
      assert.deepEqual(c.calls[number], ['fillText', index ? '7' : '3', 0, -13.5]);
      assert.deepEqual(c.calls.filter(call => call[0] === 'scale'), mirrored ? [['scale', -1, 1]] : []);
      if (mirrored) assert.deepEqual(c.calls[number - 1], ['scale', -1, 1]);
      assert.equal(c.stack, 0);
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

test('each half has its own weather and spectators raise the umbrellas from their own side', () => {
  const people = [[123, 3], [302, 2], [777, 3], [598, 2]].map(([x, row]) => ({ x, y: 115, s: 1, row }));
  const left = facts({ lead: 2 });
  const right = facts({ lead: -2, half: 1 });
  left.umbrellas = pavilionUmbrellas(people, left);
  right.umbrellas = pavilionUmbrellas(people, right);
  assert.deepEqual(left.umbrellas, people.slice(0, 2));
  assert.deepEqual(right.umbrellas, people.slice(2));
  assert.equal(pavilionArm(left, people[0]), 1);
  assert.equal(pavilionArm(right, people[2]), -1);
  assert.equal(pavilionArm(right, people[0]), 0);
  assert.notEqual(pavilionStyle(left).court, pavilionStyle(right).court);
  right.lead = 0;
  right.t += .05;
  right.reduced = true;
  assert.equal(pavilionArm(right, people[2]), 0, 'the umbrellas close at a tie');
  assert.equal(right.state.w.cloud, 1, 'reduced motion shows the new weather immediately');
});

test('pavilion sunlight covers the themed stands and court in one continuous wash', () => {
  const c = fakeContext();
  drawBackdrop(c, 'weather', facts({ lead: 1, span: [450, 900] }), 'front');
  assert.deepEqual(c.calls.filter(call => call[0] === 'fillRect'), [['fillRect', 450, 0, 450, 500]]);
  const cloudy = fakeContext();
  drawBackdrop(cloudy, 'weather', facts({ lead: 0 }), 'front');
  assert.ok(!cloudy.calls.some(call => call[0] === 'fillRect'));
});

test('Rain Pavilion: above the stands a roof with the sky over it, its weather following the match; the floor below the court matches it', () => {
  // A canvas that notes the fill colour each rectangle was painted with.
  const recorder = () => {
    const calls = [];
    const state = { calls, stack: 0, globalAlpha: 1, fillStyle: '' };
    return new Proxy(state, {
      get(object, name) {
        if (name in object) return object[name];
        if (name === 'save') return () => { object.stack++; };
        if (name === 'restore') return () => { object.stack--; };
        if (name === 'createLinearGradient' || name === 'createRadialGradient') return () => ({ addColorStop() {} });
        return (...args) => { calls.push([name, ...args, object.fillStyle]); };
      },
      set(object, name, value) { object[name] = value; return true; }
    });
  };
  const upright = extra => facts({ area: { x0: 0, y0: -320, x1: 900, y1: 900 }, span: [0, 900], ...extra });
  const sunDisc = c => c.calls.some(([name, , , rx, ry]) => name === 'ellipse' && rx === 17 && ry === 17);
  const warmFloor = c => c.calls.some(([name, , y, , , fill]) => name === 'fillRect' && y === 497 && fill === '#ffebbc2b');
  const rainInSky = c => c.calls.some(([name, , y]) => name === 'moveTo' && y < -28);

  const sunny = recorder();
  drawBackdrop(sunny, 'weather', upright({ lead: 2 }), 'overlay');
  assert.ok(sunDisc(sunny), 'the sun is out for the side that leads');
  assert.ok(warmFloor(sunny), 'the floor below the court carries the sunlight on');
  assert.ok(!rainInSky(sunny));
  assert.equal(sunny.stack, 0);

  const wet = recorder();
  drawBackdrop(wet, 'weather', upright({ lead: -3 }), 'overlay');
  assert.ok(rainInSky(wet), 'it rains in the sky for the side behind');
  assert.ok(!sunDisc(wet) && !warmFloor(wet));

  // A phone on its side shows nothing above the stands: no sky is drawn there.
  const flat = recorder();
  drawBackdrop(flat, 'weather', facts({ area: { x0: 0, y0: 0, x1: 900, y1: 560 }, span: [0, 900], lead: 2 }), 'overlay');
  assert.ok(!sunDisc(flat));
});
