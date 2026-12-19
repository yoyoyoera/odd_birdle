import test from 'node:test';
import assert from 'node:assert/strict';
import { createCloset, closetKey } from '../app-closet.js';
import { catalog, dailyMedals, kindOf } from '../rackets.js';

// The rackets only (the plain stadium background is always owned too).
const rackets = closet => closet.owned.filter(id => kindOf(id) === 'racket');

const memory = () => { const items = new Map(); return { getItem: key => items.get(key) ?? null, setItem: (key, value) => items.set(key, String(value)), items }; };
const wallet = (extra = {}) => ({ ok: true, coins: 100, owned: ['classic', 'eyes'], equipped: 'classic', ...extra });
// A stand-in for the account: answers like the server does.
const account = (overrides = {}) => ({
  wallet: async () => wallet(), buy: async () => ({ ok: false, reason: 'coins' }), equip: async () => wallet(), claimStage: async () => ({ ok: false }), ...overrides
});
const member = { account: true };

test('only a wallet grant unlocks a medal, with local selection surviving a restart and no shop purchase', async () => {
  const storage = memory(), sent = [];
  const medals = dailyMedals.map(item => item.id);
  let response = wallet();
  const service = account({ wallet: async () => response, equip: async id => { sent.push(id); return wallet({ equipped: id }); } });
  const closet = createCloset(storage, { account: service });
  await closet.sync(member);
  for (const id of medals) {
    assert.equal(closet.equip(id), false);
    assert.equal((await closet.buy(id)).ok, false);
  }
  response = wallet({ owned: [...response.owned, ...medals] });
  await closet.sync(member);
  assert.deepEqual(closet.unseen, medals);
  assert.equal(closet.equipped, 'classic');
  for (const id of medals) assert.ok(closet.equip(id));
  assert.deepEqual(sent, []);
  const again = createCloset(storage, { account: service });
  await again.sync(member);
  assert.equal(again.equipped, medals[2]);
  assert.equal(again.coins, 100);
  again.accept(wallet({ equipped: 'eyes' }));
  assert.equal(again.equipped, 'eyes');
  assert.equal(again.equip(medals[2]), false);
  await again.sync(member);
  again.equip(medals[0]);
  again.equip('classic');
  assert.deepEqual(sent, ['classic']);
  await again.sync({ account: false });
  assert.deepEqual(rackets(again), ['classic']);
});

test('a test build owns every sound before sign-in and remembers the one equipped', async () => {
  const storage = memory();
  const closet = createCloset(storage, { demo: true });
  assert.deepEqual(closet.owned.filter(id => kindOf(id) === 'sound'), catalog.filter(item => item.kind === 'sound').map(item => item.id));
  assert.equal(closet.equip('sound-cat'), true);
  assert.equal(closet.sound, 'sound-cat');
  assert.equal(closet.equipped, 'classic');
  assert.equal(createCloset(storage, { demo: true }).sound, 'sound-cat');
  await closet.sync();
  assert.equal(closet.sound, 'sound-cat');
});

test('a synced sound can be selected locally and stays selected across wallet refreshes', async () => {
  const sent = [];
  const sounds = [];
  const storage = memory();
  const response = wallet({ owned: ['classic', 'sound-duck'] });
  const closet = createCloset(storage, { account: account({ wallet: async () => response, equip: id => sent.push(id) }), onSoundChange: id => sounds.push(id) });
  assert.equal(closet.sound, 'standard-sound');
  await closet.sync(member);
  assert.equal(closet.equip('sound-cat'), false);
  assert.equal(closet.equip('sound-duck'), true);
  assert.deepEqual(sounds, ['sound-duck']);
  assert.deepEqual(sent, []);
  await closet.sync(member);
  assert.equal(createCloset(storage).sound, 'sound-duck');
  await closet.sync({ account: false });
  assert.equal(closet.sound, 'standard-sound');
});

test('a new closet is a guest\'s: the plain racket, no coins, nothing to buy with', async () => {
  const closet = createCloset(memory(), { account: account() });
  assert.deepEqual(rackets(closet), ['classic']);
  assert.equal(closet.coins, 0);
  assert.deepEqual(await closet.buy('flame'), { ok: false, reason: 'login' });
  await closet.sync({ account: false });
  assert.equal(closet.signedIn, false);
  assert.equal(await closet.claimStage(3), 0);
});

test('syncing takes the server\'s wallet and remembers it for the next visit', async () => {
  const storage = memory();
  const closet = createCloset(storage, { account: account({ wallet: async () => wallet({ coins: 250, owned: ['classic', 'flame'], equipped: 'flame' }) }) });
  assert.equal(await closet.sync(member), true);
  assert.deepEqual(rackets(closet), ['classic', 'flame']);
  assert.equal(closet.coins, 250);
  assert.equal(closet.equipped, 'flame');
  const again = createCloset(storage, { account: account() });
  assert.equal(again.coins, 250, 'a copy on the device for the screens to show at once');
  await again.sync({ account: false });
  assert.equal(again.coins, 0, 'signing out empties the copy');
  assert.equal(createCloset(storage, { account: account() }).coins, 0);
});

test('a wallet that cannot be reached leaves what the device has', async () => {
  const closet = createCloset(memory(), { account: account({ wallet: async () => ({ ok: false, reason: 'offline' }) }) });
  assert.equal(await closet.sync(member), false);
  assert.equal(closet.signedIn, true);
  assert.deepEqual(rackets(closet), ['classic']);
});

test('only an owned racket can be held; the choice goes to the server', async () => {
  const sent = [];
  const closet = createCloset(memory(), { account: account({ equip: async id => { sent.push(id); return wallet({ equipped: id }); } }) });
  await closet.sync(member);
  assert.equal(closet.equip('flame'), false);
  assert.equal(closet.equip('nonsense'), false);
  assert.equal(closet.equip('eyes'), true);
  assert.equal(closet.equipped, 'eyes');
  assert.deepEqual(sent, ['eyes']);
});

test('the app is notified when the equipped background changes locally or through the wallet', async () => {
  const storage = memory();
  const changes = [];
  const response = background => wallet({ owned: ['classic', 'eyes', 'vault', 'weather'], background });
  const closet = createCloset(storage, {
    account: account({ wallet: async () => response('vault'), equip: async () => ({ ok: false }) }),
    onBackgroundChange: background => changes.push(background)
  });
  await closet.sync(member);
  assert.deepEqual(changes, ['vault']);
  assert.equal(createCloset(storage).background, 'vault', 'a relaunch can read the equipped background before syncing');

  closet.equip('eyes');
  closet.equip('vault');
  closet.equip('weather');
  closet.accept(response('weather'));
  closet.accept(response('vault'));
  await closet.sync({ account: false });
  assert.deepEqual(changes, ['vault', 'weather', 'vault', 'stadium']);
});

test('buying asks the server and shows what it answers', async () => {
  let answer = { ok: true, ...wallet({ coins: 10, owned: ['classic', 'eyes', 'flame'] }) };
  const closet = createCloset(memory(), { account: account({ buy: async () => answer }) });
  await closet.sync(member);
  assert.deepEqual(await closet.buy('flame'), { ok: true });
  assert.equal(closet.coins, 10);
  assert.ok(closet.has('flame'));
  assert.equal((await closet.buy('flame')).reason, 'owned');
  assert.equal((await closet.buy('classic')).reason, 'unknown', 'the plain racket is not for sale');
  assert.equal((await closet.buy('nonsense')).reason, 'unknown');
  for (const [serverReason, reason] of [['coins', 'coins'], ['not-on-shelf', 'shelf'], ['offline', 'offline'], ['weird', 'failed']]) {
    answer = { ok: false, reason: serverReason };
    assert.equal((await closet.buy('wings')).reason, reason);
  }
});

test('a stage clear brings its coins and updates the wallet', async () => {
  const closet = createCloset(memory(), { account: account({ claimStage: async stage => ({ ...wallet({ coins: 120 }), earned: 20, stage }) }) });
  await closet.sync(member);
  assert.equal(await closet.claimStage(4), 20);
  assert.equal(closet.coins, 120);
});

test('damaged or odd saved data does not break the closet', () => {
  const storage = memory();
  storage.setItem(closetKey, '{"owned":["eyes","ghost"],"equipped":"ghost","coins":5}');
  const closet = createCloset(storage, { account: account() });
  assert.deepEqual(rackets(closet), ['classic', 'eyes']);
  assert.equal(closet.equipped, 'classic');
  storage.setItem(closetKey, 'not json');
  assert.equal(createCloset(storage, { account: account() }).coins, 0);
});

test('a colour pick is kept per skin, any #rrggbb for skins that have colours, and survives a wallet from the server', async () => {
  const storage = memory();
  const closet = createCloset(storage, { account: account({ wallet: async () => wallet() }) });
  await closet.sync(member);
  assert.equal(closet.colour('classic'), '#a9d678', 'the first colour is the default');
  assert.equal(closet.setColour('classic', '#7FB4D8'), true);
  assert.equal(closet.colour('classic'), '#7fb4d8');
  assert.equal(closet.setColour('classic', 'red'), false);
  assert.equal(closet.setColour('flame', '#ff0000'), false, 'fire has one colour');
  assert.equal(closet.colour('flame'), undefined);
  await closet.sync(member);
  assert.equal(closet.colour('classic'), '#7fb4d8');
  assert.equal(createCloset(storage, { account: account() }).colour('classic'), '#7fb4d8', 'kept on the device');
});

test('signing in pays the cleared stages that were never paid, and only those', async () => {
  const paid = [2];
  const asked = [];
  const closet = createCloset(memory(), { account: account({
    wallet: async () => wallet({ claimedStages: [...paid] }),
    claimStage: async stage => { asked.push(stage); paid.push(stage); return { ...wallet({ coins: 20 * paid.length, claimedStages: [...paid] }), earned: 20 }; }
  }) });
  assert.equal(await closet.claimMissing([1]), 0, 'not before signing in');
  await closet.sync({ account: true });
  const [earned] = await Promise.all([closet.claimMissing([1, 2, 3]), closet.claimMissing([1, 2, 3])]);
  assert.equal(earned, 40);
  assert.deepEqual(asked, [1, 3]);
  assert.equal(await closet.claimMissing([1, 2, 3]), 0);
});

test('the Christmas gift in a wallet answer is announced, and the background is owned', async () => {
  const gifts = [];
  const answers = [wallet({ owned: ['classic', 'christmas-eve'], gift: { id: 'christmas-eve', refunded: 480 } }), wallet({ owned: ['classic', 'christmas-eve'] })];
  const closet = createCloset(memory(), { account: account({ wallet: async () => answers.shift() }), onGift: gift => gifts.push(gift) });
  await closet.sync(member);
  await closet.sync(member);
  assert.deepEqual(gifts, [{ id: 'christmas-eve', refunded: 480 }]);
  assert.ok(closet.has('christmas-eve'));
  await closet.sync({ account: false });
  assert.equal(gifts.length, 1, 'a guest hears nothing from the wallet');
});

test('a medal given by the wallet is told once and is new in CUSTOMIZE, even in the first wallet', async () => {
  const storage = memory(), told = [];
  const gold = dailyMedals[0].id;
  const service = account({ wallet: async () => wallet({ owned: [...wallet().owned, gold], medals: [{ id: gold, rank: 1, date: '2026-12-21' }] }) });
  const closet = createCloset(storage, { account: service, onMedals: (medals, afterGift) => told.push([medals.map(m => m.id), afterGift]) });
  await closet.sync(member);
  assert.deepEqual(told, [[[gold], false]]);
  assert.deepEqual(closet.unseen, [gold]);
});
