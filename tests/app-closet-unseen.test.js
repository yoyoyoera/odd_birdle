import test from 'node:test';
import assert from 'node:assert/strict';
import { createCloset } from '../app-closet.js';

// The red dot on CUSTOMIZE (1.1.8): skins the player owns but has not looked at yet.
const memory = () => { const items = new Map(); return { getItem: key => items.get(key) ?? null, setItem: (key, value) => items.set(key, String(value)) }; };
const member = { account: true };
const closetWith = (answers, storage = memory(), extra = {}) => {
  let wallet = answers;
  const closet = createCloset(storage, { account: { wallet: async () => wallet, buy: async () => ({ ok: false }), equip: async () => wallet, claimStage: async () => ({ ok: false }) }, ...extra });
  return { closet, set: next => { wallet = next; }, storage };
};

test('what a player already owns when the dot first arrives is not new (an update, a new phone)', async () => {
  const { closet } = closetWith({ ok: true, coins: 10, owned: ['classic', 'flame', 'night-platform'] });
  assert.deepEqual(closet.unseen, []);
  await closet.sync(member);
  assert.deepEqual(closet.unseen, []);
});

test('a skin that arrives later is new until CUSTOMIZE has been left, and stays seen on the next visit', async () => {
  const changes = [];
  const { closet, set, storage } = closetWith({ ok: true, coins: 10, owned: ['classic', 'flame'] }, memory(), { onUnseenChange: () => changes.push(1) });
  await closet.sync(member);
  set({ ok: true, coins: 10, owned: ['classic', 'flame', 'christmas-eve'] });
  await closet.sync(member);
  assert.deepEqual(closet.unseen, ['christmas-eve']);
  assert.equal(changes.length, 1);
  // Kept across a restart until it is seen.
  assert.deepEqual(createCloset(storage).unseen, ['christmas-eve']);
  closet.markSeen();
  assert.deepEqual(closet.unseen, []);
  assert.equal(changes.length, 2);
  assert.deepEqual(createCloset(storage).unseen, []);
});

test('the Christmas gift handed out by the very first wallet is new', async () => {
  const { closet } = closetWith({ ok: true, coins: 10, owned: ['classic', 'christmas-eve'], gift: { id: 'christmas-eve', refunded: 0 } });
  await closet.sync(member);
  assert.deepEqual(closet.unseen, ['christmas-eve']);
});

test('a guest has no dot, and signing out forgets the list so the next sign-in starts from that wallet', async () => {
  const { closet, set } = closetWith({ ok: true, coins: 10, owned: ['classic'] });
  await closet.sync({ account: false });
  closet.markSeen();
  assert.deepEqual(closet.unseen, []);
  await closet.sync(member);
  set({ ok: true, coins: 10, owned: ['classic', 'flame'] });
  await closet.sync(member);
  assert.deepEqual(closet.unseen, ['flame']);
  await closet.sync({ account: false });
  assert.deepEqual(closet.unseen, []);
  await closet.sync(member);
  assert.deepEqual(closet.unseen, []);
});

test('a skin bought in the shop is not new', async () => {
  const storage = memory();
  const closet = createCloset(storage, {
    account: {
      wallet: async () => ({ ok: true, coins: 500, owned: ['classic'] }),
      buy: async id => ({ ok: true, coins: 100, owned: ['classic', id] }),
      equip: async () => ({ ok: false }), claimStage: async () => ({ ok: false })
    }
  });
  await closet.sync(member);
  assert.deepEqual(await closet.buy('flame'), { ok: true });
  assert.deepEqual(closet.unseen, []);
});

test('the always-owned plain items are never new', async () => {
  const { closet } = closetWith({ ok: true, coins: 0, owned: [] });
  await closet.sync(member);
  assert.deepEqual(closet.unseen, []);
});
