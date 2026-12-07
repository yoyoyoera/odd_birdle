import test from 'node:test';
import assert from 'node:assert/strict';
import { hexToHsl, hslToHex, hexColour, tint, tone } from '../rackets.js';

// Every colour the colour window can make: hue in steps, saturation and lightness across their whole range.
function* pickable() {
  for (let h = 0; h < 360; h += 15) for (let s = 0; s <= 100; s += 10) for (let l = 0; l <= 100; l += 2) {
    yield hslToHex({ h, s: s / 100, l: l / 100 });
  }
}

test('a derived colour is always a valid colour', () => {
  for (const hex of pickable()) {
    for (const amount of [0.2, 0.3, 0.38, 0.5]) assert.match(tone(hex, amount), hexColour, `${hex} tone ${amount}`);
    assert.match(tint(hex, 0.88, 0.7), hexColour, hex);
  }
});

test('a detail drawn in a derived colour never matches the racket colour it sits on', () => {
  for (const hex of pickable()) {
    const own = hexToHsl(hex).l;
    for (const amount of [0.2, 0.3, 0.38, 0.5]) {
      const gap = Math.abs(hexToHsl(tone(hex, amount)).l - own);
      assert.ok(gap >= Math.min(amount, 0.45) - 0.06, `${hex}: tone ${amount} is only ${gap.toFixed(2)} away`);
    }
    const gap = Math.abs(hexToHsl(tint(hex, 0.88, 0.7)).l - own);
    assert.ok(gap >= 0.17, `${hex}: the mini court's inner colour is only ${gap.toFixed(2)} away`);
  }
});
