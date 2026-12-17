import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestDb } from '../app-server/test-db.js';
import { createHandler } from '../app-server/src/index.js';
import { shelfFor } from '../rackets.js';
import { utcDate } from '../daily-plan.js';
import { christmasGift, giftOpen } from '../christmas-gift.js';

const origin = 'https://app.oddbirdle';
const id = christmasGift.id;
const day = 86400000;

async function setup(start) {
  const db = createTestDb();
  const clock = { now: start };
  const handle = createHandler({ now: () => clock.now });
  const env = { DB: db, DELETE_CODE_KEY: 'k', TOKEN_KEY: 't' };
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
  return { db, clock, call, player };
}

// A day before the week when the background is on the shop shelf.
function shelfDayBefore() {
  for (let time = christmasGift.starts - day; ; time -= day) {
    if (shelfFor(utcDate(time), 3, 'background').some(item => item.id === id)) return time + 3600000;
  }
}

test('the week is 21 Dec 00:00 UTC up to 28 Dec 00:00 UTC', () => {
  assert.equal(giftOpen(Date.UTC(2026, 11, 20, 23, 59, 59)), false);
  assert.equal(giftOpen(Date.UTC(2026, 11, 21)), true);
  assert.equal(giftOpen(Date.UTC(2026, 11, 27, 23, 59, 59)), true);
  assert.equal(giftOpen(Date.UTC(2026, 11, 28)), false);
});

test('signing in during the week gives the background once; before and after it gives nothing', async () => {
  const ctx = await setup(christmasGift.starts - 1000);
  const me = await ctx.player();
  const early = (await ctx.call('GET', '/wallet', { auth: me })).body;
  assert.equal(early.gift, undefined);
  assert.ok(!early.owned.includes(id));

  ctx.clock.now = christmasGift.starts + 1000;
  const first = (await ctx.call('GET', '/wallet', { auth: me })).body;
  assert.deepEqual(first.gift, { id, refunded: 0 });
  assert.ok(first.owned.includes(id));
  assert.equal(first.coins, 0);
  const again = (await ctx.call('GET', '/wallet', { auth: me })).body;
  assert.equal(again.gift, undefined, 'the notice comes once');
  assert.ok(again.owned.includes(id));

  ctx.clock.now = christmasGift.ends;
  const late = await ctx.player();
  const after = (await ctx.call('GET', '/wallet', { auth: late })).body;
  assert.equal(after.gift, undefined);
  assert.ok(!after.owned.includes(id));
  assert.ok((await ctx.call('GET', '/wallet', { auth: me })).body.owned.includes(id), 'the gift stays after the week');
});

test('a guest gets nothing until signed in', async () => {
  const ctx = await setup(christmasGift.starts + 1000);
  const guest = await ctx.player({ account: false });
  assert.equal((await ctx.call('GET', '/wallet', { auth: guest })).status, 403);
  assert.equal(ctx.db.raw.prepare('SELECT COUNT(*) AS n FROM owned_rackets WHERE user_id = ?').get(guest.userId).n, 0);
});

test('a player who bought it gets the coins back once, even with many requests at once', async () => {
  const ctx = await setup(shelfDayBefore());
  const me = await ctx.player();
  await ctx.call('GET', '/wallet', { auth: me });
  ctx.db.raw.prepare('UPDATE wallets SET coins = 500 WHERE user_id = ?').run(me.userId);
  const bought = (await ctx.call('POST', '/shop/buy', { auth: me, body: { id } })).body;
  assert.equal(bought.coins, 20);

  ctx.clock.now = christmasGift.starts + 5000;
  const answers = await Promise.all(Array.from({ length: 6 }, () => ctx.call('GET', '/wallet', { auth: me })));
  const gifts = answers.map(answer => answer.body.gift).filter(Boolean);
  assert.equal(gifts.filter(gift => gift.refunded === 480).length, 1);
  const wallet = (await ctx.call('GET', '/wallet', { auth: me })).body;
  assert.equal(wallet.coins, 500);
  assert.equal(wallet.gift, undefined);
});

test('during the week the background cannot be bought: it is given instead', async () => {
  const start = christmasGift.starts + 1000;
  let time = start;
  while (!shelfFor(utcDate(time), 3, 'background').some(item => item.id === id) && time < christmasGift.ends) time += day;
  const ctx = await setup(time < christmasGift.ends ? time : start);
  const me = await ctx.player();
  ctx.db.raw.prepare('INSERT INTO wallets(user_id, coins, equipped, background) VALUES(?, 600, ?, ?)').run(me.userId, 'classic', 'stadium');
  const answer = await ctx.call('POST', '/shop/buy', { auth: me, body: { id } });
  assert.notEqual(answer.status, 200);
  const wallet = (await ctx.call('GET', '/wallet', { auth: me })).body;
  assert.equal(wallet.coins, 600);
  assert.ok(wallet.owned.includes(id));
});
