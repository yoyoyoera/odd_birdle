// Which challenge is the daily one, for any date. Pure and import-free, because the Reddit app's server uses this same
// file to decide (the browser only displays): the server is the one that says what today's challenge is.
// Dates are UTC days written "YYYY-MM-DD"; the day changes at 00:00 UTC (09:00 in Korea).
export const epochDate = '2026-11-19'; // daily #1
export const challengeKeys = ['windy', 'sudden', 'smash', 'five', 'post', 'net', 'shrink', 'nowarning'];
export const challengeNames = { windy: 'Windy Day', sudden: 'Sudden Death', smash: 'Smash Fest', five: 'Five in a Row', post: 'The Post', net: 'Moving Net', shrink: 'Shrinking Bird', nowarning: 'No Warning' };
export const maxAttempts = key => key === 'sudden' ? 1 : 5;
// Sudden Death is one point and Five in a Row (0:4 down) is five straight; every other challenge is played to a target
// that changes with the day, from 5 to 10 (5 to 7 against the strongest CPU, which is hard enough). The CPU is level 2 to 4 (3 to 5 until 2026-12-08, kept as it was so past days do not change).
const cpuLevels = [2, 3, 4];
const firstEasierDate = '2026-12-09';
const oldCpuLevels = [3, 4, 5];
const fixedPoints = { sudden: 1, five: 5 };
// Starting 0:4 down is hard enough already: Five in a Row is always against a level 3 CPU.
const fixedLevels = { five: 3 };

const dayMs = 24 * 60 * 60 * 1000;
export const utcDate = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);
export const isDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value + 'T00:00:00Z'));
export const dayIndex = date => Math.round((Date.parse(date + 'T00:00:00Z') - Date.parse(epochDate + 'T00:00:00Z')) / dayMs);

function seededOrder(seed) {
  let state = (Math.imul(seed + 7919, 2654435761) >>> 0) || 1;
  const random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
  const order = [...challengeKeys];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

// Every challenge comes up once in each run of eight days, in an order that changes run to run, and the last one of a
// run never opens the next.
function keyForCycle(cycle, slot) {
  const order = seededOrder(cycle);
  if (cycle > 0 && order[0] === seededOrder(cycle - 1)[challengeKeys.length - 1]) order.push(order.shift());
  return order[slot];
}

export function dailyFor(date) {
  const index = dayIndex(date);
  const cycle = Math.floor(index / challengeKeys.length);
  const slot = ((index % challengeKeys.length) + challengeKeys.length) % challengeKeys.length;
  const key = keyForCycle(cycle, slot);
  // The CPU's level and the target change with the day too, so the same twist is not the same match twice.
  const levels = date < firstEasierDate ? oldCpuLevels : cpuLevels;
  const cpuLevel = fixedLevels[key] ?? levels[(Math.imul(index + 31, 2246822519) >>> 0) % levels.length];
  const roll = (Math.imul(index + 97, 3266489917) >>> 0) % 6; // 0..5
  const points = fixedPoints[key] ?? (cpuLevel === 5 ? 5 + (roll % 3) : 5 + roll);
  return { date, number: index + 1, key, cpuLevel, attempts: maxAttempts(key), points };
}

// Shortest time a real win of this challenge can take: the 3-2-1, then a second for every point after the first (the
// first can be won straight off the serve, about half a second after the countdown, as in Sudden Death). Kept low on
// purpose: a strong smasher on a windy day was refused at 3 seconds a point.
export const minimumSeconds = points => 3 + (points - 1);
