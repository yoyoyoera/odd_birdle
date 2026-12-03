import test from 'node:test';
import assert from 'node:assert/strict';
import { createRooms, lagWindowMs } from '../rooms.js';

class FakePeer {
  readyState = 1;
  sent = [];
  listeners = { message: [], close: [] };
  addEventListener(type, listener) { this.listeners[type].push(listener); }
  send(text) { this.sent.push(JSON.parse(text)); }
  close() {
    if (this.readyState !== 1) return;
    this.readyState = 3;
    for (const listener of this.listeners.close) listener();
  }
  say(message) { for (const listener of this.listeners.message) listener({ data: JSON.stringify(message) }); }
}

test('the server echoes a ping so a client can measure its round trip', () => {
  const rooms = createRooms(limit => limit - 1);
  const peer = new FakePeer();
  rooms.attach(peer);
  peer.say({ type: 'ping', t: 1234.5 });
  peer.say({ type: 'ping', t: 'soon' });
  peer.say({ type: 'ping' });
  assert.deepEqual(peer.sent, [{ type: 'pong', t: 1234.5 }]);
  peer.close();
});

test('the lag window covers a phone on mobile data (buffer up to 250ms plus the trip)', () => {
  assert.ok(lagWindowMs >= 500);
});

test('the room shares each player’s equipped sound with their opponent', t => {
  const rooms = createRooms(() => 0);
  const host = new FakePeer();
  const guest = new FakePeer();
  t.after(() => { host.close(); guest.close(); });
  rooms.attach(host);
  rooms.attach(guest);

  host.say({ type: 'look', background: 'vault', sound: 'sound-duck' });
  host.say({ type: 'create' });
  const { code } = host.sent.find(message => message.type === 'room');
  guest.say({ type: 'look', sound: 'sound-cat' });
  guest.say({ type: 'join', code });
  assert.deepEqual(host.sent.at(-1), { type: 'look', sound: 'sound-cat' });
  assert.deepEqual(guest.sent.at(-1), { type: 'look', background: 'vault', sound: 'sound-duck' });

  guest.sent.length = 0;
  host.say({ type: 'look', sound: 'eyes' });
  assert.deepEqual(guest.sent, []);
  host.say({ type: 'look', sound: 'standard-sound' });
  assert.deepEqual(guest.sent.at(-1), { type: 'look', background: 'vault', sound: null });
  guest.say({ type: 'look', background: 'weather' }); // An older app sends only its background.
  assert.deepEqual(host.sent.at(-1), { type: 'look', background: 'weather', sound: 'sound-cat' });
});

test('a HOT POTATO room plays with health, passes the racket skin on and is counted', t => {
  const rooms = createRooms(() => 0);
  const host = new FakePeer();
  const guest = new FakePeer();
  t.after(() => { host.close(); guest.close(); });
  rooms.attach(host, { appRoomModes: true });
  rooms.attach(guest, { appRoomModes: true });
  host.say({ type: 'look', racket: 'compass', colour: '#ecdcb8' });
  host.say({ type: 'create', roomMode: 'hot' });
  const made = host.sent.find(message => message.type === 'room');
  assert.equal(made.roomMode, 'hot');
  assert.deepEqual(rooms.status(), { connections: 2, waiting: 0, rooms: 1, playing: 0 });
  guest.say({ type: 'join', code: made.code });
  assert.ok(guest.sent.find(message => message.type === 'start').state.hot, 'health is in the view');
  assert.deepEqual(guest.sent.at(-1), { type: 'look', racket: 'compass', colour: '#ecdcb8' });
  assert.equal(rooms.status().playing, 1);
});
