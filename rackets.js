// What the shop sells: racket skins. A skin changes only how your racket looks, never where it hits (the hitbox is always the
// plain circle). The drawing is in racket-skins.js; this file is the list, the prices (in coins) and the daily shelf, and the
// server reads it too. The old shapes that changed the hitbox are kept in racket-shapes.js for later.
export const plainRadius = 22;

// `colours` (only the skins whose look allows it): the first is the skin's own colour; the player can change it to any colour.
// Fire, the moon, gold and the numbered balls keep their one colour on purpose.
function skin(id, name, price, note, colours) {
  return colours ? { kind: 'racket', id, name, price, note, colours } : { kind: 'racket', id, name, price, note };
}
// A background: how the stands and the air behind the court look. Drawn in backgrounds.js. Like a skin it is only for the owner's
// own screen and never changes play.
const backdrop = (id, name, price, note) => ({ kind: 'background', id, name, price, note });

const palette6 = ['#a9d678'];

export const catalog = [
  skin('classic', 'Classic', 0, 'The plain racket.', palette6),
  skin('billiard', 'Billiard', 120, 'Your score is the ball number.'),
  skin('eyes', 'Eyes', 180, 'Two eyes that follow the shuttle and react to the game.', ['#c7deba']),
  skin('swirl', 'Swirl', 180, 'Two colours spin around the centre.', ['#c9dfc4']),
  skin('minicourt', 'Mini Court', 180, 'A point lights up your side of a tiny court.', ['#5f8f78', '#4e7fae', '#c75b4f', '#7d5ea0', '#d9824a', '#2a3335']),
  skin('eclipse', 'Eclipse', 180, 'The moon slips across the night.'),
  skin('compass', 'Compass', 180, 'The red needle points at the shuttle.', ['#ecdcb8']),
  skin('flame', 'Flame', 240, 'Burns all around, brighter the faster you swing.'),
  skin('wings', 'Golden Wings', 240, 'Wings flap outside a golden racket.'),
  backdrop('stadium', 'Stadium', 0, 'The usual stands.'),
  backdrop('weather', 'Weather', 480, 'Sun when you lead, grey when level, rain and raincoats when behind.'),
  backdrop('cheer', 'Cheer Squad', 360, 'Flags and pom-poms from your fans; confetti on every point.'),
  backdrop('vault', 'Vault', 600, 'A bank vault of gold; your fans wear shades and bling, cash rains on every point.')
];

// Any #rrggbb the player picks, for a skin that has colours at all; otherwise (or when the saved value is damaged) its own first colour.
export const hexColour = /^#[0-9a-f]{6}$/i;
export const colourOf = (item, chosen) => (item?.colours ? (hexColour.test(chosen) ? chosen.toLowerCase() : item.colours[0]) : undefined);

// Colour maths shared by the skins and the colour window. Hue 0..360, saturation and lightness 0..1.
export function hexToHsl(hex) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const high = Math.max(r, g, b), low = Math.min(r, g, b), l = (high + low) / 2, d = high - low;
  if (!d) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = high === r ? ((g - b) / d + 6) % 6 : high === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s, l };
}
export function hslToHex({ h, s, l }) {
  const a = s * Math.min(l, 1 - l);
  const channel = n => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return '#' + [channel(0), channel(8), channel(4)].map(value => value.toString(16).padStart(2, '0')).join('');
}
// The same colour a step darker when it is light, lighter when it is dark: what to draw on top of a coloured racket.
export function tone(hex, amount) {
  const { h, s, l } = hexToHsl(hex);
  return hslToHex({ h, s: s < 0.06 ? s : Math.max(s, 0.3), l: l > 0.55 ? l - amount : l + amount });
}
// The same hue at another lightness.
export const tint = (hex, l, scale = 1) => { const c = hexToHsl(hex); return hslToHex({ h: c.h, s: c.s * scale, l }); };

export const racketById = id => catalog.find(item => item.id === id);
export const itemById = racketById;
function backdropById(id) { return catalog.find(item => item.id === id); }
export const plainRacket = catalog[0];
export const plainBackground = backdropById('stadium');
export const kindOf = id => racketById(id)?.kind;

// Skins in the shop today: three of the ones for sale, chosen by the date, so everyone sees the same shelf and it works offline.
export function shelfFor(date, count = 3, kind = 'racket') {
  const sale = catalog.filter(item => item.price > 0 && item.kind === kind);
  let seed = 0;
  for (const char of String(date)) seed = (Math.imul(seed, 31) + char.charCodeAt(0)) >>> 0;
  const order = [...sale];
  for (let i = order.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order.slice(0, Math.min(count, order.length));
}
