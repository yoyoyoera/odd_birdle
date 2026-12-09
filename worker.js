import { DurableObject } from 'cloudflare:workers';
import { createRooms, parseGeo } from './rooms.js';
import { originSource, requiresRematchReady } from './origins.js';
import { holdUntilRequest, homeLobby, lobbyHints, regionFor, regionOfCode, regions } from './lobbies.js';

// A running Durable Object keeps the code it started with while anyone is connected, so a change that must reach everyone at
// once moves the lobbies to new names (rooms only live for one visit anyway).
const homeName = 'lobby-2';

// The lobby of a region. A regional lobby is always asked for with its location hint, so wherever it is first reached from
// (a /status check from Korea, say) it is still created in its own region.
function lobby(env, region) {
  if (region === homeLobby || !lobbyHints[region]) return env.ROOMS.getByName(homeName);
  return env.ROOMS.get(env.ROOMS.idFromName('lobby-' + region), { locationHint: lobbyHints[region] });
}

// Where the player is: set by the site's /play function from Cloudflare's own view of the request (never by the client).
const geoOf = request => parseGeo(request.headers.get('x-geo')) ??
  (request.cf?.latitude && request.cf?.longitude ? parseGeo(request.cf.latitude + ',' + request.cf.longitude) : undefined);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // How many people are connected and playing right now (counts only, all lobbies together), to look at before a deploy.
    if (url.pathname === '/status' && request.method === 'GET') {
      const each = await Promise.all(regions.map(async region => {
        try {
          const ask = new Request(new URL('/status', url), { headers: { 'x-lobby': region } });
          return await (await lobby(env, region).fetch(ask)).json();
        } catch {
          return {};
        }
      }));
      const total = {};
      for (const counts of each) for (const [key, value] of Object.entries(counts)) {
        if (Number.isFinite(value)) total[key] = (total[key] ?? 0) + value;
      }
      // Counts per lobby too, to see where players connect from (regions only, nothing about anyone).
      total.lobbies = Object.fromEntries(regions.map((region, index) => [region, each[index]]));
      return Response.json(total, { headers: { 'cache-control': 'no-store' } });
    }
    if (url.pathname !== '/play' || request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('Not found', { status: 404 });
    }
    const origin = request.headers.get('Origin');
    if (origin !== url.origin && !originSource(origin)) {
      // Shows up in `wrangler tail` / dashboard logs, to find a portal's real origin.
      console.log('rejected websocket origin', origin);
      return new Response('Not found', { status: 404 });
    }
    const region = regionFor(geoOf(request));
    const forwarded = new Request(request);
    forwarded.headers.set('x-lobby', region);
    forwarded.headers.delete('x-relayed');
    return lobby(env, region).fetch(forwarded);
  }
};

export class RoomHub extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.env = env;
    this.region = undefined;
    this.rooms = undefined;
  }

  // The lobby learns its region from the first connection the worker sends it (the worker always says which lobby it chose).
  roomsFor(region) {
    if (!this.rooms) {
      this.region = regions.includes(region) ? region : homeLobby;
      this.rooms = createRooms(limit => crypto.getRandomValues(new Uint32Array(1))[0] % limit, { region: this.region });
    }
    return this.rooms;
  }

  fetch(request) {
    const rooms = this.roomsFor(request.headers.get('x-lobby') ?? homeLobby);
    if (new URL(request.url).pathname === '/status') return Response.json(rooms.status(), { headers: { 'cache-control': 'no-store' } });
    if (rooms.size >= 256) return new Response('Lobby full', { status: 503 });
    const pair = new WebSocketPair();
    const client = pair[1];
    client.accept();
    const origin = request.headers.get('Origin');
    const options = {
      restartBarrier: requiresRematchReady(origin),
      appRoomModes: originSource(origin) === 'app',
      geo: geoOf(request),
      bombEffects: originSource(origin) === 'site' && new URL(request.url).searchParams.get('bomb') === '1'
    };
    // A connection passed on from another lobby is seated here whatever it asks (so it can never bounce back and forth).
    const relayed = request.headers.get('x-relayed') === '1';
    holdUntilRequest(client, message => {
      if (relayed || message.type !== 'join' || rooms.has(message.code)) return 'here';
      const home = regionOfCode(message.code);
      return home === this.region ? 'here' : home;
    }, {
      seatHere: standIn => rooms.attach(standIn, options),
      passOn: (region, waiting) => this.passOn(request, client, region, waiting)
    });
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  // A friend joining a room code from another region: this lobby keeps the player's connection and carries every message to
  // and from the room's own lobby (one extra hop inside Cloudflare, only for this rare case).
  async passOn(request, client, region, waiting) {
    // Whatever the player sends while the other lobby answers waits here, in order.
    const pending = waiting.map(event => event.data);
    let remote;
    client.addEventListener('message', event => {
      if (remote) {
        if (remote.readyState === 1) remote.send(event.data);
      } else pending.push(event.data);
    });
    const headers = new Headers(request.headers);
    headers.set('x-lobby', region);
    headers.set('x-relayed', '1');
    try {
      const answer = await lobby(this.env, region).fetch(new Request(request.url, { headers }));
      const socket = answer.webSocket;
      if (!socket) throw new Error('no socket');
      socket.accept();
      for (const data of pending.splice(0)) socket.send(data);
      remote = socket;
    } catch {
      if (client.readyState === 1) {
        client.send(JSON.stringify({ type: 'error', message: 'Room not found.' }));
        client.close(1011);
      }
      return;
    }
    remote.addEventListener('message', event => { if (client.readyState === 1) client.send(event.data); });
    const closeBoth = () => {
      for (const socket of [client, remote]) if (socket.readyState === 1) socket.close(1000);
    };
    // The player may have left while the other lobby answered.
    if (client.readyState !== 1) closeBoth();
    client.addEventListener('close', closeBoth);
    remote.addEventListener('close', closeBoth);
    client.addEventListener('error', closeBoth);
    remote.addEventListener('error', closeBoth);
  }
}
