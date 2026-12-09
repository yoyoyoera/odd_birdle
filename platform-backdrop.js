import { center, height, width } from './game.js';
import { standsBottom } from './stands.js';
import { ceilingBand } from './ceiling-band.js';

export const platformPalette = Object.freeze({
  court: '#e1e5e6', floor: '#b2bec2', ink: '#3b515c', line: '#73878e', net: '#596e75',
  pillar: '#82949a', rail: '#738991', board: '#627985'
});
export const platformStandsPalette = Object.freeze({ ...platformPalette, court: '#b0bbbc', ink: '#3b4d55' });
const t = platformPalette;
const canopy = '#455968';
const bricks = '#637883';
const brass = '#b7a98a';
const carriage = 216;
const rollSeconds = 3.1;
const tau = 2 * Math.PI;
const caseFiles = new WeakMap();
const detectiveCoats = ['#87715f', '#6f645d'];
const platformLamps = [center - 223, center + 223];

export function platformDetectives(people, p) {
  if (!caseFiles.has(people)) caseFiles.set(people, []);
  const halves = caseFiles.get(people);
  return halves[p.half] ??= [[3, 157], [2, 337]].flatMap(([row, target]) => {
    let detective, distance = 100;
    for (const candidate of people) {
      if (candidate.row !== row) continue;
      const x = p.half ? width - candidate.x : candidate.x;
      const delta = Math.abs(x - target);
      if (delta < distance) { detective = candidate; distance = delta; }
    }
    return detective ? [detective] : [];
  });
}

export const platformDress = (p, person) => detectiveCoats[p.detectives?.indexOf(person)];
export const platformArm = (p, person) => p.detectives?.[1] === person ? (p.half ? -1 : 1) : 0;

export function platformTrainAge(p, points) {
  const state = p.state;
  if (points < state.platformPoints) state.platformRoll = undefined;
  if (points > state.platformPoints && p.t - (state.platformRoll ?? -Infinity) >= rollSeconds) state.platformRoll = p.t;
  state.platformPoints = points;
  return p.t - (state.platformRoll ?? -Infinity);
}

function rect(c, x, y, w, h, fill) {
  if (w <= 0 || h <= 0) return;
  c.fillStyle = fill;
  c.fillRect(x, y, w, h);
}
function poly(c, fill, points) {
  c.fillStyle = fill;
  c.beginPath(); c.moveTo(...points[0]);
  for (const point of points.slice(1)) c.lineTo(...point);
  c.closePath(); c.fill();
}
function disc(c, x, y, r, fill) {
  c.fillStyle = fill;
  c.beginPath(); c.arc(x, y, r, 0, tau); c.fill();
}
function line(c, fill, size, x, y, toX, toY) {
  c.strokeStyle = fill; c.lineWidth = size;
  c.beginPath(); c.moveTo(x, y); c.lineTo(toX, toY); c.stroke();
}
function repeat(from, to, pitch, offset, draw) {
  for (let x = Math.floor((from - offset) / pitch) * pitch + offset; x < to; x += pitch) draw(x);
}

// Hub connections from the Busan Transportation Corporation's Cyber Station, drawn for the court.
// Only stops where two lines meet get a dot (Busan Station sits on Line 1 alone, so its bend has none).
const stationStops = {
  seomyeon: [122, 106], bujeon: [127, 92], yeonsan: [151, 76], gyodae: [151, 58],
  dongnae: [151, 40], deokcheon: [87, 48], sasang: [67, 87], suyeong: [191, 94], bexco: [216, 82],
  daejeo: [48, 48], minam: [121, 61], geoje: [133, 61]
};
const railLines = [
  ['#ac6138', [[10,138],[38,138],[54,122],[83,122],[101,106],stationStops.seomyeon,
    [122,97],stationStops.bujeon,[143,76],stationStops.yeonsan,stationStops.gyodae,stationStops.dongnae,[151,29],[169,11],[194,11]]],
  ['#6e8c49', [[76,10],[76,26],[87,37],stationStops.deokcheon,[87,67],stationStops.sasang,[79,99],[115,99],
    stationStops.seomyeon,[136,120],[165,120],stationStops.suyeong,[204,94],stationStops.bexco,[231,82],[239,74]]],
  ['#9b7d38', [stationStops.daejeo,stationStops.deokcheon,[100,48],[113,61],stationStops.minam,stationStops.geoje,
    [148,76],stationStops.yeonsan,[173,76],stationStops.suyeong]],
  ['#52739e', [stationStops.minam,[121,52],[133,40],stationStops.dongnae,[174,40],[187,27],[222,27]]],
  ['#837197', [[9,43],[24,43],[34,53],[43,53],stationStops.daejeo,[48,68],stationStops.sasang]],
  ['#507d90', [stationStops.bujeon,[127,67],stationStops.geoje,[147,62],stationStops.gyodae,[180,58],
    [196,74],[208,74],stationStops.bexco,[224,74],[224,54],[239,39]]]
];
function busanRailMap(c, p) {
  const scale = 1.28;
  const direction = p.mirrored ? -1 : 1;
  const mid = center + (p.half ? 191 : -191);
  c.save();
  c.globalAlpha *= .27;
  c.translate(mid - direction * 120 * scale, 235);
  c.scale(direction * scale, scale);
  c.lineJoin = 'round';
  c.lineCap = 'round';
  for (const [color, positions] of railLines) {
    c.strokeStyle = color;
    c.lineWidth = 2.1;
    c.beginPath();
    c.moveTo(...positions[0]);
    for (const point of positions.slice(1)) c.lineTo(...point);
    c.stroke();
    disc(c, ...positions[0], 2.25, color);
    disc(c, ...positions.at(-1), 2.25, color);
  }
  for (const stop of Object.values(stationStops)) {
    disc(c, ...stop, 2.8, '#4f6265');
    disc(c, ...stop, 1.4, '#f1f3ec');
  }
  c.restore();
}

function detective(c, p, person, _gaze, tones) {
  const variant = p.detectives?.indexOf(person) ?? -1;
  if (variant < 0) return;
  const { x, y, s } = person;
  const coat = detectiveCoats[variant];
  const hat = variant ? '#574e48' : '#675447';
  const lining = variant ? '#ac9984' : '#bc9d7d';
  const collar = variant ? '#625750' : '#79634f';
  c.translate(x, y);
  c.scale(s, s);
  poly(c, hat, [[-10,-21],[-9,-30],[-7,-35],[-3,-36],[2,-33],[7,-35],[10,-29],[11,-21]]);
  rect(c, -10, -25, 21, 2.8, lining);
  poly(c, hat, [[-16,-23],[-8,-21],[10,-21],[16,-24],[16,-20],[11,-18],[-12,-18],[-16,-20]]);
  poly(c, variant ? '#916961' : '#4c6063', [[-3,3],[3,3],[2,7],[4,15],[0,18],[-3,15],[-1,7]]);
  for (const side of [-1, 1]) {
    c.save();
    c.scale(side, 1);
    poly(c, collar, [[2, 5], [6, -2], [10, -5], [12, -3], [12, 1], [9, 5], [5, 12]]);
    poly(c, lining, [[4, 5], [7, -1], [10, -3.5], [10, 0], [7, 4], [5, 9]]);
    c.restore();
  }
  disc(c, -7, 17, 1, '#d2b998');
  disc(c, 7, 17, 1, '#d2b998');
  const arm = platformArm(p, person);
  if (arm) {
    c.scale(arm, 1);
    c.lineCap = 'round';
    line(c, coat, 5, 15, 5, 17, 15);
    line(c, coat, 4.5, 17, 15, 12, 17);
    rect(c, 5, 9, 10, 13, '#4d6269');
    rect(c, 6, 10, 8, 2, '#c8b898');
    disc(c, 14, 17, 2.9, tones?.face ?? '#b09b83');
  }
}

const ticketFaces = [
  ['#e0bd88', '#9e785b', '#f0d6a8'],
  ['#c78e7c', '#895e57', '#e8b8a1'],
  ['#9eaead', '#546f76', '#c5cfbf']
];

export function drawPlatformTicket(c, size) {
  const [paper, print, edge] = ticketFaces[Math.round(size * 10) % ticketFaces.length];
  c.save();
  c.scale(size / 8, size / 8);
  c.fillStyle = paper;
  c.beginPath();
  c.moveTo(-11, -5); c.lineTo(11, -5); c.lineTo(11, -2);
  c.quadraticCurveTo(7.6, 0, 11, 2);
  c.lineTo(11, 5); c.lineTo(-11, 5); c.lineTo(-11, 2);
  c.quadraticCurveTo(-7.6, 0, -11, -2);
  c.closePath();
  c.fill();
  rect(c, -10, -4.5, 20, .9, edge);
  rect(c, -10, 3.6, 20, .9, print);
  for (const y of [-3.5, -.7, 2.1]) rect(c, 4, y, .7, 1.2, print);
  rect(c, -6.5, -1.5, 6.8, 2.7, print);
  rect(c, -5.6, -3, 4.5, 1.7, print);
  rect(c, -5, -2.5, 1.45, 1.1, edge);
  disc(c, -5.3, 1.7, .7, print);
  disc(c, -.9, 1.7, .7, print);
  rect(c, 6.4, -1.5, 2.6, 2.8, edge);
  c.restore();
}

// Roll exactly one carriage-length, so the next stop lines up with the same window spacing.
function trainOffset(p) {
  if (p.reduced || !(p.trainAge > 0 && p.trainAge < rollSeconds)) return 0;
  const u = p.trainAge / rollSeconds;
  return carriage * u * u * (3 - 2 * u) * (p.split && p.half ? -1 : 1);
}

function train(c, p, from, to) {
  const offset = trainOffset(p);
  repeat(from, to, carriage, 27 + offset, x => {
    rect(c, x - 7, 53, carriage + 7, 39, '#47555d');
    poly(c, '#89989b', [[x, 21], [x + 194, 21], [x + 206, 32], [x + 206, 108], [x, 108]]);
    rect(c, x, 36, 206, 38, '#6b828c');
    rect(c, x, 76, 206, 4, '#b9a88d');
    rect(c, x, 80, 206, 20, '#73858c');
    rect(c, x + 159, 33, 35, 72, '#576f7b');
    rect(c, x + 161, 36, 31, 32, '#e6c58b');
    rect(c, x + 175, 36, 2, 66, '#657782');
    for (let i = 0; i < 3; i++) {
      const win = x + 9 + 48 * i;
      rect(c, win, 33, 43, 37, '#536872');
      rect(c, win + 3, 36, 37, 31, i === 1 ? '#e0bc83' : '#efd7a4');
      rect(c, win + 3, 62, 37, 5, '#d5ae79');
      // Reflections across the glass and a couple of seated silhouettes.
      poly(c, '#f7e7be', [[win + 4, 37], [win + 16, 37], [win + 11, 64], [win + 7, 64]]);
      if (i !== 1) {
        disc(c, win + 26, 54, 4.2, '#ac987e');
        rect(c, win + 19, 59, 14, 8, '#ac987e');
      }
    }
    rect(c, x + 132, 88, 13, 2, brass);
    rect(c, x + 8, 92, 42, 7, '#657780');
  });
}

function clock(c, x, offset) {
  rect(c, x - 1, 0, 2, 22, brass);
  disc(c, x, 42, 22, '#4b5d68');
  disc(c, x, 42, 19.8, brass);
  disc(c, x, 42, 17.4, '#ecdfc0');
  for (let quarter = 0; quarter < 4; quarter++) {
    const a = quarter * tau / 4;
    line(c, '#7b7e73', 1.1, x + Math.cos(a) * 13, 42 + Math.sin(a) * 13, x + Math.cos(a) * 16, 42 + Math.sin(a) * 16);
  }
  line(c, '#586b74', 2, x, 42, x - 5, 36);
  line(c, '#586b74', 1.25, x, 42, x + 8, 43 + offset * 2);
  disc(c, x, 42, 1.7, '#6b7880');
}

function station(c, p, from, to) {
  rect(c, from, 0, to - from, standsBottom, bricks);
  train(c, p, from, to);
  rect(c, from, 109, to - from, 7, '#4e626d');
  rect(c, from, 116, to - from, 26, '#89989a');
  rect(c, from, 0, to - from, 15, canopy);
  rect(c, from, 15, to - from, 2, '#a4a9a0');
  for (const x of platformLamps) {
    if (x + 82 <= from || x - 82 >= to) continue;
    rect(c, x - 82, 5, 164, 4, '#394d56');
    rect(c, x - 77, 9, 154, 3, '#dfd6ad');
  }
  const localHalf = p.half ? center : 0;
  // In the full venue, one station clock and one signal rather than two identical station entrances.
  if (p.split || !p.half) {
    clock(c, localHalf + 99, p.reduced ? 0 : Math.sin(p.t * .36));
  }
  if (p.split || p.half) {
    const x = localHalf + 388;
    rect(c, x - 2, 18, 4, 48, '#5f727b');
    rect(c, x - 9, 32, 18, 29, '#475c65');
    disc(c, x, 40, 4.1, '#b77b6f');
    disc(c, x, 52, 4.1, '#9ead91');
  }
}

function rail(c, from, to) {
  rect(c, from, 152, to - from, 26, t.board);
  rect(c, from, 152, to - from, 2, '#c3c3b2');
  rect(c, from, 168, to - from, 2, '#81969c');
  repeat(from, to, 38, 0, x => {
    rect(c, x + 7, 159, 21, 3, '#8ea2a2');
    rect(c, x + 7, 159, 5, 3, '#b5b9a8');
  });
}

function platformLight(c, from, to) {
  const spread = 158;
  for (const x of platformLamps) {
    if (x + spread <= from || x - spread >= to) continue;
    c.save();
    c.translate(x, standsBottom);
    c.scale(spread, 233);
    const light = c.createRadialGradient(0, -.12, .04, 0, -.12, 1.12);
    light.addColorStop(0, '#f7e6b8a1');
    light.addColorStop(.48, '#f7e6b865');
    light.addColorStop(1, '#f7e6b800');
    rect(c, -1.12, 0, 2.24, 1, light);
    c.restore();
  }
}

function court(c, p, from, to) {
  const wash = c.createLinearGradient(0, standsBottom, 0, 334);
  wash.addColorStop(0, '#c5d0d1'); wash.addColorStop(1, t.court);
  rect(c, from, standsBottom, to - from, p.floor - standsBottom, wash);
  rect(c, from, p.floor, to - from, height - p.floor, t.floor);
  platformLight(c, from, to);
  rect(c, from, p.floor + 14, to - from, 2, '#cec29e');
  repeat(from, to, 18, 0, x => rect(c, x + 3, p.floor + 18, 10, 2, '#bdbaaa'));
}

function luggage(c, p) {
  if (!p.edge) return;
  const { x0, x1 } = p.area;
  const x = p.edge === 'left' ? Math.min(12, x0 + 12) : Math.max(width - 49, x1 - 52);
  const y = p.floor + 43;
  rect(c, x - 2, y + 1, 46, 2, '#9ca9aa');
  rect(c, x + 5, y - 21, 28, 21, '#8b7972');
  rect(c, x + 5, y - 8, 28, 3, '#a38e7f');
  rect(c, x + 10, y - 21, 2, 20, '#c0ad91');
  rect(c, x + 26, y - 21, 2, 20, '#c0ad91');
  rect(c, x + 14, y - 25, 10, 4, '#716c67');
  rect(c, x + 33, y - 11, 7, 11, '#68838a');
  rect(c, x + 34, y - 13, 5, 2, '#b4af9a');
}

export const platformBackdrop = {
  gamePalette: Object.freeze({ ...platformPalette, page: '#263540', pageHover: '#3c4f5e', courtHover: '#cbd9df' }),
  scenery: (c, p) => station(c, p, ...(p.span ?? [0, width])),
  adorn: detective,
  court(c, p) {
    const [from, to] = p.span;
    c.beginPath(); c.rect(from, 0, to - from, height); c.clip();
    court(c, p, from, to);
    if (p.split || p.display !== false) busanRailMap(c, p);
  },
  trim(c, p) { if (p.trim?.kind === 'frame') rail(c, 0, width); },
  overlay(c, p) {
    const { x0, x1, y0, y1 } = p.area;
    for (const [from, to] of [[x0, Math.min(x1, 0)], [Math.max(x0, width), x1]]) {
      if (to <= from) continue;
      c.save(); c.beginPath(); c.rect(from, y0, to - from, y1 - y0); c.clip();
      station(c, p, from, to);
      rail(c, from, to);
      court(c, p, from, to);
      c.restore();
    }
    ceilingBand(c, x0, x1, y0, { base: canopy, rail: brass, lamp: '#e9e2c4', shade: '#0a1118' });
    rect(c, x0, height, x1 - x0, y1 - height, t.floor);
    luggage(c, p);
  }
};
