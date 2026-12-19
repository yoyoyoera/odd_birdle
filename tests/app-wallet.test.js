import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestDb } from '../app-server/test-db.js';
import { createHandler } from '../app-server/src/index.js';
import { rewards } from '../app-server/src/wallet.js';
import { dailyMedals, shelfFor } from '../rackets.js';
import { utcDate, dailyFor, minimumSeconds } from '../daily-plan.js';

const origin = 'https://app.oddbirdle';

// An account the way the server sees one: a guest whose row is marked as signed in.
async function setup() {
  const db = createTestDb();
  const clock = { now: Date.UTC(2026, 10, 26, 3, 0, 0) };
  const handle = createHandler({ now: () => clock.now });
  const env = { DB: db, DELETE_CODE_KEY: 'k', TOKEN_KEY: 't' };
  let ip = 0;
  const call = async (method, path, { auth, body } = {}) => {
    const response = await handle(new Request('https://oddbirdle.pages.dev/api/app/v1' + path, {
      method, headers: { origin, 'cf-connecting-ip': `10.1.0.${++ip % 250}`, ...(auth ? { authorization: `Bearer ${auth.userId}.${auth.secret}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body)
    }), env);
    return { status: response.status, body: await response.json().catch(() => undefined) };
  };
  const player = async ({ account = true } = {}) => {
    const g = (await call('POST', '/guest')).body;
    if (account) db.raw.prepare('UPDATE users SET is_account = 1 WHERE id = ?').run(g.userId);
    return g;
  };
  return { db, clock, call, player };
}

const todays = ctx => shelfFor(utcDate(ctx.clock.now)).map(item => item.id);

test('a guest has no wallet; an account starts with the plain racket and no coins', async () => {
  const ctx = await setup();
  const guest = await ctx.player({ account: false });
  const refused = await ctx.call('GET', '/wallet', { auth: guest });
  assert.equal(refused.status, 403);
  assert.equal(refused.body.reason, 'login-required');
  const me = await ctx.player();
  const wallet = await ctx.call('GET', '/wallet', { auth: me });
  assert.equal(wallet.status, 200);
  assert.equal(wallet.body.coins, 0);
  assert.deepEqual(wallet.body.owned.sort(), ['classic', 'stadium']);
  assert.equal(wallet.body.equipped, 'classic');
  assert.equal(wallet.body.background, 'stadium');
  assert.deepEqual(wallet.body.shelf.map(item => item.id), todays(ctx), 'the same shelf the app shows offline');
});

test('a stage pays once, a boss pays more, an unknown stage pays nothing', async () => {
  const ctx = await setup();
  const me = await ctx.player();
  const first = await ctx.call('POST', '/rewards/stage', { auth: me, body: { stage: 3 } });
  assert.equal(first.body.earned, rewards.stage);
  assert.equal(first.body.coins, rewards.stage);
  const again = await ctx.call('POST', '/rewards/stage', { auth: me, body: { stage: 3 } });
  assert.equal(again.body.earned, 0);
  assert.equal(again.body.coins, rewards.stage);
  const boss = await ctx.call('POST', '/rewards/stage', { auth: me, body: { stage: 10 } });
  assert.equal(boss.body.earned, rewards.bossStage);
  for (const stage of [0, 99, 'x', 2.5, null]) {
    assert.equal((await ctx.call('POST', '/rewards/stage', { auth: me, body: { stage } })).status, 400);
  }
  const guest = await ctx.player({ account: false });
  assert.equal((await ctx.call('POST', '/rewards/stage', { auth: guest, body: { stage: 1 } })).status, 403);
});

test('a racket on today\'s shelf is bought once with coins; nothing else can be bought', async () => {
  const ctx = await setup();
  const me = await ctx.player();
  const [id] = todays(ctx);
  const poor = await ctx.call('POST', '/shop/buy', { auth: me, body: { id } });
  assert.equal(poor.status, 402);
  assert.equal(poor.body.reason, 'coins');
  ctx.db.raw.prepare('UPDATE wallets SET coins = 1000 WHERE user_id = ?').run(me.userId);
  const bought = await ctx.call('POST', '/shop/buy', { auth: me, body: { id } });
  assert.equal(bought.body.ok, true);
  assert.ok(bought.body.owned.includes(id));
  const price = shelfFor(utcDate(ctx.clock.now)).find(item => item.id === id).price;
  assert.equal(bought.body.coins, 1000 - price);
  assert.equal((await ctx.call('POST', '/shop/buy', { auth: me, body: { id } })).body.reason, 'owned');
  assert.equal((await ctx.call('GET', '/wallet', { auth: me })).body.coins, 1000 - price, 'a second try costs nothing');
  assert.equal((await ctx.call('POST', '/shop/buy', { auth: me, body: { id: 'classic' } })).body.reason, 'not-for-sale');
  assert.equal((await ctx.call('POST', '/shop/buy', { auth: me, body: { id: 'nope' } })).body.reason, 'not-for-sale');
  const offShelf = ['billiard', 'eyes', 'swirl', 'minicourt', 'eclipse', 'compass', 'flame', 'wings'].find(racket => !todays(ctx).includes(racket));
  assert.equal((await ctx.call('POST', '/shop/buy', { auth: me, body: { id: offShelf } })).body.reason, 'not-on-shelf');
});

test('many buys at once take the coins and give the racket only once', async () => {
  const ctx = await setup();
  const me = await ctx.player();
  const [id] = todays(ctx);
  const price = shelfFor(utcDate(ctx.clock.now)).find(item => item.id === id).price;
  ctx.db.raw.prepare('UPDATE wallets SET coins = 0 WHERE user_id = ?').run(me.userId);
  await ctx.call('GET', '/wallet', { auth: me });
  ctx.db.raw.prepare('UPDATE wallets SET coins = ? WHERE user_id = ?').run(price * 3, me.userId);
  const answers = await Promise.all(Array.from({ length: 6 }, () => ctx.call('POST', '/shop/buy', { auth: me, body: { id } })));
  assert.equal(answers.filter(answer => answer.body.ok).length, 1);
  assert.equal((await ctx.call('GET', '/wallet', { auth: me })).body.coins, price * 2);
});

test('medals are available only to the account explicitly granted each one', async () => {
  const ctx = await setup();
  const me = await ctx.player(), other = await ctx.player();
  const get = async auth => (await ctx.call('GET', '/wallet', { auth })).body;
  const before = await get(me);
  for (const { id } of dailyMedals) {
    assert.equal((await ctx.call('POST', '/shop/buy', { auth: me, body: { id } })).body.reason, 'not-for-sale');
    ctx.db.raw.prepare('INSERT INTO owned_rackets(user_id, racket_id, acquired_at) VALUES(?, ?, ?)').run(me.userId, id, ctx.clock.now);
    assert.equal((await ctx.call('PUT', '/wallet/equip', { auth: other, body: { id } })).body.reason, 'not-owned');
    assert.equal((await get(other)).owned.includes(id), false);
    assert.ok((await get(me)).owned.includes(id));
  }
  const after = await get(me);
  assert.equal(after.coins, before.coins);
  assert.equal(after.equipped, before.equipped);
  assert.deepEqual(after.shelf, before.shelf);
});

test('the background shop rotates two choices each day and keeps owned backgrounds equippable off the shelf', async () => {
  const ctx = await setup();
  const me = await ctx.player();
  const seen = new Set();
  const shelves = [];
  for (let day = 0; day < 14; day++) {
    const expected = shelfFor(utcDate(ctx.clock.now), 3, 'background').map(({ id, price }) => ({ id, price }));
    const { backgroundShelf, shelf } = (await ctx.call('GET', '/wallet', { auth: me })).body;
    assert.equal(new Set(backgroundShelf.map(item => item.id)).size, 2);
    assert.equal(shelf.length, 3);
    assert.deepEqual(backgroundShelf, expected);
    backgroundShelf.forEach(item => seen.add(item.id));
    shelves.push({ time: ctx.clock.now, ids: backgroundShelf.map(item => item.id) });
    ctx.clock.now += 86400000;
  }
  assert.deepEqual([...seen].sort(), ['christmas-eve', 'night-platform', 'vault', 'weather']);

  const id = 'christmas-eve';
  ctx.db.raw.prepare('UPDATE wallets SET coins = 500 WHERE user_id = ?').run(me.userId);
  const offShelf = shelves.find(day => !day.ids.includes(id));
  ctx.clock.now = offShelf.time;
  assert.equal((await ctx.call('POST', '/shop/buy', { auth: me, body: { id } })).body.reason, 'not-on-shelf');
  ctx.clock.now = shelves.find(day => day.ids.includes(id)).time;
  const bought = await ctx.call('POST', '/shop/buy', { auth: me, body: { id } });
  assert.equal(bought.status, 200);
  assert.equal(bought.body.coins, 20);
  assert.ok(bought.body.owned.includes(id));
  ctx.clock.now = offShelf.time;
  const equipped = await ctx.call('PUT', '/wallet/equip', { auth: me, body: { id } });
  assert.equal(equipped.body.background, id);
  assert.equal(equipped.body.equipped, 'classic');
});

test('only an owned racket can be held', async () => {
  const ctx = await setup();
  const me = await ctx.player();
  const [id] = todays(ctx);
  assert.equal((await ctx.call('PUT', '/wallet/equip', { auth: me, body: { id } })).body.reason, 'not-owned');
  ctx.db.raw.prepare('UPDATE wallets SET coins = 1000 WHERE user_id = ?').run(me.userId);
  await ctx.call('POST', '/shop/buy', { auth: me, body: { id } });
  const held = await ctx.call('PUT', '/wallet/equip', { auth: me, body: { id } });
  assert.equal(held.body.equipped, id);
  assert.equal((await ctx.call('PUT', '/wallet/equip', { auth: me, body: { id: 'classic' } })).body.equipped, 'classic');
  assert.equal((await ctx.call('PUT', '/wallet/equip', { auth: me, body: { id: 'x' } })).status, 400);
});

test('a DAILY clear pays, with a bonus for the first three places, once', async () => {
  const ctx = await setup();
  const plan = dailyFor(utcDate(ctx.clock.now));
  const clear = async who => {
    const start = await ctx.call('POST', '/daily/start', { auth: who });
    ctx.clock.now += (minimumSeconds(plan.points) + 5) * 1000;
    return ctx.call('POST', '/daily/finish', { auth: who, body: { token: start.body.token, won: true, mine: plan.points, theirs: 1 } });
  };
  const players = [await ctx.player(), await ctx.player(), await ctx.player(), await ctx.player()];
  const answers = [];
  for (const who of players) answers.push(await clear(who));
  const coins = await Promise.all(players.map(async who => (await ctx.call('GET', '/wallet', { auth: who })).body.coins));
  assert.deepEqual(coins, [rewards.daily + 50, rewards.daily + 30, rewards.daily + 20, rewards.daily]);
  assert.equal(answers[0].body.reward.coins, rewards.daily + 50);
  // Asking again changes nothing.
  assert.equal((await ctx.call('GET', '/wallet', { auth: players[0] })).body.coins, rewards.daily + 50);
  // A guest clears and earns nothing, and has no wallet.
  const guest = await ctx.player({ account: false });
  const late = await clear(guest);
  assert.equal(late.body.reward, undefined);
});

test('deleting the account deletes the wallet', async () => {
  const ctx = await setup();
  const me = await ctx.player();
  await ctx.call('POST', '/rewards/stage', { auth: me, body: { stage: 1 } });
  assert.equal((await ctx.call('DELETE', '/me', { auth: me })).body.ok, true);
  for (const table of ['wallets', 'owned_rackets', 'ledger']) {
    assert.equal(ctx.db.raw.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE user_id = ?`).get(me.userId).n, 0, table);
  }
});

test('a background is bought from its own shelf, kept in its own slot, and never takes the racket\'s place', async () => {
  const ctx = await setup();
  const me = await ctx.player();
  ctx.db.raw.prepare('UPDATE wallets SET coins = 1000 WHERE user_id = ?').run(me.userId);
  await ctx.call('GET', '/wallet', { auth: me });
  ctx.db.raw.prepare('UPDATE wallets SET coins = 1000 WHERE user_id = ?').run(me.userId);
  const wallet = await ctx.call('GET', '/wallet', { auth: me });
  const [shelved] = wallet.body.backgroundShelf;
  assert.ok(shelved, 'a background is on the shelf');
  assert.equal((await ctx.call('PUT', '/wallet/equip', { auth: me, body: { id: shelved.id } })).body.reason, 'not-owned');
  const bought = await ctx.call('POST', '/shop/buy', { auth: me, body: { id: shelved.id } });
  assert.equal(bought.body.ok, true);
  assert.equal(bought.body.coins, 1000 - shelved.price);
  const held = await ctx.call('PUT', '/wallet/equip', { auth: me, body: { id: shelved.id } });
  assert.equal(held.body.background, shelved.id);
  assert.equal(held.body.equipped, 'classic', 'the racket on is untouched');
  assert.equal((await ctx.call('PUT', '/wallet/equip', { auth: me, body: { id: 'stadium' } })).body.background, 'stadium');
});

test('three sounds rotate each day, and buying a sound does not change the racket or background', async () => {
  const ctx = await setup();
  const me = await ctx.player();
  const first = (await ctx.call('GET', '/wallet', { auth: me })).body;
  const stocked = shelfFor(utcDate(ctx.clock.now), 3, 'sound');
  assert.equal(stocked.length, 3);
  assert.deepEqual(first.soundShelf, stocked.map(({ id, price }) => ({ id, price })));
  const [sound] = stocked;
  ctx.db.raw.prepare('UPDATE wallets SET coins = 500 WHERE user_id = ?').run(me.userId);
  const updated = (await ctx.call('POST', '/shop/buy', { auth: me, body: { id: sound.id } })).body;
  assert.equal(updated.coins, 500 - sound.price);
  assert.ok(updated.owned.includes(sound.id));
  assert.equal(updated.equipped, first.equipped);
  assert.equal(updated.background, first.background);
  assert.equal((await ctx.call('PUT', '/wallet/equip', { auth: me, body: { id: sound.id } })).status, 400);
  for (let day = 1; day <= 14; day++) {
    ctx.clock.now += 86400000;
    if (shelfFor(utcDate(ctx.clock.now), 3, 'sound').every(item => item.id !== sound.id)) break;
  }
  assert.equal((await ctx.call('POST', '/shop/buy', { auth: me, body: { id: sound.id } })).body.reason, 'not-on-shelf');
  const later = (await ctx.call('GET', '/wallet', { auth: me })).body;
  assert.notDeepEqual(later.soundShelf, first.soundShelf);
  assert.ok(later.owned.includes(sound.id));
});

test('the wallet lists the stages that were actually paid, once each', async () => {
  const ctx = await setup();
  const me = await ctx.player();
  assert.deepEqual((await ctx.call('GET', '/wallet', { auth: me })).body.claimedStages, []);
  const first = (await ctx.call('POST', '/rewards/stage', { auth: me, body: { stage: 3 } })).body;
  assert.deepEqual(first.claimedStages, [3]);
  const again = (await ctx.call('POST', '/rewards/stage', { auth: me, body: { stage: 3 } })).body;
  assert.equal(again.earned, 0);
  assert.deepEqual(again.claimedStages, [3]);
});

test('what a player already has leaves their shelf from the next day, and not on the day it was bought', async () => {
  const ctx = await setup();
  const me = await ctx.player();
  await ctx.call('GET', '/wallet', { auth: me });
  ctx.db.raw.prepare('UPDATE wallets SET coins = 5000 WHERE user_id = ?').run(me.userId);
  const id = todays(ctx)[0];
  const bought = await ctx.call('POST', '/shop/buy', { auth: me, body: { id } });
  assert.ok(bought.body.shelf.some(item => item.id === id), 'still on the shelf today');
  for (let day = 0; day < 20; day++) {
    ctx.clock.now += 86400000;
    const wallet = (await ctx.call('GET', '/wallet', { auth: me })).body;
    assert.ok(wallet.had.includes(id));
    assert.equal(wallet.shelf.length, 3);
    assert.ok(wallet.shelf.every(item => item.id !== id));
    assert.deepEqual(wallet.shelf.map(item => item.id), shelfFor(utcDate(ctx.clock.now), 3, 'racket', wallet.had).map(item => item.id));
  }
});

test('when a DAILY day is over its first three clears get Gold, Silver and Bronze once, and an owned medal is passed over', async () => {
  const ctx = await setup();
  const [first, second, third, fourth] = [await ctx.player(), await ctx.player(), await ctx.player(), await ctx.player()];
  const clear = (who, date, rank) => ctx.db.raw.prepare('INSERT INTO clears(user_id, date, rank, seconds) VALUES(?, ?, ?, 60)').run(who.userId, date, rank);
  const wallet = async who => (await ctx.call('GET', '/wallet', { auth: who })).body;
  const day = '2026-12-21';
  clear(first, day, 1); clear(second, day, 2); clear(third, day, 4); clear(fourth, day, 5);
  ctx.clock.now = Date.parse(day + 'T20:00:00Z');
  assert.equal((await wallet(first)).medals, undefined, 'not while the day lasts');
  ctx.clock.now = Date.parse('2026-12-22T00:01:00Z');
  // Rank 3 is missing (deleted data): the third clear still there is third.
  const ids = dailyMedals.map(item => item.id);
  const got = await wallet(first);
  assert.deepEqual(got.medals, [{ id: ids[0], rank: 1, date: day }]);
  assert.ok(got.owned.includes(ids[0]));
  assert.equal(got.gift, undefined);
  assert.equal((await wallet(first)).medals, undefined, 'told once');
  assert.deepEqual((await wallet(second)).medals, [{ id: ids[1], rank: 2, date: day }]);
  assert.deepEqual((await wallet(third)).medals, [{ id: ids[2], rank: 3, date: day }]);
  const last = await wallet(fourth);
  assert.equal(last.medals, undefined);
  assert.ok(!last.owned.some(id => ids.includes(id)));
  // First again the next day: nothing new, and coins and the rest stay as they were.
  clear(first, '2026-12-22', 1);
  ctx.clock.now = Date.parse('2026-12-23T00:01:00Z');
  const again = await wallet(first);
  assert.equal(again.medals, undefined);
  assert.equal(again.owned.filter(id => id === ids[0]).length, 1);
  assert.equal(again.coins, got.coins);
});

test('days before medals began give none', async () => {
  const ctx = await setup();
  const me = await ctx.player();
  ctx.db.raw.prepare('INSERT INTO clears(user_id, date, rank, seconds) VALUES(?, ?, 1, 60)').run(me.userId, '2026-12-18');
  ctx.clock.now = Date.parse('2026-12-23T00:00:00Z');
  const body = (await ctx.call('GET', '/wallet', { auth: me })).body;
  assert.equal(body.medals, undefined);
  assert.ok(!body.owned.includes(dailyMedals[0].id));
});
