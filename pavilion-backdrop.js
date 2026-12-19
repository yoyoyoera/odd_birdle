import { center, clamp, height, width } from './game.js';
import { mix, standsBottom } from './stands.js';

const sun = { court: '#eee7d1', ink: '#4b5038', floor: '#c9c4a7', rail: '#898a6a', board: '#7b8164',
  pillar: '#a7a084', accent: '#b36143', sky: '#b7c3a2' };
const cloud = { court: '#eae4d8', ink: '#4c4b43', floor: '#c5c2b0', rail: '#858378', board: '#77796e',
  pillar: '#929386', accent: '#a76b4e', sky: '#adb4ae' };
const rain = { court: '#e6e3d8', ink: '#39423e', floor: '#b7b7a8', rail: '#68736b', board: '#67736a',
  pillar: '#7c8880', accent: '#ba6447', sky: '#5c6870' };
const blended = new Map();
const tau = 2 * Math.PI;

function weather(p) {
  const state = p.state;
  if (state.w && state.t === p.t) return state.w;
  const goal = p.lead > 0 ? 'sun' : p.lead < 0 ? 'rain' : 'cloud';
  const next = { sun: Number(goal === 'sun'), cloud: Number(goal === 'cloud'), rain: Number(goal === 'rain') };
  const step = state.w && !p.reduced ? Math.min(1, Math.max(0, p.t - state.t) * 3) : 1;
  const weights = state.w ?? next;
  for (const key of Object.keys(next)) weights[key] += (next[key] - weights[key]) * step;
  state.t = p.t;
  state.w = weights;
  return weights;
}

export function pavilionStyle(p) {
  const w = weather(p);
  // Quantised blends let the stands reuse the same spectator colours during a transition.
  const sunSteps = Math.round(w.sun * 20);
  const rainSteps = Math.min(20 - sunSteps, Math.round(w.rain * 20));
  const key = sunSteps * 21 + rainSteps;
  if (!blended.has(key)) {
    const warm = sunSteps / Math.max(1, 20 - rainSteps);
    const style = Object.fromEntries(Object.keys(cloud).map(name => [
      name, mix(mix(cloud[name], sun[name], warm), rain[name], rainSteps / 20)
    ]));
    style.line = style.rail;
    style.net = style.ink;
    blended.set(key, style);
  }
  return blended.get(key);
}

const seats = new WeakMap();
export function pavilionUmbrellas(people, p) {
  if (!seats.has(people)) seats.set(people, []);
  const halves = seats.get(people);
  const distance = person => p.half ? width - person.x : person.x;
  return halves[p.half] ??= [[3, 123], [2, 302]].flatMap(([row, target]) => {
    let nearest, best = 80;
    for (const person of people) {
      if (person.row !== row) continue;
      const delta = Math.abs(distance(person) - target);
      if (delta < best) { nearest = person; best = delta; }
    }
    return nearest ? [nearest] : [];
  });
}

function umbrellaAmount(p, person) {
  const index = p.umbrellas?.indexOf(person) ?? -1;
  if (index < 0) return 0;
  const w = weather(p);
  const u = clamp((w.rain + w.sun - 0.18 - index * 0.21) / 0.58, 0, 1);
  return u * u * (3 - 2 * u);
}

export const pavilionArm = (p, person) => umbrellaAmount(p, person) > 0.08 ? (p.half ? -1 : 1) : 0;
export function pavilionDress(p, person) {
  if (person.row < 2 || Math.floor(person.x / 37) % 5 !== 0) return undefined;
  const t = p.style ?? pavilionStyle(p);
  return mix(mix(t.court, t.ink, .27), '#c67d61', weather(p).rain * .8);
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
function oval(c, x, y, rx, ry, fill) {
  c.fillStyle = fill;
  c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, tau); c.fill();
}
function segments(c, from, to, spacing, draw) {
  for (let n = Math.floor(from / spacing); n * spacing < to; n++) draw(n * spacing, n);
}

function roof(c, p, from, to) {
  const t = p.style ?? pavilionStyle(p);
  const w = weather(p);
  rect(c, from, 0, to - from, standsBottom, t.sky);
  const glass = mix(t.sky, t.court, .14 + .1 * w.sun);
  const haze = mix(t.sky, t.court, .30 + .28 * w.sun);
  segments(c, from, to, 130, x => {
    rect(c, x + 5, 20, 122, 112, glass);
    oval(c, x + 67, 45, 55, 10, haze);
    oval(c, x + 84, 42, 37, 13, haze);
    rect(c, x + 4, 86, 125, 7, mix(t.rail, t.ink, .25));
  });
  rect(c, from, 0, to - from, 17, mix(t.rail, t.ink, .25));
  rect(c, from, 17, to - from, 3, mix(t.rail, t.court, .55));
  segments(c, from - 8, to + 8, 62, (x, index) => {
    rect(c, x + 6, 8, 30, 3, mix('#d4c5a2', '#f9e0a0', w.sun));
    poly(c, index % 2 ? t.board : t.accent, [[x - 4, 19], [x + 34, 19], [x + 27, 32], [x + 2, 32]]);
  });
  rect(c, from, 31, to - from, 2, mix(t.accent, t.ink, .44));
}

function rail(c, p, from, to) {
  const t = p.style ?? pavilionStyle(p);
  rect(c, from, 152, to - from, 26, t.board);
  rect(c, from, 152, to - from, 2, mix(t.pillar, t.court, .55));
  segments(c, from, to, 32, (x, index) => {
    rect(c, x + 6, 160, 17, 3, index % 5 === 0 ? t.accent : mix(t.court, t.board, .65));
  });
}

function paintCourt(c, p, from, to) {
  const t = p.style ?? pavilionStyle(p);
  const w = weather(p);
  const wall = c.createLinearGradient(0, standsBottom, 0, 355);
  wall.addColorStop(0, mix(t.court, t.rail, .10 + w.rain * .08));
  wall.addColorStop(1, t.court);
  rect(c, from, standsBottom, to - from, p.floor - standsBottom, wall);
  rect(c, from, p.floor, to - from, height - p.floor, t.floor);
  if (w.rain < .02) return;
  c.save();
  c.globalAlpha *= w.rain;
  const sheen = c.createLinearGradient(0, p.floor, 0, height);
  // The wet sheen is gone a little before the bottom, so the picture's last rows are the floor's own colour, like the floor below it.
  sheen.addColorStop(0, mix(t.floor, t.ink, .20)); sheen.addColorStop(.85, t.floor); sheen.addColorStop(1, t.floor);
  rect(c, from, p.floor + 6, to - from, height - p.floor - 6, sheen);
  segments(c, from - 20, to + 20, 83, (x, index) => {
    const y = p.floor + 12 + ((index % 4 + 4) % 4) * 8;
    const rx = 15 + Math.abs(index % 3) * 6;
    oval(c, x + 31, y, rx, 2.2, mix(t.floor, t.ink, .21));
    oval(c, x + 32, y - .6, rx * .65, .8, mix(t.floor, index % 3 === 1 ? t.accent : t.court, .45));
    if (!p.reduced) {
      const age = (p.t * 1.35 + Math.abs(index) * .29) % 1;
      c.strokeStyle = mix(t.floor, t.court, .42 * (1 - age));
      c.lineWidth = .8;
      c.beginPath(); c.ellipse(x + 31, y, 2 + age * 13, .7 + age * 2, 0, 0, tau); c.stroke();
    }
  });
  c.restore();
}

function sunlight(c, p, from, to) {
  const { sun: warmth } = weather(p);
  if (warmth < .02) return;
  c.save();
  c.globalAlpha *= warmth;
  const light = c.createLinearGradient(0, 0, 0, height);
  light.addColorStop(0, '#fff2c84d');
  light.addColorStop(.48, '#ffe2a63d');
  light.addColorStop(1, '#ffebbc2b');
  rect(c, from, 0, to - from, height, light);
  c.restore();
}

function showers(c, p, from, to) {
  const { rain: wet } = weather(p);
  if (wet < .02) return;
  const time = p.reduced ? 0 : p.t;
  c.globalAlpha *= wet;
  c.strokeStyle = '#edf2e8a5';
  c.lineWidth = .95;
  c.beginPath();
  segments(c, from - 15, to + 15, 15, (x, index) => {
    const y = 17 + (Math.abs(index * 31) + time * (132 + Math.abs(index % 4) * 29)) % 143;
    c.moveTo(x + Math.abs(index * 19 % 10), y);
    c.lineTo(x + Math.abs(index * 19 % 10) - 4, y + 9 + Math.abs(index % 4));
  });
  c.stroke();
}

function adorn(c, p, person, _gaze, tones) {
  const amount = umbrellaAmount(p, person);
  if (amount < .02) return;
  const { x, y, s, row } = person;
  const arm = p.half ? -1 : 1;
  const t = p.style ?? pavilionStyle(p), w = weather(p);
  const wood = mix(t.ink, '#9e7759', .42);
  const canopy = mix('#c99557', row === 2 ? '#a97551' : '#b96043', w.rain / Math.max(.001, w.sun + w.rain));
  c.translate(x, y);
  c.scale(s * arm, s);
  c.lineCap = 'round'; c.lineJoin = 'round';
  c.lineWidth = 7; c.strokeStyle = tones?.torso ?? t.pillar;
  c.beginPath(); c.moveTo(13, 8); c.lineTo(23, 14); c.lineTo(28, 4); c.stroke();
  c.lineWidth = 2.2; c.strokeStyle = wood;
  c.beginPath(); c.moveTo(28, 8); c.lineTo(29, -32); c.stroke();
  oval(c, 28, 4, 3.5, 3.9, tones?.face ?? '#e4d9c0');
  c.translate(29, -32); c.scale(.11 + amount * .89, .75 + amount * .25);
  c.fillStyle = canopy;
  c.beginPath(); c.moveTo(-31, 3);
  c.quadraticCurveTo(-25, -9, -14, -14); c.quadraticCurveTo(1, -25, 17, -13);
  c.quadraticCurveTo(29, -8, 33, 2);
  c.lineTo(17, 5); c.lineTo(1, 2); c.lineTo(-15, 5); c.closePath(); c.fill();
  poly(c, mix(canopy, '#f0d5a8', .38), [[-15, 5], [-8, -13], [1, -19], [10, -12], [17, 5], [1, 2]]);
  c.lineWidth = 1.2; c.strokeStyle = mix(canopy, wood, .40);
  c.beginPath(); c.moveTo(-31, 3); c.lineTo(-15, 5); c.lineTo(1, 2); c.lineTo(17, 5); c.lineTo(33, 2); c.stroke();
}

function puff(c, x, y, size, fill) {
  oval(c, x, y, 34 * size, 10 * size, fill);
  oval(c, x - 13 * size, y - 5 * size, 15 * size, 10 * size, fill);
  oval(c, x + 9 * size, y - 9 * size, 19 * size, 13 * size, fill);
}

// Above the stands (an upright phone, a tablet and the Duo show more of the screen there than the court has): the pavilion's roof,
// and over it the open sky, whose weather follows the match like the windows behind the stands: the sun out for the side that
// leads, clouds at a tie, rain for the side behind.
function skyAndRoof(c, p, x0, x1, y0) {
  const h = -y0, w = x1 - x0;
  if (h <= 0 || w <= 0) return;
  const t = p.style ?? pavilionStyle(p);
  const sky = weather(p);
  const time = p.reduced ? 0 : p.t;
  const roofH = Math.min(h, clamp(h * .22, 28, 46));
  const horizon = -roofH;
  const skyH = horizon - y0;
  if (skyH > 0) {
    c.save();
    c.beginPath(); c.rect(x0, y0, w, skyH); c.clip();
    const fill = c.createLinearGradient(0, y0, 0, horizon);
    fill.addColorStop(0, mix(t.sky, t.ink, .22));
    fill.addColorStop(1, mix(t.sky, t.court, .32 + .2 * sky.sun));
    rect(c, x0, y0, w, skyH, fill);
    if (sky.sun > .02) {
      const sx = x0 + w * .8, sy = y0 + skyH * .42;
      c.save();
      c.globalAlpha *= sky.sun;
      const glow = c.createRadialGradient(sx, sy, 0, sx, sy, 90);
      glow.addColorStop(0, '#fff3cc99');
      glow.addColorStop(1, '#fff3cc00');
      rect(c, sx - 90, sy - 90, 180, 180, glow);
      oval(c, sx, sy, 17, 17, '#f8e6a8');
      c.restore();
    }
    // The clouds drift slowly to one side, fewer in the sun, heavier and darker as the rain comes.
    const size = clamp(skyH / 130, .55, 1.2);
    const tone = mix(mix(t.sky, t.court, .55), mix(t.sky, t.ink, .28), sky.rain);
    c.save();
    c.globalAlpha *= .3 + .55 * (1 - sky.sun);
    const drift = (time * 6) % 320;
    segments(c, x0 - 320 - drift, x1 + 320, 320, (x, index) => {
      const lift = ((index % 3) + 3) % 3;
      puff(c, x + drift + 60, y0 + skyH * (.3 + lift * .17), size, tone);
      if (sky.sun < .7) puff(c, x + drift + 220, y0 + skyH * (.62 - lift * .12), size * .8, tone);
    });
    c.restore();
    if (sky.rain > .02) {
      c.save();
      c.globalAlpha *= sky.rain;
      c.strokeStyle = '#edf2e8a5';
      c.lineWidth = .95;
      c.beginPath();
      segments(c, x0 - 15, x1 + 15, 15, (x, index) => {
        const y = y0 + (Math.abs(index * 31) + time * (132 + Math.abs(index % 4) * 29)) % skyH;
        const dx = Math.abs(index * 19 % 10);
        c.moveTo(x + dx, y);
        c.lineTo(x + dx - 4, y + 9 + Math.abs(index % 4));
      });
      c.stroke();
      c.restore();
    }
    c.restore();
  }
  // The roof: its edge against the sky, then the ceiling under it with its rafters, down to the awnings over the stands.
  rect(c, x0, horizon, w, roofH, mix(t.board, t.ink, .18));
  segments(c, x0 - 52, x1 + 52, 52, x => rect(c, x + 24, horizon + 6, 4, roofH - 6, mix(t.board, t.ink, .4)));
  rect(c, x0, -4, w, 2, mix(t.board, t.court, .28));
  rect(c, x0, horizon, w, Math.min(roofH, 6), mix(t.rail, t.ink, .38));
  rect(c, x0, horizon, w, Math.min(roofH, 1.5), mix(t.pillar, t.court, .5));
}

export const pavilionBackdrop = {
  gamePalette: Object.freeze({
    ...cloud, page: '#343d38', pageHover: '#46524a', court: '#e5e7da', courtHover: '#d9ddce',
    ink: '#3e4c43', line: cloud.rail, net: '#5a6b5e'
  }),
  scenery: (c, p) => roof(c, p, 0, width),
  court(c, p) {
    const [from, to] = p.span;
    c.beginPath(); c.rect(from, 0, to - from, height); c.clip();
    paintCourt(c, p, from, to);
  },
  trim(c, p) { if (p.trim?.kind === 'frame') rail(c, p, 0, width); },
  front(c, p) {
    sunlight(c, p, ...p.span);
    showers(c, p, ...p.span);
  },
  adorn,
  overlay(c, p) {
    const { x0, x1, y0, y1 } = p.area;
    const t = p.style ?? pavilionStyle(p);
    for (const [from, to] of [[x0, Math.min(x1, 0)], [Math.max(x0, width), x1]]) {
      if (from >= to) continue;
      c.save(); c.beginPath(); c.rect(from, y0, to - from, y1 - y0); c.clip();
      roof(c, p, from, to);
      rail(c, p, from, to);
      paintCourt(c, p, from, to);
      sunlight(c, p, from, to);
      showers(c, p, from, to);
      c.restore();
    }
    skyAndRoof(c, p, x0, x1, y0);
    // The floor below starts a little under the court's picture, which covers that, so no row at the picture's edge shows the page.
    rect(c, x0, height - 3, x1 - x0, y1 - height + 3, t.floor);
    // The sunlight over the court ends at the bottom of its picture with a little warmth left: the floor below carries that on,
    // so the floor is one colour in the sun too (rain's sheen already fades out to the floor's own colour there).
    const warmth = weather(p).sun;
    if (warmth > .02) {
      c.save();
      c.globalAlpha *= warmth;
      rect(c, x0, height - 3, x1 - x0, y1 - height + 3, '#ffebbc2b');
      c.restore();
    }
    if (p.edge && weather(p).rain > .05) {
      const x = p.edge === 'left' ? Math.min(9, x0 + 8) : Math.max(width - 33, x1 - 32);
      const y = p.floor + 23;
      c.globalAlpha *= weather(p).rain;
      oval(c, x + 13, y + 16, 18, 3, mix(t.ink, t.floor, .74));
      rect(c, x, y, 23, 15, '#75817a');
      rect(c, x, y - 2, 23, 3, '#526d68');
      c.lineWidth = 2.4; c.strokeStyle = '#ad674e';
      c.beginPath(); c.moveTo(x + 7, y + 1); c.lineTo(x + 5, y - 17); c.lineTo(x + 15, y - 22); c.stroke();
      c.strokeStyle = '#c29e6e'; c.beginPath(); c.moveTo(x + 15, y); c.lineTo(x + 19, y - 19); c.stroke();
    }
  }
};
