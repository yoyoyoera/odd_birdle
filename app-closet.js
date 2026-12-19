// The player's rackets: which ones they own, which one they hold, and the coins to buy more (the shop, section 14 of the plan).
// The account's wallet on the server is the truth. This keeps a copy on the device so the screens work without waiting, and
// a guest (no account) has only the plain racket and no coins.
import { catalog, racketById, plainRacket, plainBackground, plainSound, colourOf, hexColour } from './rackets.js';

export const closetKey = 'oddbirdle-closet';

// `demo` is for test builds only (feature `shopdemo`): the shop works on the device alone, with coins to spend and nothing sent.
const slots = { racket: 'equipped', background: 'background', sound: 'sound' };

export function createCloset(storage, { account, demo = false, onMedals, onBackgroundChange, onClaimedChange, onSoundChange, onGift, onUnseenChange } = {}) {
  let state;
  let signedIn = demo;
  let backfill;
  const defaults = [plainRacket.id, plainBackground.id, plainSound.id];
  const fresh = () => ({ owned: [...defaults], equipped: plainRacket.id, background: plainBackground.id, sound: plainSound.id, coins: 0, colours: {}, claimedStages: [], had: [] });
  function sane(saved) {
    if (!saved || !Array.isArray(saved.owned) || !Number.isFinite(saved.coins)) saved = fresh();
    const owned = demo ? catalog.map(item => item.id) : [...new Set([...defaults, ...saved.owned.filter(id => racketById(id))])];
    // The colour picks live on the device only (they are not part of the wallet the server keeps).
    const colours = {};
    for (const [id, value] of Object.entries(saved.colours ?? {})) if (racketById(id)?.colours && hexColour.test(value)) colours[id] = value.toLowerCase();
    const wearing = (id, kind, plain) => (owned.includes(id) && racketById(id)?.kind === kind ? id : plain.id);
    // What the player has already looked at in CUSTOMIZE (device only). Missing until the first wallet of a signed-in player
    // arrives: what they own then counts as seen, so an update or a new phone does not mark everything as new.
    const seen = Array.isArray(saved.seen) ? saved.seen.filter(id => racketById(id)) : undefined;
    return {
      ...(seen ? { seen } : {}),
      had: Array.isArray(saved.had) ? saved.had.filter(id => racketById(id)) : [],
      owned, equipped: wearing(saved.equipped, 'racket', plainRacket), background: wearing(saved.background, 'background', plainBackground),
      sound: wearing(saved.sound, 'sound', plainSound), coins: Math.max(demo ? 600 : 0, saved.coins), colours,
      claimedStages: Array.isArray(saved.claimedStages) ? saved.claimedStages.filter(Number.isInteger) : []
    };
  }
  function load() {
    if (state) return state;
    try { state = sane(JSON.parse(storage?.getItem(closetKey) ?? 'null')); } catch { state = sane(fresh()); }
    return state;
  }
  const save = () => { try { storage?.setItem(closetKey, JSON.stringify(state)); } catch { /* kept for this visit */ } };
  // Skins the player owns but has not seen in CUSTOMIZE yet (an event gift, a reward): the red dot.
  const unseenOf = closet => (closet.seen ? closet.owned.filter(id => !defaults.includes(id) && !closet.seen.includes(id)) : []);
  function update(next) {
    const previousUnseen = String(unseenOf(load()));
    const previousBackground = load().background;
    const previousClaimed = String(load().claimedStages);
    const previousSound = load().sound;
    state = next;
    save();
    if (state.background !== previousBackground) onBackgroundChange?.(state.background);
    if (state.sound !== previousSound) onSoundChange?.(state.sound);
    if (String(state.claimedStages) !== previousClaimed) onClaimedChange?.();
    if (String(unseenOf(state)) !== previousUnseen) onUnseenChange?.();
  }
  // The first wallet sets what counts as seen: all it owns, except a gift or medal handed out by this very answer (those are new).
  const seenAfter = wallet => load().seen
    ?? wallet.owned?.filter(id => id !== wallet.gift?.id && !wallet.medals?.some(medal => medal.id === id));
  // Until the live equip endpoint knows the medals, remember the selection here, never the entitlement.
  function apply(wallet) {
    const { equipped, colours, sound } = load();
    const keepMedal = racketById(equipped)?.dailyRank && wallet.owned?.includes(equipped);
    update(sane({ ...wallet, equipped: keepMedal ? equipped : wallet.equipped, colours, sound, seen: seenAfter(wallet) }));
  }
  // Looked at in CUSTOMIZE: these (all owned skins when no list is given) stop being new. Before the first wallet there is
  // nothing to mark (a guest's list would make everything new at sign-in).
  function markSeen(ids = load().owned) {
    const now = load();
    if (!now.seen) return;
    const seen = [...new Set([...now.seen, ...ids.filter(id => now.owned.includes(id))])];
    if (seen.length !== now.seen.length) update({ ...now, seen });
  }
  // (the demo flag is kept inside the saved copy so a restart does not hand out the coins twice)
  const reasons = { coins: 'coins', owned: 'owned', 'not-for-sale': 'unknown', 'not-on-shelf': 'shelf', 'login-required': 'login' };

  return {
    get owned() { return [...load().owned]; },
    // Had before today: these leave the shop shelf (see shelfFor).
    get had() { return [...load().had]; },
    get equipped() { return load().equipped; },
    get background() { return load().background; },
    get sound() { return load().sound; },
    get coins() { return load().coins; },
    // Stages whose first-clear coins the server has actually paid (clearing alone, as a guest or offline, does not count).
    get claimedStages() { return [...load().claimedStages]; },
    get signedIn() { return signedIn; },
    has: id => load().owned.includes(id),
    get unseen() { return unseenOf(load()); },
    markSeen,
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
      if (demo) { load(); save(); return true; }
      // Offline or no answer: keep what this device already has.
      if (!profile) return false;
      signedIn = Boolean(profile.account);
      // Signed out: forget what was seen too, so the next player to sign in on this phone starts from their own wallet.
      if (!signedIn) { update(sane({ ...fresh(), colours: load().colours, sound: load().sound })); return false; }
      const wallet = await account.wallet();
      if (wallet?.ok) { apply(wallet); if (wallet.gift) onGift?.(wallet.gift); if (wallet.medals?.length) onMedals?.(wallet.medals, Boolean(wallet.gift)); return true; }
      return false;
    },
    // A wallet the server just sent (after a purchase), taken as it is.
    accept(wallet) {
      if (!signedIn || demo || !wallet?.ok) return;
      apply(wallet);
      if (wallet.gift) onGift?.(wallet.gift);
      if (wallet.medals?.length) onMedals?.(wallet.medals, Boolean(wallet.gift));
    },
    equip(id) {
      const item = racketById(id);
      const kind = item?.kind;
      if (!load().owned.includes(id) || !kind) return false;
      const slot = slots[kind];
      update({ ...state, [slot]: id });
      // Sound and medal choices are local to the device. Ownership always comes from the wallet.
      if (kind !== 'sound' && !item.dailyRank && signedIn && !demo) {
        account?.equip(id).then(answer => {
          // A late reply must not replace a newer selection or refill a signed-out closet.
          if (answer?.ok && signedIn && load()[slot] === id) apply(answer);
        }, () => {});
      }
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
      // Bought on this screen, so the player has seen it.
      if (answer?.ok) { apply(answer); markSeen([id]); return { ok: true }; }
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
