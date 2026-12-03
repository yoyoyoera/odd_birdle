// Coin packs bought in the store. The server never takes the app's word for a purchase: it asks the store (Apple's signature
// on the transaction, Google Play's own record of the token), checks that the purchase belongs to this account, and only then
// adds the coins. The ledger key is the store's own transaction id, so the same purchase can never pay twice.
import { verifyAppleJws, appAccountToken } from './apple-store.js';
import { consumePurchase, getPurchase, playConfigured } from './google-play.js';
import { grant, walletOf } from './wallet.js';
import { sha256Hex } from './util.js';
import { coinPackList } from '../../coin-packs.js';

// Product ids are the same in both stores. The prices live in the stores; only the coins are decided here.
export const coinPacks = Object.fromEntries(coinPackList.map(pack => [pack.id, pack.coins]));

const refuse = (reason, status) => ({ ok: false, reason, status });

// Google refunds a purchase that is not consumed (or acknowledged) within 3 days; after a week there is nothing to retry.
export const consumeRetryMs = 7 * 24 * 60 * 60 * 1000;

async function paid(db, user, key, product, coins, now, consumeToken = null) {
  const fresh = await grant(db, user.id, key, coins, 'iap', now);
  // Written after the coins are in, so the daily job never consumes a purchase that was not credited.
  await db.prepare('INSERT OR IGNORE INTO iap_receipts(key, product, consume_token, created_at) VALUES(?1, ?2, ?3, ?4)').bind(key, product, consumeToken, now).run();
  return { ok: true, earned: fresh ? coins : 0, ...await walletOf(db, user, now) };
}

export async function redeemApple(db, env, user, signedTransaction, now = Date.now(), { root } = {}) {
  if (typeof signedTransaction !== 'string' || signedTransaction.length > 20000) return refuse('bad-request', 400);
  let transaction;
  try { transaction = await verifyAppleJws(signedTransaction, { now, ...(root ? { root } : {}) }); } catch { return refuse('not-verified', 403); }
  if (transaction.bundleId !== (env.APPLE_BUNDLE_ID ?? 'com.yoyoyo.oddbirdle')) return refuse('other-app', 403);
  const coins = coinPacks[transaction.productId];
  if (!coins) return refuse('unknown-product', 404);
  if (transaction.revocationDate) return refuse('refunded', 409);
  // The app puts this account's token on the purchase; a receipt from another account does not match.
  if (String(transaction.appAccountToken ?? '').toLowerCase() !== await appAccountToken(user.id)) return refuse('other-account', 403);
  if (!transaction.transactionId) return refuse('bad-request', 400);
  return paid(db, user, 'iap:ios:' + transaction.transactionId, transaction.productId, coins, now);
}

export async function redeemGoogle(db, env, user, { productId, purchaseToken } = {}, now = Date.now(), fetcher = fetch) {
  if (typeof productId !== 'string' || typeof purchaseToken !== 'string' || purchaseToken.length < 10 || purchaseToken.length > 2000) return refuse('bad-request', 400);
  const coins = coinPacks[productId];
  if (!coins) return refuse('unknown-product', 404);
  if (!playConfigured(env)) return refuse('unavailable', 503);
  let found;
  try { found = await getPurchase(env, fetcher, now, productId, purchaseToken); } catch { return refuse('unavailable', 503); }
  if (found.status === 400 || found.status === 404) return refuse('not-verified', 403);
  if (!found.ok) return refuse('unavailable', 503);
  const purchase = found.body;
  if (purchase.purchaseState === 2) return refuse('pending', 409);
  if (purchase.purchaseState !== 0) return refuse('not-paid', 409);
  // The app puts a hash of this account's id on the purchase; another account's purchase does not match.
  if (purchase.obfuscatedExternalAccountId !== await sha256Hex(user.id)) return refuse('other-account', 403);
  const key = 'iap:android:' + (purchase.orderId || await sha256Hex(purchaseToken));
  const unconsumed = purchase.consumptionState !== 1;
  const result = await paid(db, user, key, productId, coins, now, unconsumed ? purchaseToken : null);
  // Coins are in: tell Play so the same item can be bought again. If this fails, the app's next try or the daily job
  // finishes it (no double pay).
  if (unconsumed) await finishConsume(db, env, fetcher, now, key, productId, purchaseToken);
  return result;
}

async function finishConsume(db, env, fetcher, now, key, productId, token) {
  try {
    if (!(await consumePurchase(env, fetcher, now, productId, token)).ok) return false;
    await db.prepare('UPDATE iap_receipts SET consume_token = NULL WHERE key = ?1').bind(key).run();
    return true;
  } catch {
    return false;
  }
}

// The daily job: consume calls that failed.
export async function retryConsumes(db, env, now = Date.now(), fetcher = fetch) {
  await db.prepare('UPDATE iap_receipts SET consume_token = NULL WHERE consume_token IS NOT NULL AND created_at < ?1').bind(now - consumeRetryMs).run();
  if (!playConfigured(env)) return 0;
  const { results } = await db.prepare('SELECT key, product, consume_token FROM iap_receipts WHERE consume_token IS NOT NULL ORDER BY created_at LIMIT 20').all();
  let done = 0;
  for (const row of results) if (await finishConsume(db, env, fetcher, now, row.key, row.product, row.consume_token)) done++;
  return done;
}
