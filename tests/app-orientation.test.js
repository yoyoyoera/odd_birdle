import test from 'node:test';
import assert from 'node:assert/strict';
import { wantedLock, createOrientationKeeper } from '../app-orientation.js';

test('a match holds the way the device was held; menus are free', () => {
  assert.equal(wantedLock('solo', 'portrait-primary'), 'portrait-primary');
  assert.equal(wantedLock('online', 'landscape-secondary'), 'landscape-secondary');
  for (const mode of ['menu', 'stages', 'shop', 'account', 'app-cpu', 'multiplay', 'waiting', 'join']) assert.equal(wantedLock(mode, 'portrait-primary'), null, mode);
});

test('the keeper locks once at the start of a match and lets go when it is left', async () => {
  const calls = [];
  let type = 'portrait-primary';
  const plugin = {
    orientation: async () => ({ type }),
    lock: async ({ orientation }) => { calls.push('lock ' + orientation); },
    unlock: async () => { calls.push('unlock'); }
  };
  const keeper = createOrientationKeeper(plugin);
  await keeper.update('menu');
  await keeper.update('solo');
  type = 'landscape-primary';          // turned during the match: stays as it started
  await keeper.update('solo');
  await keeper.update('menu');
  await keeper.update('menu');
  await keeper.update('online');
  assert.deepEqual(calls, ['lock portrait-primary', 'unlock', 'lock landscape-primary']);
});

test('without the plugin (a browser) nothing happens and nothing throws', async () => {
  const keeper = createOrientationKeeper(undefined);
  await keeper.update('solo');
  assert.equal(keeper.held, null);
  const broken = createOrientationKeeper({ orientation: async () => { throw new Error('no'); }, lock() {}, unlock() {} });
  await broken.update('solo');
  assert.equal(broken.held, null);
});

test('two players on one phone always play on its side', async () => {
  assert.equal(wantedLock('solo', 'portrait-primary', { sideways: true }), 'landscape');
  assert.equal(wantedLock('solo', 'landscape-secondary', { sideways: true }), 'landscape-secondary');
  assert.equal(wantedLock('menu', 'portrait-primary', { sideways: true }), null);
  const calls = [];
  const keeper = createOrientationKeeper({
    orientation: async () => ({ type: 'portrait-primary' }),
    lock: async ({ orientation }) => { calls.push('lock ' + orientation); },
    unlock: async () => { calls.push('unlock'); }
  });
  await keeper.update('solo', { sideways: true });
  await keeper.update('menu');
  assert.deepEqual(calls, ['lock landscape', 'unlock']);
});

test('a screen whose shape disagrees with the reported orientation is not locked (iPhone Duo opened up)', async () => {
  // Its wide inner screen reports 'portrait': no lock, so the game keeps the whole screen.
  assert.equal(wantedLock('solo', 'portrait-primary', { wide: true }), null);
  assert.equal(wantedLock('solo', 'portrait-primary', { wide: true, sideways: true }), null);
  assert.equal(wantedLock('solo', 'landscape-primary', { wide: false }), null);
  // Shape and orientation agree (every other phone): as before.
  assert.equal(wantedLock('solo', 'portrait-primary', { wide: false }), 'portrait-primary');
  assert.equal(wantedLock('solo', 'landscape-secondary', { wide: true }), 'landscape-secondary');
  assert.equal(wantedLock('solo', 'portrait-primary', { wide: false, sideways: true }), 'landscape');
  const calls = [];
  const plugin = {
    orientation: async () => ({ type: 'portrait-primary' }),
    lock: async ({ orientation }) => { calls.push('lock ' + orientation); },
    unlock: async () => { calls.push('unlock'); }
  };
  const opened = createOrientationKeeper(plugin, () => true);
  await opened.update('solo');
  await opened.update('menu');
  const closed = createOrientationKeeper(plugin, () => false);
  await closed.update('solo');
  assert.deepEqual(calls, ['lock portrait-primary']);
});
