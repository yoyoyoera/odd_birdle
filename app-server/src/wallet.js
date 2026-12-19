// The player's coins and rackets, kept on the server so they survive a new phone or a reinstall. Only accounts have one.
import { catalog, dailyMedals, racketById, shelfFor, plainRacket, plainBackground } from '../../rackets.js';
import { utcDate } from '../../daily-plan.js';
import { validClears, stages } from '../../stages.js';

import { rewards } from '../../rewards.js';
import { christmasGift, giftOpen } from '../../christmas-gift.js';
export { rewards };

const plain = plainRacket.id;
const plainBg = plainBackground.id;
const bossIds = new Set(stages.filter(stage => stage.boss).map(stage => stage.id));

// The wallet is made the first time it is looked at: nothing but the plain racket.
async function ensure(db, userId, now) {
  await db.batch([
    db.prepare('INSERT OR IGNORE INTO wallets(user_id, coins, equipped, background) VALUES(?1, 0, ?2, ?3)').bind(userId, plain, plainBg),
    db.prepare('INSERT OR IGNORE INTO owned_rackets(user_id, racket_id, acquired_at) VALUES(?1, ?2, ?3)').bind(userId, plain, now),
    db.prepare('INSERT OR IGNORE INTO owned_rackets(user_id, racket_id, acquired_at) VALUES(?1, ?2, ?3)').bind(userId, plainBg, now)
  ]);
}

// What the player had before today (UTC, like the shelf).
async function hadBefore(db, userId, now) {
  const rows = await db.prepare('SELECT racket_id FROM owned_rackets WHERE user_id = ?1 AND acquired_at < ?2').bind(userId, Date.parse(utcDate(now) + 'T00:00:00Z')).all();
  return rows.results.map(row => row.racket_id);
}

// The Christmas gift (christmas-gift.js), handed out once per player while the week lasts. A player who had bought the
// background gets what they paid back, also once. Returns what this call handed out, or undefined when it was nothing new.
export async function giveChristmasGift(db, userId, now = Date.now()) {
  if (!giftOpen(now)) return undefined;
  await ensure(db, userId, now);
  const { id, key, refundKey } = christmasGift;
  const [given] = await db.batch([
    db.prepare("INSERT OR IGNORE INTO ledger(user_id, key, amount, reason, created_at) VALUES(?1, ?2, 0, 'gift', ?3)").bind(userId, key, now),
    db.prepare('INSERT OR IGNORE INTO owned_rackets(user_id, racket_id, acquired_at) VALUES(?1, ?2, ?3)').bind(userId, id, now)
  ]);
  const bought = await db.prepare('SELECT amount FROM ledger WHERE user_id = ?1 AND key = ?2').bind(userId, 'buy:' + id).first();
  const paid = bought ? -bought.amount : 0;
  const refunded = paid > 0 && await grant(db, userId, refundKey, paid, 'refund', now) ? paid : 0;
  if (given.meta.changes === 0 && !refunded) return undefined;
  return { id, refunded };
}

// Daily medals: once a day's DAILY is over, its first three clears get Mint Court Gold, Silver and Bronze for good. Looked at
// when the wallet is (the first time after the day ends, which is when the app opens), one ledger row per finished day the
// player cleared, so each day is weighed once. A medal already owned is not given again and makes no notice.
// Days before `medalsFrom` are not looked at.
export const medalsFrom = '2026-12-20';

export async function giveDailyMedals(db, userId, now = Date.now()) {
  const { results } = await db.prepare(`SELECT c.date, (SELECT COUNT(*) FROM clears o WHERE o.date = c.date AND o.rank <= c.rank) AS place
    FROM clears c WHERE c.user_id = ?1 AND c.date >= ?2 AND c.date < ?3
      AND NOT EXISTS (SELECT 1 FROM ledger l WHERE l.user_id = ?1 AND l.key = 'medal:' || c.date)
    ORDER BY c.date`).bind(userId, medalsFrom, utcDate(now)).all();
  const given = [];
  for (const { date, place } of results) {
    const medal = place <= 3 ? dailyMedals[place - 1] : undefined;
    const [marked, owned] = await db.batch([
      db.prepare("INSERT OR IGNORE INTO ledger(user_id, key, amount, reason, created_at) VALUES(?1, ?2, 0, 'medal', ?3)").bind(userId, 'medal:' + date, now),
      ...(medal ? [db.prepare('INSERT OR IGNORE INTO owned_rackets(user_id, racket_id, acquired_at) VALUES(?1, ?2, ?3)').bind(userId, medal.id, now)] : [])
    ]);
    if (marked.meta.changes > 0 && owned?.meta.changes > 0) given.push({ id: medal.id, rank: place, date });
  }
  return given;
}

export async function walletOf(db, user, now = Date.now()) {
  if (!user.is_account) return { ok: false, reason: 'login-required', status: 403 };
  await ensure(db, user.id, now);
  const gift = await giveChristmasGift(db, user.id, now);
  const medals = await giveDailyMedals(db, user.id, now);
  const [wallet, owned, claimed] = await Promise.all([
    db.prepare('SELECT coins, equipped, background FROM wallets WHERE user_id = ?1').bind(user.id).first(),
    db.prepare('SELECT racket_id FROM owned_rackets WHERE user_id = ?1 ORDER BY acquired_at, racket_id').bind(user.id).all(),
    db.prepare("SELECT key FROM ledger WHERE user_id = ?1 AND reason = 'stage'").bind(user.id).all()
  ]);
  const date = utcDate(now);
  const had = await hadBefore(db, user.id, now);
  const onShelf = kind => shelfFor(date, 3, kind, had).map(item => ({ id: item.id, price: item.price }));
  return {
    had,
    ok: true, claimedStages: claimed.results.map(row => Number(row.key.slice('stage:'.length))).sort((a, b) => a - b), coins: wallet.coins, equipped: wallet.equipped, background: wallet.background, owned: owned.results.map(row => row.racket_id),
    shelf: onShelf('racket'), backgroundShelf: onShelf('background'), soundShelf: onShelf('sound'), date,
    ...(gift ? { gift } : {}),
    // A field of its own: an older app shows any `gift` as the Christmas one.
    ...(medals.length ? { medals } : {})
  };
}

// Coins in, once per key. The ledger row and the coins change together or not at all.
export async function grant(db, userId, key, amount, reason, now = Date.now()) {
  if (!Number.isInteger(amount) || amount <= 0) return false;
  await ensure(db, userId, now);
  const [added] = await db.batch([
    // A key in the archive (a deleted player's purchase) never pays again.
    db.prepare('INSERT OR IGNORE INTO ledger(user_id, key, amount, reason, created_at) SELECT ?1, ?2, ?3, ?4, ?5 WHERE NOT EXISTS (SELECT 1 FROM purchase_archive WHERE key = ?2)').bind(userId, key, amount, reason, now),
    db.prepare('UPDATE wallets SET coins = coins + ?3 WHERE user_id = ?1 AND changes() > 0').bind(userId, key, amount)
  ]);
  return added.meta.changes > 0;
}

// What a DAILY clear earns: the clear itself, and a bonus for the first three places of the day.
export async function grantDaily(db, user, date, place, now = Date.now()) {
  if (!user.is_account) return { coins: 0 };
  let coins = 0;
  if (await grant(db, user.id, 'daily:' + date, rewards.daily, 'daily', now)) coins += rewards.daily;
  const bonus = rewards.dailyPlace[place - 1];
  if (bonus && await grant(db, user.id, 'daily-place:' + date, bonus, 'daily-place', now)) coins += bonus;
  return { coins };
}

// The first clear of a stage. The app tells us it happened; one claim per stage, and the stage must exist.
export async function claimStage(db, user, stage, now = Date.now()) {
  if (!user.is_account) return { ok: false, reason: 'login-required', status: 403 };
  if (validClears([stage]).length !== 1) return { ok: false, reason: 'bad-request', status: 400 };
  const amount = bossIds.has(stage) ? rewards.bossStage : rewards.stage;
  const fresh = await grant(db, user.id, 'stage:' + stage, amount, 'stage', now);
  return { ok: true, earned: fresh ? amount : 0, ...await walletOf(db, user, now) };
}

// One item from the shop, for coins. Taking the coins and giving the item is one transaction.
export async function buyRacket(db, user, id, now = Date.now()) {
  if (!user.is_account) return { ok: false, reason: 'login-required', status: 403 };
  const racket = typeof id === 'string' ? racketById(id) : undefined;
  if (!racket || racket.price <= 0) return { ok: false, reason: 'not-for-sale', status: 404 };
  await ensure(db, user.id, now);
  // During the Christmas week the gift comes first, so nobody pays for what they are about to be given.
  if (racket.id === christmasGift.id) await giveChristmasGift(db, user.id, now);
  // The player's own shelf, or the shared one (what an older app shows).
  const shelves = [shelfFor(utcDate(now), 3, racket.kind), shelfFor(utcDate(now), 3, racket.kind, await hadBefore(db, user.id, now))];
  if (!shelves.some(shelf => shelf.some(item => item.id === racket.id))) return { ok: false, reason: 'not-on-shelf', status: 409 };
  if (await db.prepare('SELECT 1 AS yes FROM owned_rackets WHERE user_id = ?1 AND racket_id = ?2').bind(user.id, racket.id).first()) {
    return { ok: false, reason: 'owned', status: 409 };
  }
  const key = 'buy:' + racket.id;
  const [paid] = await db.batch([
    db.prepare('UPDATE wallets SET coins = coins - ?2 WHERE user_id = ?1 AND coins >= ?2').bind(user.id, racket.price),
    db.prepare('INSERT INTO ledger(user_id, key, amount, reason, created_at) SELECT ?1, ?2, ?3, ?4, ?5 WHERE changes() > 0').bind(user.id, key, -racket.price, 'buy', now),
    db.prepare('INSERT OR IGNORE INTO owned_rackets(user_id, racket_id, acquired_at) SELECT ?1, ?2, ?3 WHERE EXISTS (SELECT 1 FROM ledger WHERE user_id = ?1 AND key = ?4)').bind(user.id, racket.id, now, key)
  ]);
  if (paid.meta.changes === 0) return { ok: false, reason: 'coins', status: 402 };
  return walletOf(db, user, now);
}

export async function equipRacket(db, user, id, now = Date.now()) {
  if (!user.is_account) return { ok: false, reason: 'login-required', status: 403 };
  const item = typeof id === 'string' ? racketById(id) : undefined;
  if (!item || item.kind === 'sound') return { ok: false, reason: 'bad-request', status: 400 };
  await ensure(db, user.id, now);
  // A racket goes in the racket slot, a background in the background slot.
  const column = item.kind === 'background' ? 'background' : 'equipped';
  const done = await db.prepare(`UPDATE wallets SET ${column} = ?2 WHERE user_id = ?1 AND EXISTS (SELECT 1 FROM owned_rackets WHERE user_id = ?1 AND racket_id = ?2)`).bind(user.id, id).run();
  if (done.meta.changes === 0) return { ok: false, reason: 'not-owned', status: 409 };
  return walletOf(db, user, now);
}

export const racketIds = catalog.map(item => item.id);
