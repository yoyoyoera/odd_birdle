import { createGame, step, threeTouchLimit } from './game.js';
import { hexColour, plainBackground, plainSound, racketById } from './rackets.js';
import { bombRallyRules, hotPotatoRules } from './stages.js';
import { codeFirstLetters, homeLobby } from './lobbies.js';

// Quick match: at most this many players wait at once.
const maxQueue = 200;

// How far back (ms) the server will look to judge a hit at the moment the hitter saw. It must cover
// the hitter's display delay (buffer up to 250ms) plus the time their input takes to arrive.
export const lagWindowMs = 500;

// A player who sends nothing for this long during a match has left (app in the background, tab hidden, phone locked): the
// opponent is told, and the room closes. Every live client sends something many times a second.
export const silentMs = 20000;

// Quick match only pairs players who are near each other, so the connection is good for both. The reach grows while
// someone waits (the search starts close and widens), up to a limit past which no match is made. Rooms made or joined with a
// code are not limited. Players whose place is unknown are matched with anyone, so a missing location never blocks play.
export const matchStartKm = 1500;
export const matchGrowthKmPerSecond = 150;
export const matchMaxKm = 5000;

// Great-circle distance in kilometres between two { lat, lon } points.
export function distanceKm(a, b) {
  const radians = degrees => degrees * Math.PI / 180;
  const dLat = radians(b.lat - a.lat);
  const dLon = radians(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function parseGeo(text) {
  const [lat, lon] = String(text ?? '').split(',').map(Number);
  return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : undefined;
}

// What one player may tell the other they have on: only things in the catalog; the plain ones are sent on as null.
function cleanLook(previous, message) {
  const next = { ...previous };
  for (const [key, plain] of [['background', plainBackground.id], ['sound', plainSound.id], ['racket', undefined]]) {
    const value = message[key];
    if (value === null || (typeof value === 'string' && racketById(value)?.kind === key)) next[key] = value === plain ? null : value;
  }
  if (message.colour === null || (typeof message.colour === 'string' && hexColour.test(message.colour))) next.colour = message.colour;
  return next;
}

export function createRooms(randomIndex, { silenceMs = silentMs, checkMs = 5000, matchCheckMs = 1000, region = homeLobby } = {}) {
  const rooms = new Map();
  const roomLifetime = 10 * 60 * 1000;
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  // The first letter tells which lobby made the code (see lobbies.js).
  const firstLetters = codeFirstLetters(region, alphabet);
  let previousTick = performance.now();
  let accumulator = 0;
  let snapshotTime = 0;
  let simulationTick = 0;

  const historyTicks = Math.ceil(lagWindowMs / (step * 1000)) + 2;
  const peers = new Set();
  // Per connection: an id and a way for the matchmaker to seat it in a room.
  const states = new Map();
  let nextPeerId = 0;
  const queue = [];
  let tickTimer;
  let expiryTimer;
  let silenceTimer;
  let matchTimer;

  function send(peer, message) {
    if (peer.readyState === 1 && (peer.bufferedAmount ?? 0) < 65536) {
      peer.send(JSON.stringify(message));
    }
  }

  function newCode() {
    let code;
    do {
      code = firstLetters[randomIndex(firstLetters.length)] +
        Array.from({ length: 5 }, () => alphabet[randomIndex(alphabet.length)]).join('');
    } while (rooms.has(code));
    return code;
  }

  // Ends: the first match puts each player on a random side, and every rematch swaps them, as players change
  // ends in badminton. Whoever is on the left serves first, so that alternates too.
  function chooseEnds(room) {
    if (room.round > 1 || randomIndex(2) === 1) {
      [room.left, room.right] = [room.right, room.left];
      states.get(room.left)?.seat(room, 'left');
      states.get(room.right)?.seat(room, 'right');
    }
  }

  function start(room) {
    room.round = (room.round ?? 0) + 1;
    chooseEnds(room);
    room.rematchReady = new Set();
    room.restartBarrier ??= [room.left, room.right].some(peer => {
      const state = states.get(peer);
      return state?.restartBarrier || state?.serverRestartBarrier;
    });
    room.game.restart(3);
    room.history = [];
    const state = room.game.view();
    const time = simulationTick * step * 1000;
    send(room.left, { type: 'start', side: 'left', code: room.code, round: room.round, time, state });
    send(room.right, { type: 'start', side: 'right', code: room.code, round: room.round, time, state });
    for (const [peer, opponent] of [[room.left, room.right], [room.right, room.left]]) {
      const look = states.get(opponent)?.look;
      if (look) send(peer, { type: 'look', ...look });
    }
  }

  const isOpen = peer => peer.readyState === 1;
  const newGame = (left, right, roomMode) => createGame({
    bombEffects: states.get(left)?.bombEffects === true && states.get(right)?.bombEffects === true,
    touchLimit: states.get(left)?.threeTouches && states.get(right)?.threeTouches ? threeTouchLimit : undefined,
    rules: roomMode === 'bomb' ? bombRallyRules : roomMode === 'hot' ? hotPotatoRules : undefined
  });

  function dequeue(peer) {
    const index = queue.indexOf(peer);
    if (index >= 0) queue.splice(index, 1);
  }

  // Players only wait while the game is on screen and they are playing (the
  // page sends unqueue when hidden or idle), so a match can start right away.
  function enqueue(peer) {
    const state = states.get(peer);
    if (!state || state.inRoom() || queue.includes(peer) || !isOpen(peer)) return;
    if (queue.length >= maxQueue) {
      send(peer, { type: 'queue_full' });
      return;
    }
    queue.push(peer);
    state.queuedAt = Date.now();
    // `located` says whether the server knows where this player is (it limits who they are matched with).
    send(peer, { type: 'queued', located: Boolean(state.geo) });
    pairQueue();
  }

  // How far apart two waiting players may be: the longer one of them has waited, the wider.
  function reachKm(a, b) {
    const waited = (Date.now() - Math.min(states.get(a).queuedAt, states.get(b).queuedAt)) / 1000;
    return Math.min(matchMaxKm, matchStartKm + matchGrowthKmPerSecond * waited);
  }

  function near(a, b) {
    const first = states.get(a)?.geo;
    const second = states.get(b)?.geo;
    return !first || !second || distanceKm(first, second) <= reachKm(a, b);
  }

  // Seats the oldest waiting players with the nearest partner within reach; the rest keep waiting.
  function pairQueue() {
    for (let i = 0; i < queue.length; i++) {
      const left = queue[i];
      if (!isOpen(left)) continue;
      let best = -1;
      let bestDistance = Infinity;
      for (let j = i + 1; j < queue.length; j++) {
        const right = queue[j];
        if (!isOpen(right) || !near(left, right)) continue;
        const a = states.get(left)?.geo;
        const b = states.get(right)?.geo;
        const distance = a && b ? distanceKm(a, b) : 0;
        if (distance < bestDistance) { best = j; bestDistance = distance; }
      }
      if (best < 0) continue;
      const right = queue[best];
      queue.splice(best, 1);
      queue.splice(i, 1);
      i--;
      const room = { code: newCode(), left, right, expiresAt: Date.now() + roomLifetime, game: newGame(left, right), quick: true };
      rooms.set(room.code, room);
      states.get(left).seat(room, 'left');
      states.get(right).seat(room, 'right');
      start(room);
    }
  }

  function frameAt(room, seenTime) {
    const now = simulationTick * step * 1000;
    if (!Number.isFinite(seenTime) || seenTime > now || now - seenTime > lagWindowMs) return undefined;
    const index = room.history.findLastIndex(entry => entry.time <= seenTime);
    if (index < 0) return undefined;
    const before = room.history[index];
    const after = room.history[index + 1];
    const frame = before.frame;
    const next = after?.frame;
    if (!frame) return undefined;
    if (!next || frame.flight !== next.flight || frame.size !== next.size ||
        frame.canHit !== next.canHit) return { ...frame, time: before.time, age: (now - before.time) / 1000 };
    const fraction = (seenTime - before.time) / (after.time - before.time);
    return {
      ...frame,
      time: seenTime,
      age: (now - seenTime) / 1000,
      x: frame.x + (next.x - frame.x) * fraction,
      y: frame.y + (next.y - frame.y) * fraction,
      angle: frame.angle + (next.angle - frame.angle) * fraction
    };
  }

  function closeRoom(room, departing) {
    rooms.delete(room.code);
    for (const peer of [room.left, room.right]) {
      if (!peer || peer === departing) continue;
      send(peer, departing ? { type: 'left' } : { type: 'error', message: 'Room code expired.' });
      peer.close();
    }
  }

  function attach(peer, { restartBarrier = false, bombEffects = false, appRoomModes = false, geo } = {}) {
    peers.add(peer);
    startTimers();
    let room;
    let side;
    states.set(peer, {
      id: ++nextPeerId,
      bombEffects,
      geo,
      lastSeen: Date.now(),
      queuedAt: 0,
      // Set by the server from a trusted request Origin, not by the client protocol.
      // This covers already-submitted portal builds which know only { type: 'restart' }.
      serverRestartBarrier: restartBarrier,
      inRoom: () => Boolean(room),
      seat(next, nextSide) {
        room = next;
        side = nextSide;
      }
    });
    let windowStart = performance.now();
    let messages = 0;
    peer.addEventListener('close', () => {
      dequeue(peer);
      states.delete(peer);
      peers.delete(peer);
      if (room && rooms.get(room.code) === room) closeRoom(room, peer);
      if (!peers.size) stopTimers();
    });
    peer.addEventListener('message', ({ data: raw }) => {
      if (typeof raw !== 'string' || raw.length > 512) return;
      const now = performance.now();
      if (now - windowStart >= 1000) {
        windowStart = now;
        messages = 0;
      }
      if (++messages > 320) {
        peer.close(1008);
        return;
      }
      let message;
      try {
        message = JSON.parse(raw);
      } catch {
        return;
      }
      if (!message || typeof message !== 'object') return;
      const known = states.get(peer);
      if (known) known.lastSeen = Date.now();

      // Lets a client measure its round trip (shown by ?debug=net).
      if (message.type === 'ping') {
        if (Number.isFinite(message.t)) send(peer, { type: 'pong', t: message.t });
        return;
      }

      // Cosmetics only: what this player has on, kept and passed to the other player (nothing about play).
      if (message.type === 'look') {
        const state = states.get(peer);
        if (!state) return;
        const previous = state.look ?? {};
        const next = cleanLook(previous, message);
        if (['background', 'sound', 'racket', 'colour'].every(key => next[key] === previous[key])) return;
        state.look = next;
        if (room?.game) send(peer === room.left ? room.right : room.left, { type: 'look', ...next });
        return;
      }

      if (!room && ['create', 'join', 'queue'].includes(message.type)) {
        const state = states.get(peer);
        state.restartBarrier = message.restartBarrier === true;
        state.threeTouches = message.touchLimit === threeTouchLimit;
      }

      if (room?.game) {
        const previousStrike = room.game.view().strike?.flight;
        if (message.type === 'restart' && room.game.view().phase === 'finished') {
          // GD players click Replay and finish their own ad before saying they are ready.
          // Legacy rooms keep their existing one-click restart behavior.
          if (message.round !== undefined && message.round !== room.round) return;
          if (states.get(peer).restartBarrier && message.round !== room.round) return;
          if (room.restartBarrier) {
            room.rematchReady.add(side);
            if (room.rematchReady.size === 2) start(room);
            else for (const [member, memberSide] of [[room.left, 'left'], [room.right, 'right']]) {
              send(member, { type: 'rematch_wait', round: room.round, ready: room.rematchReady.has(memberSide) });
            }
          } else start(room);
        }
        if (message.type === 'racket') {
          const input = message.input;
          if (input === null || (input && [input.x, input.y, input.time].every(Number.isFinite))) {
            room.game.moveRacket(side, input, frameAt(room, message.seenTime), time => frameAt(room, time));
          }
        }
        if (message.type === 'hold') {
          // The sampler lets the game sweep the shuttle's path since this racket's last check, not just one pose.
          room.game.holdRacket(side, frameAt(room, message.seenTime), message.time, time => frameAt(room, time));
        }
        const state = room.game.view();
        if (state.strike && state.strike.flight !== previousStrike) {
          const update = { type: 'state', time: simulationTick * step * 1000, state };
          send(room.left, update);
          send(room.right, update);
        }
        return;
      }
      if (room) return;

      if (message.type === 'queue') {
        enqueue(peer);
        return;
      }
      if (message.type === 'unqueue') {
        dequeue(peer);
        return;
      }
      // Making or joining a room by code leaves the quick-match queue.
      if (message.type === 'create' || message.type === 'join') dequeue(peer);

      if (message.type === 'create') {
        if (['bomb', 'hot'].includes(message.roomMode) && !appRoomModes) {
          send(peer, { type: 'error', message: 'This room mode is available on the app.' });
          return;
        }
        const code = newCode();
        const roomMode = ['bomb', 'hot'].includes(message.roomMode) ? message.roomMode : undefined;
        room = { code, left: peer, expiresAt: Date.now() + roomLifetime, roomMode };
        side = 'left';
        rooms.set(code, room);
        send(peer, { type: 'room', code, ...(roomMode && { roomMode }) });
      } else if (message.type === 'join') {
        const target = rooms.get(message.code);
        if (target?.right) {
          send(peer, { type: 'error', message: 'Room is full.' });
          return;
        }
        if (!target || target.expiresAt <= Date.now() || target.left.readyState !== 1) {
          send(peer, { type: 'error', message: 'Room not found.' });
          return;
        }
        room = target;
        side = 'right';
        room.right = peer;
        room.game = newGame(room.left, room.right, room.roomMode);
        start(room);
      }
    });
  }

  function tick() {
    const now = performance.now();
    const elapsed = Math.min((now - previousTick) / 1000, 0.1);
    previousTick = now;
    accumulator += elapsed;
    snapshotTime += elapsed;
    while (accumulator >= step) {
      simulationTick++;
      for (const room of rooms.values()) {
        if (!room.game) continue;
        room.game.simulate(step);
        room.history.push({ time: simulationTick * step * 1000, frame: room.game.contactFrame() });
        if (room.history.length > historyTicks) room.history.shift();
      }
      accumulator -= step;
    }
    if (snapshotTime >= 1 / 60) {
      snapshotTime %= 1 / 60;
      for (const room of rooms.values()) {
        if (!room.game) continue;
        const message = { type: 'state', time: simulationTick * step * 1000, state: room.game.view() };
        send(room.left, message);
        send(room.right, message);
      }
    }
  }


  function startTimers() {
    if (tickTimer) return;
    previousTick = performance.now();
    accumulator = 0;
    snapshotTime = 0;
    tickTimer = setInterval(tick, 8);
    expiryTimer = setInterval(() => {
      const now = Date.now();
      for (const room of rooms.values()) {
        if (!room.game && room.expiresAt <= now) closeRoom(room);
      }
    }, 30000);
    silenceTimer = setInterval(checkSilence, checkMs);
    matchTimer = setInterval(pairQueue, matchCheckMs);
  }

  // A player gone silent in a running match has left: the other is told, and both connections are closed.
  function checkSilence() {
    const now = Date.now();
    for (const room of [...rooms.values()]) {
      if (!room.game || !room.left || !room.right || room.game.view().phase === 'finished') continue;
      for (const peer of [room.left, room.right]) {
        const state = states.get(peer);
        if (!state || now - state.lastSeen <= silenceMs) continue;
        send(peer, { type: 'error', message: 'You were away too long.' });
        closeRoom(room, peer);
        peer.close();
        break;
      }
    }
  }

  function stopTimers() {
    clearInterval(tickTimer);
    clearInterval(expiryTimer);
    clearInterval(silenceTimer);
    clearInterval(matchTimer);
    silenceTimer = matchTimer = undefined;
    tickTimer = undefined;
    expiryTimer = undefined;
  }

  // Counts only (no names, no places): checked before the server is updated.
  function status() {
    const playing = [...rooms.values()].filter(room => room.game && room.game.view().phase !== 'finished').length;
    return { connections: peers.size, waiting: queue.length, rooms: rooms.size, playing };
  }

  return { attach, status, has: code => rooms.has(code), get size() { return peers.size; } };
}
