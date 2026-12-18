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
