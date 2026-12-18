import test from 'node:test';
import assert from 'node:assert/strict';
import { landscapeOnly, touchLayout, touchTune } from '../touch-layout.js';

const phone = (width, height, mode, more = {}) => touchLayout({ coarse: true, width, height, mode, ...more });

test('website and portals: an upright phone gets the thumb pad and stacked menu, on its side the whole-screen pad', () => {
  assert.deepEqual(phone(390, 844, 'menu'), { upright: true, landscape: false, view: 'menu', sideGuide: false });
  assert.deepEqual(phone(390, 844, 'solo'), { upright: true, landscape: false, view: 'play', sideGuide: false });
  assert.deepEqual(phone(390, 844, 'online'), { upright: true, landscape: false, view: 'play', sideGuide: false });
  assert.equal(phone(390, 844, 'waiting').view, '');
  assert.deepEqual(phone(844, 390, 'solo'), { upright: false, landscape: true, view: '', sideGuide: true });
  // Nearly square: not upright, not wide either (as before).
  assert.deepEqual(phone(500, 510, 'solo'), { upright: false, landscape: false, view: '', sideGuide: true });
  // A mouse: none of it.
  assert.deepEqual(touchLayout({ coarse: false, width: 390, height: 844, mode: 'solo' }),
    { upright: false, landscape: false, view: '', sideGuide: false });
});

test('the app is landscape only: sideways layout and guide even in a window taller than wide', () => {
  for (const [width, height] of [[844, 390], [600, 900], [390, 844]]) {
    for (const mode of ['menu', 'solo', 'online']) {
      assert.deepEqual(phone(width, height, mode, { landscapeOnly: true }),
        { upright: false, landscape: true, view: '', sideGuide: true }, `${width}x${height} ${mode}`);
    }
  }
});

test('only <html data-orientation="landscape"> locks it', () => {
  assert.equal(landscapeOnly({ orientation: 'landscape', portal: 'app' }), true);
  assert.equal(landscapeOnly({ portal: 'app' }), false);
  assert.equal(landscapeOnly({ portal: 'itch' }), false);
  assert.equal(landscapeOnly({}), false);
  assert.equal(landscapeOnly(undefined), false);
});

test('TOUCH SPEED: a button on its side and on the app\'s upright menu, the bar itself under an upright court', () => {
  // On its side (any portal): the button opens the bar.
  assert.deepEqual(touchTune({ landscape: true, view: '', open: false }), { button: true, open: false, bar: false });
  assert.deepEqual(touchTune({ landscape: true, view: '', open: true }), { button: true, open: true, bar: true });
  // Website and Reddit upright: always the bar, no button, nothing to open.
  for (const view of ['menu', 'play']) {
    assert.deepEqual(touchTune({ landscape: false, view, open: true }), { button: false, open: false, bar: true });
  }
  // The app upright: the menu has the button and shows the bar only while it is open; a match always shows the bar.
  assert.deepEqual(touchTune({ landscape: false, view: 'menu', app: true }), { button: true, open: false, bar: false });
  assert.deepEqual(touchTune({ landscape: false, view: 'menu', app: true, open: true }), { button: true, open: true, bar: true });
  assert.deepEqual(touchTune({ landscape: false, view: 'play', app: true, open: true }), { button: false, open: false, bar: true });
});
