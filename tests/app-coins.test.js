import test from 'node:test';
import assert from 'node:assert/strict';
import { createCoinStore, appAccountToken, sha256Hex } from '../app-coins.js';
import { appAccountToken as serverToken } from '../app-server/src/apple-store.js';
import { sha256Hex as serverHash } from '../app-server/src/util.js';

const closet = (signedIn = true) => { const seen = []; return { signedIn, seen, accept: wallet => seen.push(wallet) }; };
const account = (overrides = {}) => ({ me: async () => ({ userId: 'u'.repeat(32) }), profile: {}, redeem: async () => ({ ok: true, earned: 400, coins: 400 }), ...overrides });

test('the app works out the same account token and hash as the server', async () => {
  const id = '0123456789abcdef0123456789abcdef';
  assert.equal(await appAccountToken(id), await serverToken(id));
  assert.equal(await sha256Hex(id), await serverHash(id));
});

test('a purchase on iPhone carries the account token, goes to the server, and is finished only after it paid', async () => {
  const calls = [];
  const plugin = {
    purchase: async options => { calls.push(['purchase', options]); return { status: 'success', transactionId: '77', signedTransaction: 'JWS' }; },
    finish: async options => { calls.push(['finish', options]); }
  };
  const proofs = [];
  const gone = closet();
  const paid = [];
  const store = createCoinStore({ plugin, platform: 'ios', closet: gone, onPaid: n => paid.push(n), account: account({ redeem: async proof => { proofs.push(proof); return { ok: true, earned: 400, coins: 400 }; } }) });
  const result = await store.buy('oddbirdle_coins_400');
  assert.deepEqual(result, { ok: true, earned: 400 });
  assert.equal(calls[0][1].accountToken, await appAccountToken('u'.repeat(32)));
  assert.deepEqual(proofs, [{ platform: 'ios', signedTransaction: 'JWS' }]);
  assert.deepEqual(calls[1], ['finish', { transactionId: '77', purchaseToken: undefined }]);
  assert.equal(gone.seen.length, 1);
  assert.deepEqual(paid, [400]);
});

test('if the server does not pay, the purchase is not finished, so it comes back at the next start', async () => {
  let finished = 0;
  const plugin = {
    purchase: async () => ({ status: 'success', transactionId: '5', signedTransaction: 'JWS' }),
    finish: async () => { finished++; },
    unfinished: async () => ({ transactions: [{ transactionId: '5', signedTransaction: 'JWS' }] })
  };
  let answer = { ok: false, reason: 'unavailable' };
  const store = createCoinStore({ plugin, platform: 'ios', closet: closet(), account: account({ redeem: async () => answer }) });
  assert.deepEqual(await store.buy('oddbirdle_coins_120'), { ok: false, reason: 'offline' });
  assert.equal(finished, 0);
  answer = { ok: true, earned: 150, coins: 150 };
  assert.equal(await store.recover(), 150);
  assert.equal(finished, 1);
});

test('Android sends the product and token, with an account id that is a hash', async () => {
  const seen = [];
  const plugin = { purchase: async options => { seen.push(options); return { status: 'success', productId: 'oddbirdle_coins_120', purchaseToken: 'T'.repeat(30) }; }, finish: async () => {} };
  const proofs = [];
  const store = createCoinStore({ plugin, platform: 'android', closet: closet(), account: account({ redeem: async proof => { proofs.push(proof); return { ok: true, earned: 150 }; } }) });
  await store.buy('oddbirdle_coins_120');
  assert.equal(seen[0].accountId, await sha256Hex('u'.repeat(32)));
  assert.deepEqual(proofs, [{ platform: 'android', productId: 'oddbirdle_coins_120', purchaseToken: 'T'.repeat(30) }]);
});

test('cancelled, pending, guest, unknown pack and no store all end without coins', async () => {
  const make = (status, signedIn = true, platform = 'ios') => createCoinStore({ plugin: { purchase: async () => ({ status }) }, platform, closet: closet(signedIn), account: account() });
  assert.deepEqual(await make('cancelled').buy('oddbirdle_coins_120'), { ok: false, reason: 'cancelled' });
  assert.deepEqual(await make('pending').buy('oddbirdle_coins_120'), { ok: false, reason: 'pending' });
  assert.deepEqual(await make('success', false).buy('oddbirdle_coins_120'), { ok: false, reason: 'login' });
  assert.deepEqual(await make('success').buy('free'), { ok: false, reason: 'unavailable' });
  const web = make('success', true, 'web');
  assert.equal(web.available, false);
  assert.deepEqual(await web.buy('oddbirdle_coins_120'), { ok: false, reason: 'unavailable' });
  assert.equal(await web.recover(), 0);
});

test('prices come from the store, and a store that fails leaves none', async () => {
  const good = createCoinStore({ plugin: { products: async () => ({ products: [{ id: 'oddbirdle_coins_120', price: '₩1,500' }] }) }, platform: 'ios', closet: closet(), account: account() });
  assert.deepEqual(await good.prices(), { oddbirdle_coins_120: '₩1,500' });
  const bad = createCoinStore({ plugin: { products: async () => { throw new Error('x'); } }, platform: 'ios', closet: closet(), account: account() });
  assert.deepEqual(await bad.prices(), {});
});

test('a guest is never charged', async () => {
  let bought = 0;
  const store = createCoinStore({ plugin: { purchase: async () => { bought++; return { status: 'success' }; } }, platform: 'ios', closet: closet(), account: account({ me: async () => ({ userId: 'g'.repeat(32), account: false }) }) });
  assert.deepEqual(await store.buy('oddbirdle_coins_400'), { ok: false, reason: 'login' });
  assert.equal(bought, 0);
});
