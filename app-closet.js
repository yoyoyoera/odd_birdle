// The player's rackets: which ones they own, which one they hold, and the coins to buy more (the shop, section 14 of the plan).
// The account's wallet on the server is the truth. This keeps a copy on the device so the screens work without waiting, and
// a guest (no account) has only the plain racket and no coins.
import { catalog, racketById, plainRacket, plainBackground, colourOf, hexColour } from './rackets.js';

export const closetKey = 'oddbirdle-closet';

// `demo` is for test builds only (feature `shopdemo`): the shop works on the device alone, with coins to spend and nothing sent.
export function createCloset(storage, { account, demo = false, onBackgroundChange, onClaimedChange } = {}) {
  let state;
  let signedIn = false;
  let backfill;
  const fresh = () => ({ owned: [plainRacket.id, plainBackground.id], equipped: plainRacket.id, background: plainBackground.id, coins: 0, colours: {}, claimedStages: [] });
  function sane(saved) {
    if (!saved || !Array.isArray(saved.owned) || !Number.isFinite(saved.coins)) return fresh();
    const owned = saved.owned.filter(id => racketById(id));
    if (!owned.includes(plainBackground.id)) owned.unshift(plainBackground.id);
    if (!owned.includes(plainRacket.id)) owned.unshift(plainRacket.id);
    // The colour picks live on the device only (they are not part of the wallet the server keeps).
    const colours = {};
    for (const [id, value] of Object.entries(saved.colours ?? {})) if (racketById(id)?.colours && hexColour.test(value)) colours[id] = value.toLowerCase();
    const wearing = (id, kind, plain) => (owned.includes(id) && racketById(id)?.kind === kind ? id : plain.id);
    return {
      owned, equipped: wearing(saved.equipped, 'racket', plainRacket), background: wearing(saved.background, 'background', plainBackground),
      coins: Math.max(0, saved.coins), colours,
      claimedStages: Array.isArray(saved.claimedStages) ? saved.claimedStages.filter(Number.isInteger) : []
    };
  }
  function load() {
    if (state) return state;
    try { state = sane(JSON.parse(storage?.getItem(closetKey) ?? 'null')); } catch { state = fresh(); }
    return state;
  }
  const save = () => { try { storage?.setItem(closetKey, JSON.stringify(state)); } catch { /* kept for this visit */ } };
  function update(next) {
    const previousBackground = load().background;
    const previousClaimed = String(load().claimedStages);
    state = next;
    save();
    if (state.background !== previousBackground) onBackgroundChange?.(state.background);
    if (String(state.claimedStages) !== previousClaimed) onClaimedChange?.();
  }
  const apply = wallet => update(sane({ ...wallet, colours: load().colours }));
  // (the demo flag is kept inside the saved copy so a restart does not hand out the coins twice)
  const reasons = { coins: 'coins', owned: 'owned', 'not-for-sale': 'unknown', 'not-on-shelf': 'shelf', 'login-required': 'login' };

  return {
    get owned() { return [...load().owned]; },
    get equipped() { return load().equipped; },
    get background() { return load().background; },
    get coins() { return load().coins; },
    // Stages whose first-clear coins the server has actually paid (clearing alone, as a guest or offline, does not count).
    get claimedStages() { return [...load().claimedStages]; },
    get signedIn() { return signedIn; },
    has: id => load().owned.includes(id),
    // The colour this skin is drawn in (undefined for a skin with only one colour).
    colour: id => colourOf(racketById(id), load().colours[id]),
    defaultColour: id => racketById(id)?.colours?.[0],
    setColour(id, value) {
      if (!racketById(id)?.colours || !hexColour.test(value)) return false;
      load().colours[id] = value.toLowerCase();
      save();
      return true;
    },
    // Takes the server's word for what this player has. A guest, or no answer at all, leaves the device's copy as it is
    // (a guest's copy is the empty one).
    async sync(profile) {
      // A test build: every skin is already owned, so each can be tried on.
      if (demo) { signedIn = true; load(); state.owned = catalog.map(item => item.id); state.coins = Math.max(state.coins, 600); save(); return true; }
      // Offline or no answer: keep what this device already has.
      if (!profile) return false;
      signedIn = Boolean(profile.account);
      if (!signedIn) { apply(fresh()); return false; }
      const wallet = await account.wallet();
      if (wallet?.ok) { apply(wallet); return true; }
      return false;
    },
    // A wallet the server just sent (after a purchase), taken as it is.
    accept(wallet) { if (signedIn && wallet?.ok) apply(wallet); },
    equip(id) {
      const kind = racketById(id)?.kind;
      if (!load().owned.includes(id) || !kind) return false;
      const slot = kind === 'background' ? 'background' : 'equipped';
      update({ ...state, [slot]: id });
      if (signedIn && !demo) account?.equip(id).then(answer => { if (answer?.ok) apply(answer); }, () => {});
      return true;
    },
    // One racket for coins: the server checks the shelf, the price and the coins and answers with the new wallet.
    async buy(id) {
      const racket = racketById(id);
      load();
      if (!racket || racket.price <= 0) return { ok: false, reason: 'unknown' };
      if (!signedIn) return { ok: false, reason: 'login' };
      if (state.owned.includes(id)) return { ok: false, reason: 'owned' };
      if (demo) {
        if (state.coins < racket.price) return { ok: false, reason: 'coins' };
        state.coins -= racket.price;
        state.owned.push(id);
        save();
        return { ok: true };
      }
      const answer = await account.buy(id);
      if (answer?.ok) { apply(answer); return { ok: true }; }
      if (answer?.reason === 'offline') return { ok: false, reason: 'offline' };
      return { ok: false, reason: reasons[answer?.reason] ?? 'failed' };
    },
    // Stages already cleared but never paid (cleared as a guest or offline): claimed now, one after another. Returns the coins
    // earned. The server pays each stage once, so asking again is harmless; it stops at the first request that fails.
    claimMissing(stages) {
      if (!signedIn || demo) return Promise.resolve(0);
      backfill ??= (async () => {
        let earned = 0;
        for (const stage of stages.filter(Number.isInteger)) {
          if (!signedIn) break;
          if (load().claimedStages.includes(stage)) continue;
          const answer = await account.claimStage(stage);
          if (!answer?.ok) break;
          apply(answer);
          earned += answer.earned ?? 0;
        }
        return earned;
      })().finally(() => { backfill = undefined; });
      return backfill;
    },
    // Coins for the first clear of a stage. Returns how many were earned (0 when it was claimed before or the player is a guest).
    async claimStage(stage) {
      if (!signedIn) return 0;
      const answer = await account.claimStage(stage);
      if (!answer?.ok) return 0;
      apply(answer);
      return answer.earned ?? 0;
    }
  };
}
