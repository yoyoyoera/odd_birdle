import { cleanEvent } from './event-schema.js';
import { closedPortal, portal, serverBase } from './portal.js';

// The phone app is closed to outside links but counts like the site does; a test build (`shopdemo`) never counts.
const silent = () => portal === 'app'
  ? /\bshopdemo\b/.test(document.documentElement.dataset.features ?? '')
  : closedPortal;

const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);

// Your own devices stay out of the numbers: open the game once with ?me=1 on each (?me=0 turns it off again).
// The choice lives only in that browser, and the tab title says when it is on.
const meKey = 'oddbirdle-me';
function readMe() {
  try {
    const setting = new URLSearchParams(location.search).get('me');
    if (setting === '1') localStorage.setItem(meKey, '1');
    else if (setting === '0') localStorage.removeItem(meKey);
    return localStorage.getItem(meKey) === '1';
  } catch {
    return false;
  }
}
export const mine = readMe();
if (mine) {
  try {
    document.title += ' (stats off)';
  } catch {
    // No page title to change (tests).
  }
}

// The player's own switch in the app (ACCOUNT › ANONYMOUS STATS).
export function statsOff() {
  try { return localStorage.getItem('oddbirdle-no-stats') === '1'; } catch { return false; }
}
export function setStatsOff(off) {
  try {
    if (off) localStorage.setItem('oddbirdle-no-stats', '1');
    else localStorage.removeItem('oddbirdle-no-stats');
  } catch { /* not kept */ }
}

// Fire-and-forget anonymous counts; failures never touch the game.
export function track(name, details = {}) {
  const event = cleanEvent({ name, ...details });
  // GamePix and Y8 builds make no connection but the match server, so nothing is counted there.
  if (!event || local || mine || silent() || statsOff()) return;
  try {
    const body = JSON.stringify(event);
    const endpoint = serverBase + 'event';
    if (!navigator.sendBeacon?.(endpoint, body)) {
      fetch(endpoint, { method: 'POST', body, keepalive: true }).catch(() => {});
    }
  } catch {
    // Ignore.
  }
}

const heartbeatMs = 60000;

// One anonymous ping per minute per visible tab: pings in a minute ~= people on the page.
export function startHeartbeat(currentMode) {
  const beat = () => {
    if (document.visibilityState === 'visible') track('heartbeat', { mode: currentMode() });
  };
  beat();
  return setInterval(beat, heartbeatMs);
}

// A single yes/no flag in this browser, no identifier, to see if people come back.
export function trackVisit() {
  let returning = 'no';
  try {
    if (localStorage.getItem('oddbirdle-visited')) returning = 'yes';
    else localStorage.setItem('oddbirdle-visited', '1');
  } catch {
    // Private mode or blocked storage: count as new.
  }
  track('page_view', { returning });
}

// The app, once per calendar day: which day since the first open this is (kept on the device only).
export function trackAppDay(now = Date.now()) {
  if (portal !== 'app') return;
  try {
    const today = Math.floor((now - new Date(now).getTimezoneOffset() * 60000) / 86400000);
    if (Number(localStorage.getItem('oddbirdle-last-day')) === today) return;
    const first = Number(localStorage.getItem('oddbirdle-first-day')) || today;
    localStorage.setItem('oddbirdle-first-day', String(first));
    localStorage.setItem('oddbirdle-last-day', String(today));
    const age = today - first;
    track(age <= 0 ? 'app_day0' : age === 1 ? 'app_day1' : age < 7 ? 'app_day2_6' : age === 7 ? 'app_day7' : 'app_day8');
  } catch {
    // Blocked storage: not counted.
  }
}
