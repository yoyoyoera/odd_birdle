import { effectLabels, trialEffectLabels, faultReactions } from './game.js';

const effectSounds = {
  SHOCK: 'shock', INVISIBLE: 'invisible', GUST: 'gust', BALLOON: 'balloon',
  FREEZE: 'freeze', 'HIGH NET': 'netUp', 'LOW NET': 'netDown',
  BUMPER: 'bumperIn', DECOY: 'decoyIn', TRAMPOLINE: 'balloon'
};
const effectNames = [...effectLabels, ...trialEffectLabels];
const taunts = new Set([...faultReactions, 'Sleepy?']);
// Two flashes this close together are one hit (local prediction, then the server's copy).
const sameHitMs = 130;
const bombBeats = [2.4, 1.8, 1.3, 0.9, 0.6, 0.38, 0.25, 0.16, 0.09, 0.035];

// Turns what the screen shows into sound cues, so CPU and online play sound alike.
export function createCueTracker() {
  let previous;
  let lastHit = -Infinity;
  let hitter;
  const rallyHits = new Map();
  return {
    get hitter() { return hitter; },
    get hitIndex() { return Math.max(0, (rallyHits.get(hitter) ?? 0) - 1); },
    reset() {
      previous = undefined;
      hitter = undefined;
      rallyHits.clear();
      lastHit = -Infinity;
    },
    cues(view, now, localSide = 'left', sharedDevice = false) {
      const cues = [];
      if (!view) return cues;
      const text = view.eventText ?? '';
      const fresh = (view.pops ?? []).filter(pop => pop.progress < 0.12).length;
      if (view.phase !== 'live' || (view.score && previous?.score &&
          (view.score.left !== previous.score.left || view.score.right !== previous.score.right))) rallyHits.clear();
      if (previous) {
        if (view.bombBurst && (!previous.bombBurst || view.bombBurst.age < previous.bombBurst.age)) cues.push('shock');
        const fuse = view.bomb?.lit ? view.bomb.fuse : undefined;
        if (bombBeats.some(beat => previous.fuse > beat && fuse <= beat)) cues.push('tick');
        // The trampoline's throw-back lights the hit ring but is not a racket hit: it has its own sound.
        const trampolineThrow = view.trampoline?.press && view.trampoline.press.age < 0.3;
        const struckBy = view.lastPlayer ?? view.shuttle?.touchesBy ?? view.strike?.side;
        const differentHitter = struckBy && hitter && struckBy !== hitter;
        if ((view.flash ?? 0) > (previous.flash ?? 0) + 0.05 && (differentHitter || now - lastHit > sameHitMs) && !trampolineThrow) {
          lastHit = now;
          hitter = struckBy;
          rallyHits.set(hitter, (rallyHits.get(hitter) ?? 0) + 1);
          // While BALLOON is on, a racket hit is a deep "doong" (the shuttle is a balloon).
          cues.push(view.effect === 'balloon' ? 'doong' : 'hit');
        }
        if (text && text !== previous.text) {
          const effect = effectNames.find(label => text.startsWith(label));
          if (/^\d$/.test(text)) cues.push('tick');
          else if (effect) cues.push(effectSounds[effect]);
          else if (taunts.has(text)) cues.push('wah');
        }
        // BUMPER: the ring starts again at each bounce. DECOY: a fresh burst. TRAMPOLINE: a new press into the floor.
        if ((view.bumper?.ring ?? 0) > (previous.ring ?? 0) + 0.05) cues.push('bumper');
        if (fresh > previous.fresh) cues.push('pop');
        // NET CORD: the tape's little tick.
        if ((view.cord?.count ?? 0) > (previous.cords ?? 0)) cues.push('cord');
        const pressAge = view.trampoline?.press?.age;
        if (pressAge !== undefined && (previous.pressAge === undefined || pressAge < previous.pressAge)) cues.push('boing');
        if (view.shuttleCalls?.length > previous.shuttleCallCount) {
          const [first, second] = view.shuttleCalls;
          if (!second) cues.push(first.winner === localSide ? 'shuttleWon' : 'shuttleLost');
          else if (first.winner !== second.winner) cues.push('shuttleTie');
          else cues.push(second.winner === localSide ? 'pointWon' : 'pointLost');
        }
        if (view.phase === 'finished' && previous.phase !== 'finished' && view.winner) {
          cues.push(sharedDevice || view.winner === localSide ? 'win' : 'lose');
        } else if (!view.shuttleCalls && view.score && previous.score) {
          // Every point gets its own sound; the match point is covered by the jingle above.
          const other = localSide === 'left' ? 'right' : 'left';
          if (view.score[localSide] > previous.score[localSide]) cues.push('pointWon');
          else if (view.score[other] > previous.score[other]) cues.push(sharedDevice ? 'pointWon' : 'pointLost');
        }
      }
      previous = { cords: view.cord?.count ?? 0, flash: view.flash ?? 0, text, ring: view.bumper?.ring ?? 0, fresh, pressAge: view.trampoline?.press?.age, phase: view.phase, score: view.score && { ...view.score }, fuse: view.bomb?.fuse, bombBurst: view.bombBurst, shuttleCallCount: view.shuttleCalls?.length ?? 0 };
      return cues;
    }
  };
}
