// Which match-server lobby a player joins. Every lobby is one Durable Object, and a Durable Object runs in one place, so a
// single lobby makes everyone far from it pay the trip there and back on every update (in December 2026 a fifth of online
// matches measured a ping over 200 ms). Players are sent to a lobby near them instead. Quick match only pairs players within a
// few thousand kilometres anyway, so each region keeps its own queue without losing matches.
//
// 'home' is the original lobby (it already sits near East Asia, where most players are) and keeps everyone the other regions
// do not claim, players whose place is unknown included. Only the server picks a lobby, so app builds already in the stores
// gain from this without an update.

export const homeLobby = 'home';

// Region → where Cloudflare should place its lobby the first time it is created (a hint, kept for the object's lifetime).
export const lobbyHints = { na: 'enam', sa: 'sam', eu: 'weur', oc: 'oc' };
export const regions = [homeLobby, ...Object.keys(lobbyHints)];

// A room code made in a regional lobby starts with that region's letter, so a friend joining from another region can be passed
// to the right lobby. The home lobby never starts a code with one of these letters.
export const codeLetters = { na: 'N', sa: 'S', eu: 'E', oc: 'A' };
const regionOfLetter = Object.fromEntries(Object.entries(codeLetters).map(([region, letter]) => [letter, region]));

// The region a place belongs to, from rough boxes on the map (the edges only decide which nearby server is used).
export function regionFor(geo) {
  if (!geo || !Number.isFinite(geo.lat) || !Number.isFinite(geo.lon)) return homeLobby;
  const { lat, lon } = geo;
  // The Americas: north of Panama is North America (Mexico and the Caribbean included), south of it South America.
  if (lon < -30) return lat >= 10 ? 'na' : 'sa';
  // Europe, Africa and the Middle East up to Iran share the western European lobby.
  if (lon < 45 || (lon < 60 && lat > 12)) return 'eu';
  // Australia and New Zealand (Indonesia and the islands north of them stay with Asia).
  if (lat < -10 && lon > 110) return 'oc';
  return homeLobby;
}

// The lobby a room code was made in.
export function regionOfCode(code) {
  return typeof code === 'string' && regionOfLetter[code[0]] || homeLobby;
}

// First letters a lobby may use for its codes, out of the room-code alphabet.
export function codeFirstLetters(region, alphabet) {
  if (codeLetters[region]) return codeLetters[region];
  const taken = new Set(Object.values(codeLetters));
  return [...alphabet].filter(letter => !taken.has(letter)).join('');
}

// Wraps a new connection so the lobby can see what it asks for before seating it. Messages wait until the first create / join /
// queue request; `decide(request)` then answers 'here' (seat it in this lobby: the waiting messages are replayed to the room
// code's own listeners) or a region (pass the whole connection to that lobby, waiting messages first). Returns the stand-in
// socket the room code attaches to.
// A connection that never asks for anything within `waitMs` is closed.
export function holdUntilRequest(socket, decide, { seatHere, passOn, waitMs = 30000, later = setTimeout, cancel = clearTimeout }) {
  const listeners = { message: [], close: [], error: [] };
  const waiting = [];
  let settled = false;
  const standIn = {
    get readyState() { return socket.readyState; },
    get bufferedAmount() { return socket.bufferedAmount; },
    send: data => socket.send(data),
    close: (...args) => socket.close(...args),
    addEventListener(type, listener) { (listeners[type] ??= []).push(listener); }
  };
  const emit = (type, event) => { for (const listener of listeners[type] ?? []) listener(event); };
  const timer = later(() => { if (!settled) socket.close(1000); }, waitMs);
  socket.addEventListener('message', event => {
    if (settled) {
      emit('message', event);
      return;
    }
    waiting.push(event);
    let message;
    try {
      message = JSON.parse(event.data);
    } catch {
      message = undefined;
    }
    if (!['create', 'join', 'queue'].includes(message?.type)) return;
    settled = true;
    cancel(timer);
    const target = decide(message);
    if (target === 'here') {
      seatHere(standIn);
      for (const held of waiting.splice(0)) emit('message', held);
    } else {
      passOn(target, waiting.splice(0));
    }
  });
  socket.addEventListener('close', event => {
    cancel(timer);
    emit('close', event);
  });
  socket.addEventListener('error', event => emit('error', event));
  return standIn;
}
