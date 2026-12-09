import test from 'node:test';
import assert from 'node:assert/strict';
import { codeFirstLetters, codeLetters, holdUntilRequest, homeLobby, regionFor, regionOfCode } from '../lobbies.js';
import { createRooms } from '../rooms.js';

const places = {
  seoul: [37.57, 126.98], tokyo: [35.68, 139.69], taipei: [25.03, 121.57], singapore: [1.35, 103.82], mumbai: [19.08, 72.88],
  jakarta: [-6.2, 106.85], losAngeles: [34.05, -118.24], newYork: [40.71, -74.0], mexicoCity: [19.43, -99.13],
  saoPaulo: [-23.55, -46.63], bogota: [4.71, -74.07], london: [51.51, -0.13], berlin: [52.52, 13.4], moscow: [55.76, 37.62],
  istanbul: [41.01, 28.98], riyadh: [24.71, 46.68], cairo: [30.04, 31.24], lagos: [6.52, 3.38], sydney: [-33.87, 151.21],
  auckland: [-36.85, 174.76], honolulu: [21.31, -157.86]
};
const at = name => ({ lat: places[name][0], lon: places[name][1] });

test('players go to the lobby of their region; East Asia and unknown places stay in the original lobby', () => {
  for (const name of ['seoul', 'tokyo', 'taipei', 'singapore', 'mumbai', 'jakarta']) assert.equal(regionFor(at(name)), homeLobby, name);
  for (const name of ['losAngeles', 'newYork', 'mexicoCity', 'honolulu']) assert.equal(regionFor(at(name)), 'na', name);
  for (const name of ['saoPaulo', 'bogota']) assert.equal(regionFor(at(name)), 'sa', name);
  for (const name of ['london', 'berlin', 'moscow', 'istanbul', 'riyadh', 'cairo', 'lagos']) assert.equal(regionFor(at(name)), 'eu', name);
  for (const name of ['sydney', 'auckland']) assert.equal(regionFor(at(name)), 'oc', name);
  assert.equal(regionFor(undefined), homeLobby);
  assert.equal(regionFor({ lat: NaN, lon: 3 }), homeLobby);
});

test('a room code tells which lobby made it', () => {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const homeLetters = codeFirstLetters(homeLobby, alphabet);
  for (const letter of Object.values(codeLetters)) assert.ok(!homeLetters.includes(letter), letter);
  for (const [region, letter] of Object.entries(codeLetters)) {
    assert.equal(codeFirstLetters(region, alphabet), letter);
    assert.equal(regionOfCode(letter + 'BCDEF'), region);
  }
  assert.equal(regionOfCode('BCDEFG'), homeLobby);
  assert.equal(regionOfCode(undefined), homeLobby);
});

class FakeSocket {
  readyState = 1;
  sent = [];
  listeners = { message: [], close: [], error: [] };
  addEventListener(type, listener) { this.listeners[type].push(listener); }
  send(text) { this.sent.push(JSON.parse(text)); }
  close() {
    if (this.readyState !== 1) return;
    this.readyState = 3;
    for (const listener of this.listeners.close) listener({});
  }
  say(message) { for (const listener of this.listeners.message) listener({ data: JSON.stringify(message) }); }
}

const noTimer = { later: () => 0, cancel: () => {} };

test('room codes made in a regional lobby start with its letter, and the home lobby never uses those letters', () => {
  for (const region of [homeLobby, 'na', 'eu']) {
    let n = 0;
    const rooms = createRooms(limit => (n++ * 7 + 3) % limit, { region });
    const sockets = [];
    for (let i = 0; i < 12; i++) {
      const socket = new FakeSocket();
      sockets.push(socket);
      rooms.attach(socket);
      socket.say({ type: 'create' });
      const code = socket.sent.find(message => message.type === 'room').code;
      assert.equal(regionOfCode(code), region, code);
      assert.ok(rooms.has(code));
    }
    // Everyone leaves, so the lobby's timers stop.
    for (const socket of sockets) socket.close();
  }
});

test('a connection waits until it asks for something, then is seated here with every message in order', () => {
  const socket = new FakeSocket();
  const seen = [];
  let seated;
  holdUntilRequest(socket, () => 'here', {
    ...noTimer,
    seatHere: standIn => {
      seated = standIn;
      standIn.addEventListener('message', ({ data }) => seen.push(JSON.parse(data).type));
    },
    passOn: () => assert.fail('not passed on')
  });
  socket.say({ type: 'look', background: 'stadium' });
  assert.equal(seated, undefined, 'nothing seated before a request');
  socket.say({ type: 'queue' });
  socket.say({ type: 'racket' });
  assert.deepEqual(seen, ['look', 'queue', 'racket']);
  seated.send(JSON.stringify({ type: 'queued' }));
  assert.deepEqual(socket.sent, [{ type: 'queued' }]);
  assert.equal(seated.readyState, 1);
});

test('a join for another region is passed on with the messages that came before it', () => {
  const socket = new FakeSocket();
  let passed;
  holdUntilRequest(socket, message => regionOfCode(message.code), {
    ...noTimer,
    seatHere: () => assert.fail('not seated here'),
    passOn: (region, waiting) => { passed = { region, types: waiting.map(event => JSON.parse(event.data).type) }; }
  });
  socket.say({ type: 'look' });
  socket.say({ type: 'join', code: 'NABCDE' });
  assert.deepEqual(passed, { region: 'na', types: ['look', 'join'] });
});

test('a connection that never asks for anything is closed after a while', () => {
  const socket = new FakeSocket();
  let fire;
  holdUntilRequest(socket, () => 'here', { later: callback => { fire = callback; return 1; }, cancel: () => {}, seatHere: () => {}, passOn: () => {} });
  socket.say({ type: 'look' });
  fire();
  assert.equal(socket.readyState, 3);
});
