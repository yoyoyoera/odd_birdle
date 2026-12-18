import { renderEffects, sampleRate, windAmbience } from './sound-synth.js';

const storageKey = 'oddbirdle-sound';

function readEnabled() {
  try {
    return localStorage.getItem(storageKey) !== 'off';
  } catch {
    return true;
  }
}

function saveEnabled(enabled) {
  try {
    localStorage.setItem(storageKey, enabled ? 'on' : 'off');
  } catch {
    // Storage blocked: the choice lasts for this visit only.
  }
}

// A context that can be started again: 'suspended' (not started yet, a hidden tab, the app in the background) or, in
// Safari and the iOS app, 'interrupted' (a phone call, an alarm, Siri took the audio). Not 'running', not 'closed'.
export function canResume(state) {
  return state === 'suspended' || state === 'interrupted';
}

// resume() returns a promise that iOS can reject (still interrupted); the next tap tries again.
function resumeQuietly(context) {
  try { return Promise.resolve(context.resume()).catch(() => {}); } catch { /* stays quiet */ }
}

// Web Audio player. Browsers only allow sound after a click or tap, so
// nothing is created until unlock() runs from one.
export function createSound() {
  let enabled = readEnabled();
  // Set by the portal (CrazyGames mute); overrides the in-game button.
  let portalMuted = false;
  const audible = () => enabled && !portalMuted;
  let context;
  let master;
  let buffers;
  let nextShuttleCue = 0;
  let samplePack;
  const samples = new Map();
  const pending = new Set();
  const previewSources = new Set();
  let previewRun = 0;

  function toBuffer(samples) {
    const buffer = context.createBuffer(1, samples.length, sampleRate);
    buffer.copyToChannel(samples, 0);
    return buffer;
  }

  function build() {
    const AudioContext = window.AudioContext ?? window.webkitAudioContext;
    if (!AudioContext) return false;
    context = new AudioContext();
    // Soft clip like the shorts mix so loud moments stay round.
    const shaper = context.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh((i / 511.5 - 1) * 1.1) * 0.85;
    shaper.curve = curve;
    master = context.createGain();
    master.gain.value = audible() ? 1 : 0;
    master.connect(shaper).connect(context.destination);
    // The effects are made once: an AudioBuffer plays in any context, so a renewed one (renew()) keeps them.
    buffers ??= Object.fromEntries(Object.entries(renderEffects())
      .map(([name, [samples, gain]]) => [name, { buffer: toBuffer(samples), gain }]));
    return true;
  }

  // Back from the background, an iPhone's context can say 'running' (wake() resumed it without a touch) and still play
  // nothing until the app is restarted. The first touch after the background therefore swaps it for a new one, which a
  // touch is allowed to start; the effects and the sound skins' samples carry over.
  let stale = false;
  function renew() {
    const old = context;
    stopPreview();
    for (const bed of running.values()) {
      for (const source of bed.sources) { try { source.stop(); } catch { /* already stopped */ } }
    }
    running.clear();
    nextShuttleCue = 0;
    if (!build()) { context = old; return; }
    try { Promise.resolve(old.close?.()).catch(() => {}); } catch { /* gone already */ }
  }

  function unlock() {
    try {
      if (!context && !build()) return;
      if (stale && document.visibilityState === 'visible') {
        stale = false;
        renew();
      }
      for (const name of pending) loadSample(name);
      pending.clear();
      // Every tap or key: cheap when already running, and the first touch after a call or the background starts it again.
      if (document.visibilityState === 'visible' && canResume(context.state)) return resumeQuietly(context);
    } catch {
      // No audio on this device; the game plays silently.
    }
  }

  function loadPack() {
    samplePack ??= import('./sound-skin-samples.js').then(({ pcm }) => pcm).catch(() => undefined);
    return samplePack;
  }

  function loadSample(name) {
    if (!samples.has(name)) {
      const entry = {};
      entry.ready = loadPack().then(pcm => {
        if (!pcm?.[name]) return;
        const bytes = atob(pcm[name]);
        const mono = new Float32Array(bytes.length / 2);
        for (let i = 0; i < mono.length; i++) {
          const value = bytes.charCodeAt(i * 2) | (bytes.charCodeAt(i * 2 + 1) << 8);
          mono[i] = (value >= 32768 ? value - 65536 : value) / 32768;
        }
        entry.buffer = toBuffer(mono);
      }).catch(() => {});
      samples.set(name, entry);
    }
    return samples.get(name);
  }

  function prepareSamples(names) {
    if (names.length) loadPack();
    for (const name of names) {
      if (context) loadSample(name);
      else pending.add(name);
    }
  }

  function effect(name, sample) {
    if (!sample) return buffers?.[name];
    const custom = loadSample(sample).buffer;
    return custom && { buffer: custom, gain: .85 };
  }

  function playBuffer(sound, at, rate = 1) {
    const source = context.createBufferSource();
    source.buffer = sound.buffer;
    if (rate !== 1) source.playbackRate.value = rate;
    const gain = context.createGain();
    gain.gain.value = sound.gain;
    source.connect(gain).connect(master);
    if (at === undefined) source.start();
    else source.start(at);
    return source;
  }

  function play(name, sequence = false, sample) {
    if (!audible() || context?.state !== 'running') return;
    const sound = effect(name, sample);
    if (!sound) return;
    if (sequence) {
      const at = Math.max(context.currentTime, nextShuttleCue);
      playBuffer(sound, at);
      nextShuttleCue = at + sound.buffer.duration + 0.025;
    } else {
      const rate = name === 'hit' && !sample ? 0.9 + Math.random() * 0.22 : 1;
      playBuffer(sound, undefined, rate);
    }
  }

  function stopPreview() {
    previewRun++;
    for (const source of previewSources) {
      try { source.stop(); } catch { /* already finished */ }
    }
    previewSources.clear();
  }

  async function preview(events) {
    stopPreview();
    const run = previewRun;
    const ready = unlock();
    if (!context || !audible()) return;
    await Promise.all([ready, ...events.flatMap(({ sample }) => sample ? [loadSample(sample).ready] : [])]);
    if (run !== previewRun || !audible() || context.state !== 'running') return;
    if (events.some(({ sample }) => sample && !samples.get(sample)?.buffer)) return false;
    const start = context.currentTime + .025;
    for (const { at, cue, sample } of events) {
      const sound = effect(cue, sample);
      if (!sound) continue;
      const voice = playBuffer(sound, start + at);
      previewSources.add(voice);
      voice.onended = () => previewSources.delete(voice);
    }
    return true;
  }

  // Background beds that run for a whole stage (wind). A bed fades in and out, starts at a random point of its loops
  // and is made of loops of different lengths, so it never sounds like it repeats.
  const beds = { wind: windAmbience };
  const running = new Map();
  const bedLevel = 0.16;
  function startBed(name) {
    if (running.has(name) || !context || context.state !== 'running') return;
    const layers = beds[name]();
    const level = context.createGain();
    level.gain.value = 0;
    level.connect(master);
    const sources = layers.map(({ samples, gain }) => {
      const source = context.createBufferSource();
      source.buffer = toBuffer(samples);
      source.loop = true;
      const layerGain = context.createGain();
      layerGain.gain.value = gain;
      source.connect(layerGain).connect(level);
      source.start(0, Math.random() * source.buffer.duration);
      return source;
    });
    level.gain.setTargetAtTime(bedLevel, context.currentTime, 0.9);
    running.set(name, { sources, level });
  }
  function stopBed(name) {
    const bed = running.get(name);
    if (!bed) return;
    running.delete(name);
    bed.level.gain.setTargetAtTime(0, context.currentTime, 0.35);
    setTimeout(() => { for (const source of bed.sources) { try { source.stop(); } catch { /* already stopped */ } } bed.level.disconnect(); }, 2500);
  }
  function setBed(name, on) {
    if (!beds[name]) return;
    if (on) startBed(name); else stopBed(name);
  }

  function applyGain() {
    if (master) master.gain.setTargetAtTime(audible() ? 1 : 0, context.currentTime, 0.02);
  }

  function setEnabled(next) {
    enabled = next;
    saveEnabled(enabled);
    applyGain();
  }

  // The app going to the background and coming back (app-shell.js; its WebView may not report visibility).
  function sleep() {
    if (context) stale = true;
    stopPreview();
    try { Promise.resolve(context?.suspend()).catch(() => {}); } catch { /* nothing to stop */ }
  }
  function wake() {
    if (context && canResume(context.state)) resumeQuietly(context);
  }

  // Hidden tabs (and portal frames scrolled away) go quiet.
  document.addEventListener('visibilitychange', () => {
    if (!context) return;
    if (document.visibilityState === 'hidden') Promise.resolve(context.suspend()).catch(() => {});
    else resumeQuietly(context);
  });

  return {
    unlock, play, setBed, prepareSamples, preview, stopPreview,
    sleep, wake,
    get enabled() { return enabled; },
    get audible() { return audible(); },
    get portalMuted() { return portalMuted; },
    setPortalMuted(muted) {
      portalMuted = muted;
      applyGain();
    },
    toggle() { setEnabled(!enabled); return enabled; }
  };
}
