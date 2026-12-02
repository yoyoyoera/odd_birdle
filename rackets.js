// What the shop sells: racket skins. A skin changes only how your racket looks, never where it hits (the hitbox is always the
// plain circle). The drawing is in racket-skins.js; this file is the list, the prices (in coins) and the daily shelf, and the
// server reads it too. The old shapes that changed the hitbox are kept in racket-shapes.js for later.
export const plainRadius = 22;

function skin(id, name, price, note) {
  return { id, name, price, note };
}

export const catalog = [
  skin('classic', 'Classic', 0, 'The plain racket.'),
  skin('billiard', 'Billiard', 120, 'Your score is the ball number.'),
  skin('eyes', 'Eyes', 180, 'Eyes that follow the shuttle, like the crowd.'),
  skin('swirl', 'Swirl', 180, 'Two colours spin around the centre.'),
  skin('minicourt', 'Mini Court', 180, 'A point lights up your side of a tiny court.'),
  skin('eclipse', 'Eclipse', 180, 'The moon slips across the night.'),
  skin('compass', 'Compass', 180, 'The red needle points at the shuttle.'),
  skin('flame', 'Flame', 240, 'Burns brighter the faster you swing.'),
  skin('wings', 'Golden Wings', 240, 'Wings flap outside a golden racket.')
];

export const racketById = id => catalog.find(item => item.id === id);
export const plainRacket = catalog[0];

// Skins in the shop today: three of the ones for sale, chosen by the date, so everyone sees the same shelf and it works offline.
export function shelfFor(date, count = 3) {
  const sale = catalog.filter(item => item.price > 0);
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
