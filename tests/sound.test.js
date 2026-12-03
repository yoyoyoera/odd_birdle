import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderEffects, sampleRate } from '../sound-synth.js';
import { createCueTracker } from '../sound-cues.js';
import { catalog } from '../rackets.js';
import { matchSoundSample, soundSkinCue, soundSkinPreview, soundSkinSamples } from '../sound-skins.js';

test('every sound renders finite, audible and not clipping wildly', () => {
  for (const [name, [samples, gain]] of Object.entries(renderEffects())) {
    assert.ok(samples.length > sampleRate * 0.04, `${name} too short`);
    let peak = 0;
    for (const value of samples) {
      assert.ok(Number.isFinite(value), `${name} has a bad sample`);
      peak = Math.max(peak, Math.abs(value));
    }
    assert.ok(peak > 0.05 && peak * gain < 4, `${name} peak ${peak}`);
  }
});

test('every paid sound has offline audio files and a shop preview', () => {
  const paid = catalog.filter(item => item.kind === 'sound' && item.price > 0);
  assert.equal(paid.length, 9);
  for (const { id } of paid) {
    const names = soundSkinSamples(id);
    assert.ok(names.length);
    for (const name of names) {
      const wav = readFileSync(new URL(`../mobile-app/sound-skins/${name}.wav`, import.meta.url));
      assert.equal(wav.toString('ascii', 8, 12), 'WAVE');
      assert.ok(wav.length > 2000);
    }
    for (const { cue, sample } of soundSkinPreview(id)) {
      assert.equal(cue, 'hit');
      assert.ok(names.includes(sample));
    }
    assert.equal(soundSkinCue(id, 'hit', { shuttle: { size: 21, vx: 1400, vy: 300 } }),
      soundSkinCue(id, 'hit', { shuttle: { size: 21, vx: 150, vy: -50 } }), `${id} should sound the same on a smash`);
    for (const cue of ['pointWon', 'pointLost', 'win', 'lose']) {
      assert.equal(soundSkinCue(id, cue), undefined, `${id} should use the standard ${cue} cue`);
    }
  }
  assert.equal(soundSkinCue('sound-drums', 'hit', { side: 'right' }), 'drum-high');
  assert.equal(soundSkinCue('sound-glass', 'hit', { shuttle: { size: 34 } }), 'glass-large');
  assert.equal(soundSkinCue('sound-cat', 'tick'), undefined);
});

test('the xylophone starts on C again when a new rally starts', () => {
  const tracker = createCueTracker();
  const live = { phase: 'live', flash: 0, score: { left: 0, right: 0 } };
  for (let i = 0; i < 3; i++) {
    tracker.cues(live, i * 300);
    const [cue] = tracker.cues({ ...live, flash: .22 }, i * 300 + 16);
    assert.equal(soundSkinCue('sound-xylophone', cue, { hit: tracker.hitIndex }), `xylo-${[72, 74, 76][i]}`);
  }
  const next = { ...live, score: { left: 1, right: 0 } };
  tracker.cues(next, 1400);
  const [cue] = tracker.cues({ ...next, flash: .22 }, 1500);
  assert.equal(soundSkinCue('sound-xylophone', cue, { hit: tracker.hitIndex }), 'xylo-72');
});

test('each online player hears the sound equipped by the racket that hit', () => {
  const tracker = createCueTracker();
  const live = { phase: 'live', flash: 0, score: { left: 0, right: 0 } };
  const left = { localSide: 'left', ownSound: 'sound-xylophone', opponentSound: 'sound-cat' };
  const right = { localSide: 'right', ownSound: 'sound-cat', opponentSound: 'sound-xylophone' };
  const sample = (cue, player) => matchSoundSample(cue, {
    ...player, hitter: tracker.hitter, hit: tracker.hitIndex
  });
  const tap = (hitter, now) => {
    tracker.cues(live, now - 10);
    const [cue] = tracker.cues({ ...live, flash: .22, shuttle: { touchesBy: hitter } }, now);
    return cue;
  };

  const first = tap('left', 30);
  assert.equal(sample(first, left), 'xylo-72');
  assert.equal(sample(first, right), 'xylo-72');
  assert.equal(tap('left', 60), undefined); // The server confirming the predicted hit.
  const reply = tap('right', 110);
  assert.equal(sample(reply, left), 'cat-hit');
  assert.equal(sample(reply, right), 'cat-hit');
  assert.equal(sample(reply, { ...left, opponentSound: undefined }), undefined);
  assert.equal(sample(tap('left', 400), left), 'xylo-74');

  tracker.cues(live, 600);
  const [cue] = tracker.cues({ ...live, flash: .22, lastPlayer: 'leftB', shuttle: { touchesBy: 'left' } }, 620);
  assert.equal(cue, 'hit');
  assert.equal(sample(cue, left), undefined); // A CPU partner on the same side.

  const [point] = tracker.cues({ ...live, score: { left: 0, right: 1 } }, 700);
  assert.equal(point, 'pointLost');
  assert.equal(matchSoundSample(point, { ...left, ownSound: 'sound-coins', opponentSound: 'sound-arcade', hitter: 'right' }), undefined);
});

test('screen changes become sound cues once each', () => {
  const tracker = createCueTracker();
  const live = { phase: 'live', flash: 0, eventText: '' };
  assert.deepEqual(tracker.cues(live, 0), []);
  assert.deepEqual(tracker.cues({ ...live, flash: 0.22 }, 16), ['hit']);
  // The server's copy of a predicted hit arrives a moment later: still one hit.
  assert.deepEqual(tracker.cues({ ...live, flash: 0 }, 32), []);
  assert.deepEqual(tracker.cues({ ...live, flash: 0.22 }, 60), []);
  assert.deepEqual(tracker.cues({ ...live, eventText: '3' }, 400), ['tick']);
  assert.deepEqual(tracker.cues({ ...live, eventText: '3' }, 416), []);
  assert.deepEqual(tracker.cues({ ...live, eventText: '2' }, 1400), ['tick']);
  assert.deepEqual(tracker.cues({ ...live, eventText: 'GUST →' }, 3400), ['gust']);
  assert.deepEqual(tracker.cues({ ...live, eventText: 'LOW NET' }, 3600), ['netDown']);
  assert.deepEqual(tracker.cues({ ...live, eventText: 'LOL' }, 3800), ['wah']);
  assert.deepEqual(tracker.cues({ ...live, eventText: 'out' }, 4000), []);
  // Points: a different sound for each side; a taunt can come with the point.
  const scored = (left, right, eventText = '') => ({ ...live, eventText, score: { left, right } });
  tracker.cues(scored(0, 0), 4100);
  assert.deepEqual(tracker.cues(scored(1, 0), 4200), ['pointWon']);
  assert.deepEqual(tracker.cues(scored(1, 1, 'Oops!'), 4300), ['wah', 'pointLost']);
  assert.deepEqual(tracker.cues(scored(1, 1), 4400), []);
  assert.deepEqual(tracker.cues(scored(1, 2), 4500, 'right'), ['pointWon']);
  assert.deepEqual(tracker.cues({ phase: 'finished', winner: 'right', flash: 0, eventText: '' }, 5000, 'right'), ['win']);
  tracker.reset();
  tracker.cues(live, 6000);
  assert.deepEqual(tracker.cues({ phase: 'finished', winner: 'right', flash: 0, eventText: '' }, 6016, 'left'), ['lose']);
});

test('same-device players get the same point and victory sounds on either side', () => {
  const tracker = createCueTracker();
  const live = { phase: 'live', score: { left: 0, right: 0 } };
  for (const side of ['left', 'right']) {
    tracker.reset();
    tracker.cues(live, 0, 'left', true);
    const scored = { ...live, score: { ...live.score, [side]: 1 } };
    assert.deepEqual(tracker.cues(scored, 16, 'left', true), ['pointWon']);
    const won = { phase: 'finished', winner: side, score: { ...scored.score, [side]: 2 } };
    assert.deepEqual(tracker.cues(won, 32, 'left', true), ['win']);
    assert.deepEqual(tracker.cues(won, 48, 'left', true), []);
  }
});

test('the new effects have their own sounds', () => {
  const tracker = createCueTracker();
  const live = { phase: 'live', flash: 0, eventText: '' };
  tracker.cues(live, 0);
  // Both start with the inflating sound; the deep doong is for hitting the balloon.
  assert.deepEqual(tracker.cues({ ...live, eventText: 'BALLOON' }, 100), ['balloon']);
  assert.deepEqual(tracker.cues({ ...live, eventText: 'TRAMPOLINE' }, 200), ['balloon']);
  assert.deepEqual(tracker.cues({ ...live, effect: 'balloon', flash: 0.22 }, 250), ['doong']);
  assert.deepEqual(tracker.cues({ ...live, effect: 'balloon', flash: 0 }, 270), []);
  assert.deepEqual(tracker.cues({ ...live, flash: 0.22 }, 450), ['hit']);
  tracker.cues({ ...live, flash: 0 }, 455);
  assert.deepEqual(tracker.cues({ ...live, eventText: 'BUMPER' }, 300), ['bumperIn']);
  assert.deepEqual(tracker.cues({ ...live, eventText: 'DECOY' }, 400), ['decoyIn']);
  // The post rings at each bounce, once.
  assert.deepEqual(tracker.cues({ ...live, bumper: { ring: 1 } }, 500), ['bumper']);
  assert.deepEqual(tracker.cues({ ...live, bumper: { ring: 0.8 } }, 516), []);
  assert.deepEqual(tracker.cues({ ...live, bumper: { ring: 0 } }, 600), []);
  assert.deepEqual(tracker.cues({ ...live, bumper: { ring: 1 } }, 700), ['bumper']);
  // A burst of a fake: once, even though it stays in the view for a while.
  assert.deepEqual(tracker.cues({ ...live, pops: [{ progress: 0.02 }] }, 800), ['pop']);
  assert.deepEqual(tracker.cues({ ...live, pops: [{ progress: 0.3 }] }, 900), []);
  assert.deepEqual(tracker.cues({ ...live, pops: [{ progress: 0.9 }, { progress: 0.01 }] }, 1000), ['pop']);
  // The floor taking the shuttle: one boing, and the throw-back's ring is not also a racket hit.
  assert.deepEqual(tracker.cues({ ...live, trampoline: { swell: 1, press: { x: 200, age: 0.01 } } }, 1100), ['boing']);
  assert.deepEqual(tracker.cues({ ...live, flash: 0.22, trampoline: { swell: 0.6, press: { x: 200, age: 0.1 } } }, 1200), []);
  assert.deepEqual(tracker.cues({ ...live, trampoline: { swell: 0, press: { x: 200, age: 0.5 } } }, 1500), []);
});
