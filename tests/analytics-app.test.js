import test from 'node:test';
import assert from 'node:assert/strict';

const stored = new Map();
globalThis.localStorage = { getItem: key => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, String(value)), removeItem: key => stored.delete(key) };
globalThis.document = { documentElement: { dataset: { portal: 'app', features: 'stages shop' } }, title: 'ODD BIRDLE' };
globalThis.location = new URL('https://app.oddbirdle/');
const sent = [];
Object.defineProperty(globalThis, 'navigator', { value: { sendBeacon: (url, body) => { sent.push(JSON.parse(body).name); return true; } }, configurable: true });

test('the app counts one day mark per calendar day, from the first open', async () => {
  const { trackAppDay } = await import('../analytics.js');
  const day = 86400000, start = Date.UTC(2026, 11, 3, 3);
  for (const at of [start, start + 1000, start + day, start + 3 * day, start + 7 * day, start + 20 * day]) trackAppDay(at);
  assert.deepEqual(sent, ['app_day0', 'app_day1', 'app_day2_6', 'app_day7', 'app_day8']);
});
