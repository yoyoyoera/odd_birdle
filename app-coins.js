// Buying coin packs in the app. The phone's store (StoreKit on iPhone, Play Billing on Android, through our CoinStore plugin)
// takes the payment and hands over a proof; the server checks the proof with the store and adds the coins. A purchase is
// finished with the store only after the server has paid, so one that was cut off is picked up again at the next start.
import { coinPackList } from './coin-packs.js';

const encoder = new TextEncoder();
const hex = bytes => [...new Uint8Array(bytes)].map(byte => byte.toString(16).padStart(2, '0')).join('');
export const sha256Hex = async text => hex(await crypto.subtle.digest('SHA-256', encoder.encode(text)));

// The UUID the server expects on an Apple purchase for this player (the same work as app-server/src/apple-store.js).
export async function appAccountToken(userId) {
  const bytes = Uint8Array.from((await sha256Hex(userId)).slice(0, 32).match(/../g), pair => parseInt(pair, 16));
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const text = hex(bytes);
  return `${text.slice(0, 8)}-${text.slice(8, 12)}-${text.slice(12, 16)}-${text.slice(16, 20)}-${text.slice(20)}`;
}

const failures = {
  'login-required': 'login', offline: 'offline', 'not-verified': 'failed', 'other-account': 'failed', refunded: 'failed',
  pending: 'pending', unavailable: 'offline'
};

export function createCoinStore({ plugin, platform, account, closet, onPaid = () => {} }) {
  const store = platform === 'ios' || platform === 'android' ? plugin : undefined;
  const available = Boolean(store);

  async function userId() {
    return (await account.me())?.userId ?? account.profile?.userId;
  }

  // The proof for one purchase, as the server wants it.
  const proofOf = purchase => platform === 'ios'
    ? { platform, signedTransaction: purchase.signedTransaction }
    : { platform, productId: purchase.productId, purchaseToken: purchase.purchaseToken };

  // Sends the proof; when the server has paid (or already had), the store is told it is handled.
  async function redeem(purchase) {
    const answer = await account.redeem(proofOf(purchase));
    if (answer?.ok) {
      closet.accept(answer);
      await store.finish({ transactionId: purchase.transactionId, purchaseToken: purchase.purchaseToken }).catch(() => {});
      if (answer.earned > 0) onPaid(answer.earned);
      return { ok: true, earned: answer.earned ?? 0 };
    }
    // The money is already taken: unless the proof itself was refused, say the coins are still to come.
    return { ok: false, reason: failures[answer?.reason] ?? 'paid' };
  }

  return {
    available,
    packs: coinPackList,
    // The store's own price text for each pack ('$0.99'), where the store knows it.
    async prices() {
      if (!available) return {};
      try {
        const found = await store.products({ ids: coinPackList.map(pack => pack.id) });
        return Object.fromEntries((found.products ?? []).map(item => [item.id, item.price]));
      } catch { return {}; }
    },
    async buy(id) {
      if (!available || !coinPackList.some(pack => pack.id === id)) return { ok: false, reason: 'unavailable' };
      if (!closet.signedIn) return { ok: false, reason: 'login' };
      const me = await account.me();
      // A guest (also one made anew after the account was deleted elsewhere) must not be charged.
      if (me?.account === false) return { ok: false, reason: 'login' };
      const user = me?.userId ?? account.profile?.userId;
      if (!user) return { ok: false, reason: 'offline' };
      let purchase;
      try {
        purchase = await store.purchase(platform === 'ios'
          ? { id, accountToken: await appAccountToken(user) }
          : { id, accountId: await sha256Hex(user) });
      } catch { return { ok: false, reason: 'failed' }; }
      if (purchase.status === 'cancelled') return { ok: false, reason: 'cancelled' };
      if (purchase.status === 'pending') return { ok: false, reason: 'pending' };
      if (purchase.status !== 'success') return { ok: false, reason: 'failed' };
      return redeem(purchase);
    },
    // Purchases the store still holds as not handled (paid, but the server was not told or did not answer): the same
    // proof is sent again, which cannot pay twice. Call it after signing in and at every start.
    async recover() {
      if (!available || !closet.signedIn) return 0;
      let earned = 0;
      try {
        const left = await store.unfinished();
        for (const purchase of left.transactions ?? []) {
          const result = await redeem(purchase);
          if (result.ok) earned += result.earned;
        }
      } catch { /* tried again at the next start */ }
      return earned;
    },
    // A purchase that finishes later, outside buy() (an Ask to Buy that a parent approved).
    listen() {
      if (!available) return;
      store.addListener?.('transaction', purchase => { if (closet.signedIn) redeem(purchase); });
    }
  };
}
