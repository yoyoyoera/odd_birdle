import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { createTestDb } from '../app-server/test-db.js';
import { createHandler } from '../app-server/src/index.js';
import { coinPacks, retryConsumes, consumeRetryMs } from '../app-server/src/iap.js';
import { clean, deleteUser, guestKeepMs } from '../app-server/src/users.js';
import { grant } from '../app-server/src/wallet.js';
import { appAccountToken } from '../app-server/src/apple-store.js';
import { sha256Hex } from '../app-server/src/util.js';
import { makeChain } from './helpers/apple-chain.js';

const origin = 'https://app.oddbirdle';
const pack = 'oddbirdle_coins_400';

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const serviceAccount = JSON.stringify({ client_email: 'bot@example.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) });

async function setup({ play } = {}) {
  const db = createTestDb();
  const chain = makeChain();
  const calls = [];
  const fetcher = async (url, init = {}) => {
    calls.push({ url: String(url), method: init.method ?? 'GET' });
    if (String(url).includes('oauth2.googleapis.com')) return Response.json({ access_token: 'tok', expires_in: 3600 });
    return play ? play(String(url), init) : Response.json({}, { status: 404 });
  };
  const handle = createHandler({ now: () => Date.now(), fetcher, appleRoot: chain.root });
  const env = { DB: db, DELETE_CODE_KEY: 'k', TOKEN_KEY: 't', APPLE_BUNDLE_ID: 'com.yoyoyo.oddbirdle', GOOGLE_PLAY_SERVICE_ACCOUNT: serviceAccount };
  let ip = 0;
  const call = async (method, path, { auth, body } = {}) => {
    const response = await handle(new Request('https://oddbirdle.pages.dev/api/app/v1' + path, {
      method, headers: { origin, 'cf-connecting-ip': `10.2.0.${++ip % 250}`, ...(auth ? { authorization: `Bearer ${auth.userId}.${auth.secret}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body)
    }), env);
    return { status: response.status, body: await response.json().catch(() => undefined) };
  };
  const player = async ({ account = true } = {}) => {
    const g = (await call('POST', '/guest')).body;
    if (account) db.raw.prepare('UPDATE users SET is_account = 1 WHERE id = ?').run(g.userId);
    return g;
  };
  const coins = async who => (await call('GET', '/wallet', { auth: who })).body.coins;
  return { db, env, fetcher, chain, call, player, calls, coins };
}

const transaction = async (who, extra = {}) => ({
  bundleId: 'com.yoyoyo.oddbirdle', productId: pack, transactionId: '2000000123', type: 'Consumable', environment: 'Sandbox',
  appAccountToken: await appAccountToken(who.userId), ...extra
});

test('an Apple purchase signed for this account pays its coins, and only once', async () => {
  const ctx = await setup();
  const me = await ctx.player();
  const signed = ctx.chain.jws(await transaction(me));
  const first = await ctx.call('POST', '/shop/iap', { auth: me, body: { platform: 'ios', signedTransaction: signed } });
  assert.equal(first.status, 200);
  assert.equal(first.body.earned, coinPacks[pack]);
  assert.equal(first.body.coins, coinPacks[pack]);
  const again = await ctx.call('POST', '/shop/iap', { auth: me, body: { platform: 'ios', signedTransaction: signed } });
  assert.equal(again.body.earned, 0, 'the same transaction pays nothing the second time');
  assert.equal(await ctx.coins(me), coinPacks[pack]);
  // A new transaction of the same pack pays again.
  const next = ctx.chain.jws(await transaction(me, { transactionId: '2000000124' }));
  assert.equal((await ctx.call('POST', '/shop/iap', { auth: me, body: { platform: 'ios', signedTransaction: next } })).body.coins, coinPacks[pack] * 2);
});

test('an Apple purchase is refused when it is forged, for another app, another account, refunded or not ours to sell', async () => {
  const ctx = await setup();
  const me = await ctx.player();
  const other = await ctx.player();
  const send = async (payload, options) => ctx.call('POST', '/shop/iap', { auth: me, body: { platform: 'ios', signedTransaction: ctx.chain.jws(payload, options) } });
  assert.equal((await send(await transaction(me), { tamper: true })).body.reason, 'not-verified');
  assert.equal((await send(await transaction(me, { bundleId: 'com.other.app' }))).body.reason, 'other-app');
  assert.equal((await send(await transaction(other))).body.reason, 'other-account', 'a receipt from another account');
  assert.equal((await send(await transaction(me, { productId: 'free_coins' }))).body.reason, 'unknown-product');
  assert.equal((await send(await transaction(me, { revocationDate: 1 }))).body.reason, 'refunded');
  const foreign = makeChain();
  const forged = await ctx.call('POST', '/shop/iap', { auth: me, body: { platform: 'ios', signedTransaction: foreign.jws(await transaction(me)) } });
  assert.equal(forged.body.reason, 'not-verified', 'signed by a chain that is not Apple\'s');
  assert.equal((await ctx.call('POST', '/shop/iap', { auth: me, body: { platform: 'ios', signedTransaction: 5 } })).status, 400);
  assert.equal(await ctx.coins(me), 0);
});

test('a guest cannot buy coins and an unknown platform is refused', async () => {
  const ctx = await setup();
  const guest = await ctx.player({ account: false });
  assert.equal((await ctx.call('POST', '/shop/iap', { auth: guest, body: { platform: 'ios', signedTransaction: 'x' } })).status, 403);
  const me = await ctx.player();
  assert.equal((await ctx.call('POST', '/shop/iap', { auth: me, body: { platform: 'web' } })).status, 400);
});

const googleAnswer = async (who, extra = {}) => ({
  purchaseState: 0, consumptionState: 0, orderId: 'GPA.1234-5678', obfuscatedExternalAccountId: await sha256Hex(who.userId), ...extra
});

test('a Google Play purchase for this account pays once and is then consumed', async () => {
  let me;
  let consumed = 0;
  const ctx = await setup({
    play: async (url, init) => {
      if (url.endsWith(':consume')) { consumed++; return Response.json({}); }
      return Response.json(await googleAnswer(me));
    }
  });
  me = await ctx.player();
  const token = 'a'.repeat(40);
  const first = await ctx.call('POST', '/shop/iap', { auth: me, body: { platform: 'android', productId: pack, purchaseToken: token } });
  assert.equal(first.body.earned, coinPacks[pack]);
  assert.equal(consumed, 1);
  const again = await ctx.call('POST', '/shop/iap', { auth: me, body: { platform: 'android', productId: pack, purchaseToken: token } });
  assert.equal(again.body.earned, 0);
  assert.equal(await ctx.coins(me), coinPacks[pack]);
  assert.ok(ctx.calls.some(call => call.url.includes('/purchases/products/' + pack + '/tokens/')), 'Play was asked');
});

test('a Google Play purchase is refused when it is pending, unpaid, someone else\'s or unknown to Play', async () => {
  let me, other, answer;
  const ctx = await setup({ play: async url => url.endsWith(':consume') ? Response.json({}) : answer === 'missing' ? Response.json({}, { status: 404 }) : answer === 'down' ? new Response('', { status: 500 }) : Response.json(await answer()) });
  me = await ctx.player();
  other = await ctx.player();
  const ask = () => ctx.call('POST', '/shop/iap', { auth: me, body: { platform: 'android', productId: pack, purchaseToken: 'b'.repeat(40) } });
  answer = () => googleAnswer(me, { purchaseState: 2 });
  assert.equal((await ask()).body.reason, 'pending');
  answer = () => googleAnswer(me, { purchaseState: 1 });
  assert.equal((await ask()).body.reason, 'not-paid');
  answer = () => googleAnswer(other);
  assert.equal((await ask()).body.reason, 'other-account');
  answer = 'missing';
  assert.equal((await ask()).body.reason, 'not-verified');
  answer = 'down';
  assert.equal((await ask()).status, 503);
  assert.equal((await ctx.call('POST', '/shop/iap', { auth: me, body: { platform: 'android', productId: 'nope', purchaseToken: 'c'.repeat(40) } })).body.reason, 'unknown-product');
  assert.equal((await ctx.call('POST', '/shop/iap', { auth: me, body: { platform: 'android', productId: pack, purchaseToken: 'short' } })).status, 400);
  assert.equal(await ctx.coins(me), 0);
});

const rows = (ctx, table) => ctx.db.raw.prepare(`SELECT * FROM ${table}`).all();

test('deleting an account keeps its purchases without its id, and they never pay again', async () => {
  const ctx = await setup();
  const me = await ctx.player();
  const signed = ctx.chain.jws(await transaction(me));
  await ctx.call('POST', '/shop/iap', { auth: me, body: { platform: 'ios', signedTransaction: signed } });
  await ctx.call('POST', '/rewards/stage', { auth: me, body: { stage: 3 } });
  assert.equal((await ctx.call('DELETE', '/me', { auth: me })).status, 200);
  const [row, ...rest] = rows(ctx, 'purchase_archive');
  assert.equal(rest.length, 0, 'only purchases are kept');
  assert.deepEqual([row.store, row.transaction_id, row.product, row.coins], ['ios', '2000000123', pack, coinPacks[pack]]);
  assert.ok(row.purchased_at > 0);
  assert.match(row.pseudonym, /^[0-9a-f]{32}$/);
  assert.ok(!JSON.stringify(row).includes(me.userId));
  assert.equal(rows(ctx, 'ledger').length, 0);
  assert.equal(rows(ctx, 'iap_receipts').length, 0);
  const other = await ctx.player();
  const reused = await ctx.call('POST', '/shop/iap', { auth: other, body: { platform: 'ios', signedTransaction: signed } });
  assert.equal(reused.body.reason, 'other-account');
  assert.equal(await grant(ctx.db, other.userId, row.key, row.coins, 'iap'), false);
  assert.equal(await ctx.coins(other), 0);
});

test('unused-guest cleanup archives purchase rows too, and the archive is purged after 5 years', async () => {
  const ctx = await setup();
  const guest = await ctx.player({ account: false });
  const bought = Date.now();
  // A row from before `iap_receipts`: the product is told by the coins.
  ctx.db.raw.prepare("INSERT INTO ledger VALUES(?, 'iap:android:GPA.9', ?, 'iap', ?)").run(guest.userId, coinPacks[pack], bought);
  await clean(ctx.db, bought + guestKeepMs + 60_000);
  const [row] = rows(ctx, 'purchase_archive');
  assert.deepEqual([row.store, row.transaction_id, row.product], ['android', 'GPA.9', pack]);
  const year = 365 * 24 * 3600 * 1000;
  await clean(ctx.db, bought + 5 * year);
  assert.equal(rows(ctx, 'purchase_archive').length, 1);
  await clean(ctx.db, bought + 5 * year + 3 * 24 * 3600 * 1000);
  assert.equal(rows(ctx, 'purchase_archive').length, 0);
});

test('a failed consume is retried by the daily job, even after the account is deleted, and given up after a week', async () => {
  let me, down = true, consumed = 0;
  const ctx = await setup({
    play: async url => {
      if (!url.endsWith(':consume')) return Response.json(await googleAnswer(me));
      if (down) return Response.json({}, { status: 500 });
      consumed++;
      return Response.json({});
    }
  });
  me = await ctx.player();
  const buy = () => ctx.call('POST', '/shop/iap', { auth: me, body: { platform: 'android', productId: pack, purchaseToken: 'd'.repeat(40) } });
  assert.equal((await buy()).body.earned, coinPacks[pack]);
  const retry = (at = Date.now()) => retryConsumes(ctx.db, ctx.env, at, ctx.fetcher);
  assert.equal(await retry(), 0);
  await deleteUser(ctx.db, me.userId);
  assert.equal(rows(ctx, 'iap_receipts')[0].consume_token, 'd'.repeat(40));
  down = false;
  assert.equal(await retry(), 1);
  assert.equal(await retry(), 0);
  assert.equal(consumed, 1);
  assert.equal(rows(ctx, 'iap_receipts')[0].consume_token, null);

  down = true;
  ctx.db.raw.prepare("UPDATE iap_receipts SET consume_token = 'old-token-value'").run();
  assert.equal(await retry(Date.now() + consumeRetryMs + 1000), 0);
  assert.equal(rows(ctx, 'iap_receipts')[0].consume_token, null);
});
