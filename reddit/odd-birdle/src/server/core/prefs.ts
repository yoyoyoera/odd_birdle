import { redis } from '@devvit/web/server';

// A player's settings, kept for their Reddit account (so they are the same on every phone and after leaving the game).
// Only the thumb pad's sensitivity for now. Removed with the player's data; expires after 180 days without use.
export const prefsRetentionSeconds = 180 * 24 * 60 * 60;
export const padGainRange = { min: 0.8, max: 2.2 };
// The bar used to reach 3: values saved (or sent by an older page) up to there are kept, at the top of today's bar.
const oldMax = 3;
const userKey = (userId: string) => `prefs:v1:user:${userId}`;

export interface Prefs { padGain?: number; joined?: boolean }

export async function getPrefs(userId: string): Promise<Prefs> {
  const record = await redis.hGetAll(userKey(userId));
  const padGain = Number(record.padGain);
  const gain = Number.isFinite(padGain) && padGain >= padGainRange.min && padGain <= oldMax ? { padGain: Math.min(padGain, padGainRange.max) } : {};
  return record.joined === '1' ? { ...gain, joined: true } : gain;
}

export async function setPadGain(userId: string, value: unknown): Promise<Prefs | undefined> {
  const padGain = Number(value);
  if (!Number.isFinite(padGain) || padGain < padGainRange.min || padGain > oldMax) return undefined;
  const rounded = Math.round(Math.min(padGain, padGainRange.max) * 100) / 100;
  await redis.hSet(userKey(userId), { padGain: String(rounded) });
  await redis.expire(userKey(userId), prefsRetentionSeconds);
  return { padGain: rounded };
}

// The player joined the subreddit from the game, so it does not ask again.
export async function setJoined(userId: string): Promise<void> {
  await redis.hSet(userKey(userId), { joined: '1' });
  await redis.expire(userKey(userId), prefsRetentionSeconds);
}

export async function deletePrefs(userId: string): Promise<void> {
  await redis.del(userKey(userId));
}
