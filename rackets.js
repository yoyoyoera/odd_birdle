// The catalog and daily shelf are shared by the app and the wallet server. Racket skins keep the plain circular hitbox.
export const plainRadius = 22;

// `colours` (only the skins whose look allows it): the first is the skin's own colour; the player can change it to any colour.
// Fire, the moon, gold and the numbered balls keep their one colour on purpose.
function skin(id, name, price, note, colours) {
  return colours ? { kind: 'racket', id, name, price, note, colours } : { kind: 'racket', id, name, price, note };
}
// A background is cosmetic. The app shows each player's background on their half of an online match.
const backdrop = (id, name, price, note) => ({ kind: 'background', id, name, price, note });
const sound = (id, name, note, price = 180) => ({ kind: 'sound', id, name, price, note });

const palette6 = ['#a9d678'];

// Awarded individually. No price means no shop listing, not automatic ownership.
export const dailyMedals = ['Gold', 'Silver', 'Bronze'].map((metal, index) => ({
  ...skin('mint-court-' + metal.toLowerCase(), 'Mint Court · ' + metal, 0, 'A tiny rally inside a Daily medal.'),
  dailyRank: index + 1
}));

export const catalog = [
  skin('classic', 'Classic', 0, 'The plain racket.', palette6),
  skin('billiard', 'Billiard', 180, 'Your score is the ball number.'),
  skin('eyes', 'Eyes', 180, 'Two eyes that follow the shuttle and react to the game.', ['#c7deba']),
  skin('swirl', 'Swirl', 120, 'Two colours spin around the centre.', ['#c9dfc4']),
  skin('minicourt', 'Mini Court', 120, 'A point lights up your side of a tiny court.', ['#5f8f78', '#4e7fae', '#c75b4f', '#7d5ea0', '#d9824a', '#2a3335']),
  skin('eclipse', 'Eclipse', 180, 'The moon slips across the night.'),
  skin('compass', 'Compass', 180, 'The red needle points at the shuttle.', ['#ecdcb8']),
  skin('flame', 'Flame', 240, 'Burns all around, brighter the faster you swing.'),
  skin('wings', 'Golden Wings', 180, 'Wings flap outside a golden racket.'),
  ...dailyMedals,
  backdrop('stadium', 'Stadium', 0, 'The usual stands.'),
  backdrop('night-platform', 'Midnight Platform', 480, 'A late train rolls through the station when you score.'),
  backdrop('weather', 'Rain Pavilion', 360, 'Parasol in the lead, cloudy at a tie, and terracotta umbrellas in the rain.'),
  backdrop('vault', 'Diamond Auction', 600, 'An antique gold auction hall with a diamond display, bidders and stacks of gold.'),
  backdrop('christmas-eve', 'Christmas Eve', 480, 'Snow on the rails, Santa and Rudolph in the stands, and presents when you win.'),
  sound('standard-sound', 'Standard', 'The original game sounds.', 0),
  sound('sound-duck', 'Duck', 'A quick quack on each hit.'),
  sound('sound-xylophone', 'Xylophone', 'Each return climbs the scale. A new rally starts on C.'),
  sound('sound-drums', 'Desk Drums', 'A low thump from the left and a dry tap from the right.'),
  sound('sound-glass', 'Glass Cup', 'Small shuttles ring high and big shuttles ring low.'),
  sound('sound-spring', 'Rubber Spring', 'A soft spring pop on each hit.'),
  sound('sound-arcade', 'Arcade', 'An 8-bit blip on each hit.'),
  sound('sound-coins', 'Silver Coins', 'A clink of coins on each hit.'),
  sound('sound-moktak', 'Moktak', 'A hollow wooden tap on each hit.'),
  sound('sound-cat', 'Cat', 'A short, real meow on every return.')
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
// The same colour a step darker when it is light, lighter when it is dark: what to draw on top of a coloured racket. It always
// stays a valid colour and never ends up the same as the colour it was made from, whatever colour the player picked.
export function tone(hex, amount) {
  const { h, s, l } = hexToHsl(hex);
  const wanted = l > 0.55 ? l - amount : l + amount;
  // Past an end of the scale, go the other way instead of piling up at white or black.
  const lightness = wanted > 1 || wanted < 0 ? (l > 0.55 ? l + amount : l - amount) : wanted;
  return hslToHex({ h, s: s < 0.06 ? s : Math.max(s, 0.3), l: Math.min(1, Math.max(0, lightness)) });
}
// The same hue at another lightness: `l`, but at least `apart` away from the colour's own lightness (on the other side when the
// colour is already near `l`), so a detail is never lost against the racket it is drawn on.
export const tint = (hex, l, scale = 1, apart = 0.2) => {
  const c = hexToHsl(hex);
  let lightness = l;
  if (Math.abs(l - c.l) < apart) lightness = l >= c.l ? c.l + apart : c.l - apart;
  if (lightness > 1 || lightness < 0) lightness = c.l >= 0.5 ? c.l - apart : c.l + apart;
  return hslToHex({ h: c.h, s: c.s * scale, l: Math.min(1, Math.max(0, lightness)) });
};

export const racketById = id => catalog.find(item => item.id === id);
export const itemById = racketById;
function backdropById(id) { return catalog.find(item => item.id === id); }
export const plainRacket = catalog[0];
export const plainBackground = backdropById('stadium');
export const plainSound = itemById('standard-sound');
export const kindOf = id => racketById(id)?.kind;

// The daily selection is the same for everyone, online or offline.
// `had`: what this player already had when the day began. Those give their places to things they do not have yet (and fill
// the row again only when there are not enough of those). Something bought today keeps its place until tomorrow.
export function shelfFor(date, count = 3, kind = 'racket', had = []) {
  const sale = catalog.filter(item => item.price > 0 && item.kind === kind);
  let seed = 0;
  for (const char of String(date)) seed = (Math.imul(seed, 31) + char.charCodeAt(0)) >>> 0;
  const order = [...sale];
  for (let i = order.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  const mine = new Set(had);
  const stocked = [...order.filter(item => !mine.has(item.id)), ...order.filter(item => mine.has(item.id))];
  return stocked.slice(0, kind === 'background' ? Math.min(2, count) : count);
}
