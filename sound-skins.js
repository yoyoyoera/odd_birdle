const scale = [72, 74, 76, 77, 79, 81, 83, 84];
const upperNotes = [86, 84, 83, 84];
const xylophoneSample = hit => `xylo-${scale[hit] ?? upperNotes[(hit - scale.length) % upperNotes.length]}`;

const skins = {
  'sound-duck': ['duck-hit'],
  'sound-xylophone': [...new Set([...scale, ...upperNotes])].map(note => `xylo-${note}`),
  'sound-drums': ['drum-low', 'drum-high'],
  'sound-glass': ['glass-small', 'glass-medium', 'glass-large'],
  'sound-spring': ['spring-hit'],
  'sound-arcade': ['arcade-hit'],
  'sound-coins': ['coin-hit'],
  'sound-moktak': ['moktak-hit'],
  'sound-cat': ['cat-hit']
};

export function soundSkinSamples(id) {
  return Object.hasOwn(skins, id) ? [...skins[id]] : [];
}

export function soundSkinCue(id, cue, { hit = 0, shuttle, side = 'left' } = {}) {
  if (cue !== 'hit' && cue !== 'doong') return undefined;
  if (!Object.hasOwn(skins, id)) return undefined;
  const samples = skins[id];
  if (id === 'sound-xylophone') return xylophoneSample(hit);
  if (id === 'sound-drums') return samples[side === 'right' ? 1 : 0];
  if (id === 'sound-glass') {
    const size = shuttle?.size ?? 21;
    return samples[size < 16 ? 0 : size > 28 ? 2 : 1];
  }
  return samples[0];
}

export function matchSoundSample(cue, { localSide, ownSound, opponentSound, hitter, hit, shuttle, mirrored = false }) {
  if (hitter !== 'left' && hitter !== 'right') return undefined;
  const id = hitter === localSide ? ownSound : opponentSound;
  const displayedSide = mirrored ? (hitter === 'left' ? 'right' : 'left') : hitter;
  return soundSkinCue(id, cue, { hit, shuttle, side: displayedSide });
}

// Play the distinctive variations when the player taps a sound in the shop.
export function soundSkinPreview(id) {
  let pattern = [[0], [.46], [.93]];
  if (id === 'sound-xylophone') {
    pattern = [0, .19, .38, .57, .76, .95, 1.14, 1.33, 1.84].map((at, hit) => [at, { hit: hit === 8 ? 0 : hit }]);
  } else if (id === 'sound-drums') {
    pattern = [0, .29, .53, .72, .90, 1.16].map((at, hit) => [at, { side: hit % 2 ? 'right' : 'left' }]);
  } else if (id === 'sound-glass') {
    pattern = [11, 21, 34].map((size, index) => [index * .48, { shuttle: { size } }]);
  }
  return pattern.map(([at, details]) => ({ at, cue: 'hit', sample: soundSkinCue(id, 'hit', details) }));
}
