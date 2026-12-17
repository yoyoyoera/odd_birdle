// Plays every stage and special mode with the simulated player (tools/stage-difficulty.mjs) and checks the frames between
// points against the 1.1.7 serve rules: the pale waiting shuttle, its slide to the next serve spot, the shape/size blend,
// the pop-in after a shuttle that flew off screen, the hidden bomb, the serve spot range and the 1.25 s pause.
// Run: node tools/serve-check.mjs [--seconds 240] [--seeds 3]
import { pathToFileURL } from 'node:url';
import { createGame, createTwinShuttleGame, step, ghostAlpha, betweenSeconds, serveRange } from '../game.js';
const shuttleSizes = [11, 21, 34];   // game.js's own tiers
import { stages, hotPotatoRules, bombRallyRules } from '../stages.js';
import { makePlayer } from './stage-difficulty.mjs';

const seeded = initial => {
  let state = initial >>> 0;
  return () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
};
// What the client draws: the blend of the old and new size while sliding, the growing shuttle while popping in.
const drawnSize = s => s.morph ? s.morph.from.size + (s.size - s.morph.from.size) * s.morph.t : s.size * (s.scale ?? 1);

export function checkMode(label, rules, { seed = 1, seconds = 240, twin = false } = {}) {
  const originalRandom = Math.random;
  Math.random = seeded(seed);
  const issues = [];
  const note = (time, text) => { if (issues.length < 40) issues.push(`${time.toFixed(2)}s ${text}`); };
  const stats = { points: 0, glides: 0, popIns: 0, morphs: 0, bombBetween: 0, effects: new Set() };
  try {
    const game = twin ? createTwinShuttleGame() : createGame({ withCpu: true, bombEffects: true, touchLimit: 3 });
    game.restart(0, rules?.cpuLevel ?? 3, rules ?? null, { touchLimit: 3 });
    const play = makePlayer(seeded(seed ^ 0x9e3779b9), rules ?? {});
    let last, betweenStart, lastBetween;
    for (let time = 0; time < seconds; time += step) {
      play(game, time);
      game.simulate(step);
      const v = game.view();
      const s = v.shuttle;
      if (v.phase === 'between' && last?.phase !== 'between') {
        stats.points++;
        if (last?.effect) stats.effects.add(last.effect.id ?? last.effect);
        betweenStart = time;
        if (!twin && s) {
          if (v.shuttleAlpha !== ghostAlpha) note(time, `first between frame alpha ${v.shuttleAlpha} effect ${v.effect?.id ?? v.effect}`);
          const prev = last?.shuttle;
          if (s.morph && prev) {
            stats.morphs++;
            if (Math.abs(s.morph.from.size - prev.size) > 0.5) note(time, `size jumps at point end: ${prev.size.toFixed(1)} -> morph from ${s.morph.from.size.toFixed(1)}`);
            if (Math.hypot(s.x - Math.min(Math.max(prev.x, 12), 888), s.y - prev.y) > 25) note(time, `position jumps at point end (${prev.x.toFixed(0)},${prev.y.toFixed(0)}) -> (${s.x.toFixed(0)},${s.y.toFixed(0)})`);
          }
          if (s.scale !== undefined) stats.popIns++;
          if (rules?.shuttleShape !== undefined && s.shape !== rules.shuttleShape) note(time, `waiting shape ${s.shape}, stage fixes ${rules.shuttleShape}`);
          if (rules?.shuttleSize !== undefined && Math.abs(s.size - shuttleSizes[rules.shuttleSize]) > 0.01) note(time, `waiting size ${s.size}, stage fixes tier ${rules.shuttleSize}`);
        }
        if (!twin && !s && !v.bombBurst) note(time, `no shuttle shown in the first between frame (${v.message})`);
      }
      if (v.phase === 'between' && !twin) {
        if (!s && !v.bombBurst && time - betweenStart > 0.7) note(time, `no waiting shuttle ${(time - betweenStart).toFixed(2)}s into the pause (${v.message})`);
        if (s) {
          stats.glides++;
          if (v.shuttleAlpha !== ghostAlpha) note(time, `between alpha ${v.shuttleAlpha} effect ${v.effect?.id ?? v.effect}`);
          const before = lastBetween?.shuttle;
          if (before && Math.abs(drawnSize(s) - drawnSize(before)) > 4) note(time, `drawn size jumps ${drawnSize(before).toFixed(1)} -> ${drawnSize(s).toFixed(1)}`);
          if (before && !s.scale && Math.hypot(s.x - before.x, s.y - before.y) > 30) note(time, `slide jumps ${Math.hypot(s.x - before.x, s.y - before.y).toFixed(0)}px`);
        }
        // Only the next serve's own bomb may wait (Bomb Rally); an old bomb is never shown on the waiting shuttle.
        if (v.bomb && s && !v.bomb.waiting) { stats.bombBetween++; note(time, 'old bomb shown while the next shuttle waits'); }
        if (rules?.bomb && s && !v.bomb?.waiting) note(time, 'Bomb Rally: the waiting shuttle is not shown as the next bomb');
        if (v.bomb?.waiting && s && s.scale === undefined) note(time, 'waiting bomb slides instead of growing in');
        lastBetween = v;
      }
      if (twin && v.phase === 'between') {
        const shown = v.shuttles ?? [];
        if (shown.length !== 2) note(time, `twin: ${shown.length} waiting shuttles`);
        for (const one of shown) if (one.alpha !== ghostAlpha) note(time, `twin: waiting alpha ${one.alpha}`);
        if (last?.phase !== 'between') {
          const prev = last?.settledShuttle;
          const slide = shown.find(one => one.morph);
          if (slide) stats.morphs++; else stats.popIns++;
          if (prev && slide && Math.hypot(slide.x - prev.x, slide.y - prev.y) > 25) note(time, `twin: slide starts away from the last shuttle`);
        }
        if (lastBetween) for (const [i, one] of shown.entries()) {
          const before = lastBetween.shuttles?.[i];
          if (before && Math.abs(drawnSize(one) - drawnSize(before)) > 4) note(time, `twin: drawn size jumps`);
        }
        lastBetween = v;
      }
      if (twin && last?.phase === 'between' && v.phase === 'live' && lastBetween) {
        const waited = lastBetween.shuttles ?? [];
        for (const one of v.shuttles) {
          const match = waited.find(w => Math.abs(w.x - one.x) < 12 && Math.abs(w.y - one.y) < 12);
          if (!match) note(time, `twin: served shuttle at (${one.x.toFixed(0)},${one.y.toFixed(0)}) not where one waited`);
          else if (match.scale !== undefined && match.scale < 0.99) note(time, `twin: popped-in shuttle not full size at the serve (${match.scale.toFixed(2)})`);
        }
      }
      if (last?.phase === 'between' && v.phase !== 'between') {
        const waited = time - betweenStart;
        if (!twin && Math.abs(waited - betweenSeconds) > 2 * step) note(time, `pause ${waited.toFixed(2)}s`);
        const prev = lastBetween?.shuttle;
        if (!twin && prev && s && v.phase === 'live') {
          if (s.shape !== prev.shape) note(time, `shape changes on the drop ${prev.shape} -> ${s.shape}`);
          if (Math.abs(s.size - prev.size) > 0.5 && !v.effect) note(time, `size changes on the drop ${prev.size.toFixed(1)} -> ${s.size.toFixed(1)}`);
          if (Math.hypot(s.x - prev.x, s.y - prev.y) > 12) note(time, `serve spot moves on the drop (${prev.x.toFixed(0)},${prev.y.toFixed(0)}) -> (${s.x.toFixed(0)},${s.y.toFixed(0)})`);
          if (v.shuttleAlpha !== undefined && !v.effect) note(time, `served shuttle still pale ${v.shuttleAlpha}`);
        }
        if (s && v.phase === 'live') {
          const shots = twin ? v.shuttles : [s];
          for (const one of shots) {
            // A twin round's right spot mirrors the left one (5 points further left than a normal match's).
            const [low, high] = one.x < 450 ? serveRange.left : twin ? serveRange.right.map(x => x - 5) : serveRange.right;
            if (one.x < low - 1 || one.x > high + 1) note(time, `serve x ${one.x.toFixed(0)} outside ${low}-${high}`);
          }
        }
        lastBetween = undefined;
      }
      if (v.phase === 'finished') break;
      last = v;
    }
  } finally {
    Math.random = originalRandom;
  }
  return { label, stats, issues };
}

export const modes = () => [
  { label: 'CPU normal', rules: null },
  { label: 'CPU bomb', rules: { ...bombRallyRules, cpuLevel: 3, points: 7 } },
  { label: 'CPU hot potato', rules: { ...hotPotatoRules, cpuLevel: 3, points: 7 } },
  ...stages.map(stage => ({ label: `stage ${stage.id} ${stage.name}`, rules: stage.rules, twin: Boolean(stage.rules.twinShuttles) }))
];

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = (name, fallback) => { const at = process.argv.indexOf(name); return at >= 0 ? Number(process.argv[at + 1]) : fallback; };
  const seconds = arg('--seconds', 240), seeds = arg('--seeds', 3);
  for (const mode of modes()) {
    const all = { points: 0, glides: 0, popIns: 0, morphs: 0, bombBetween: 0, effects: new Set() };
    const issues = [];
    for (let seed = 1; seed <= seeds; seed++) {
      const result = checkMode(mode.label, mode.rules, { seed, seconds, twin: mode.twin });
      for (const key in all) if (key === 'effects') result.stats.effects.forEach(e => all.effects.add(e)); else all[key] += result.stats[key];
      issues.push(...result.issues.map(text => `seed ${seed} ${text}`));
    }
    console.log(`${issues.length ? 'PROBLEM' : 'ok     '} ${mode.label.padEnd(28)} points ${all.points} morph ${all.morphs} popIn ${all.popIns} effects[${[...all.effects].join(',')}]${issues.length ? '\n    ' + issues.slice(0, 6).join('\n    ') + (issues.length > 6 ? `\n    … ${issues.length} total` : '') : ''}`);
  }
}
