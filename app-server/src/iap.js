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

async function paid(db, user, key, coins, now) {
  const fresh = await grant(db, user.id, key, coins, 'iap', now);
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
  return paid(db, user, 'iap:ios:' + transaction.transactionId, coins, now);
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
  const result = await paid(db, user, key, coins, now);
  // Coins are in: tell Play so the same item can be bought again. If this fails, the next try finishes it (no double pay).
  if (purchase.consumptionState !== 1) {
    try { await consumePurchase(env, fetcher, now, productId, purchaseToken); } catch { /* retried by the app */ }
  }
  return result;
}
