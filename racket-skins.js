// How each racket skin is drawn (the list and prices are in rackets.js). A skin only changes the look: the hitbox is the plain
// circle, and the game draws a ring of the real size over every skin, so wings and flames never look like part of the hit.
// Every skin is drawn from one set of facts about the moment, so the same drawing serves the court, the shop icons and the
// preview. `p`:
//   x, y, r        where and how big (the plain racket's circle)
//   t              seconds, for anything that moves by itself
//   ink            the line colour of the game
//   colour         the colour the player picked for this skin (only skins with a colour list read it)
//   score          the player's own score (the billiard ball's number)
//   toward         { dx, dy, dist } to the shuttle as the player sees it (screen directions), or undefined
//   vx, vy         how fast the racket moves, as the player sees it
//   sinceHit       seconds since the racket last hit the shuttle
//   flash          { mine, age } after a point: whose it was and how long ago
//   mirror         the court is drawn flipped; text and directions are turned back
//   reduced        no movement of its own
//   state          an object this skin keeps between frames (one per racket)

import { drawHotShuttle } from './hot-flame.js';
import { dailyMedals, tone, tint } from './rackets.js';
import { rankAccent } from './card-rank.js';

const TAU = Math.PI * 2;
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const disc = (c, x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, TAU); };
const turnTo = (from, to, amount) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * amount;

function step(p) {
  const state = p.state ?? (p.state = {});
  const dt = state.t === undefined ? 0 : clamp(p.t - state.t, 0, 0.1);
  state.t = p.t;
  return { state, dt };
}

// --- 1. Billiard: the score is the ball ------------------------------------------------------------------------------
const ballColours = ['#faf3df', '#d9a441', '#4e7fae', '#c75b4f', '#7d5ea0', '#d9824a', '#4a8a6b', '#8a4a47', '#2a3335'];
export const ballSpecials = [
  { base: '#8a5a2b', mark: '#d9a441', how: 'diagonal' },
  { base: '#cdbfe0', mark: '#faf3df', how: 'diagonal' },
  { base: '#6f9b78', mark: '#faf3df', how: 'quarters' },
  { base: '#5f89a8', mark: '#faf3df', how: 'band' },
  { base: '#2a3335', mark: '#d9a441', how: 'ring' }
];

// A round, wide face for the numbers: Jost Heavy (a free Futura-like font, SIL OFL, fonts/OFL-Jost.txt), cut down to the ten
// digits and shipped with the app so iPhone and Android show the same ball. Where the file is missing (the website) the old
// list of system fonts takes over.
const numberFont = "'Ball Digits', 'Century Gothic', 'Futura', 'Avenir Next', 'Trebuchet MS', system-ui, sans-serif";
if (typeof document !== 'undefined' && typeof FontFace !== 'undefined' && document.fonts?.add) {
  // A canvas does not ask for a font by itself: load it once, up front.
  new FontFace('Ball Digits', "url(fonts/jost-heavy-digits.woff2) format('woff2')", { weight: '800' })
    .load().then(face => document.fonts.add(face), () => {});
}

function billiard(c, p) {
  const { x, y, r } = p;
  const { state } = step(p);
  const n = clamp(Math.floor(p.score || 0), 0, 20);
  // When the number changes, the number and its band swell and settle back, with a little wobble: tok.
  if (state.n !== undefined && state.n !== n) state.popAt = p.t;
  state.n = n;
  const age = state.popAt === undefined || p.reduced ? 9 : p.t - state.popAt;
  const pop = age < 0.9 ? 1 + 0.4 * Math.sin(age * 20) * Math.exp(-age * 6.5) : 1;
  c.save();
  disc(c, x, y, r);
  c.clip();
  if (n === 0) { c.fillStyle = ballColours[0]; c.fillRect(x - r, y - r, r * 2, r * 2); }
  else if (n <= 8) { c.fillStyle = ballColours[n]; c.fillRect(x - r, y - r, r * 2, r * 2); }
  else if (n <= 15) {
    c.fillStyle = ballColours[0];
    c.fillRect(x - r, y - r, r * 2, r * 2);
    c.fillStyle = ballColours[n - 8];
    const half = r * 0.62 * pop;   // the stripe
    c.fillRect(x - r, y - half, r * 2, half * 2);
  } else {
    const look = ballSpecials[n - 16];
    c.fillStyle = look.base;
    c.fillRect(x - r, y - r, r * 2, r * 2);
    c.fillStyle = look.mark;
    if (look.how === 'diagonal') { c.beginPath(); c.moveTo(x - r, y + r); c.lineTo(x + r, y - r); c.lineTo(x + r, y + r); c.closePath(); c.fill(); }
    else if (look.how === 'quarters') { c.fillRect(x, y - r, r, r); c.fillRect(x - r, y, r, r); }
    else if (look.how === 'band') { const half = r * 0.3 * pop; c.fillRect(x - r, y - half, r * 2, half * 2); }
    else { disc(c, x, y, r * 0.82); c.lineWidth = r * 0.14 * pop; c.strokeStyle = look.mark; c.stroke(); }
  }
  c.restore();
  if (n > 0) {
    c.save();
    disc(c, x, y, r * 0.58 * pop);
    c.fillStyle = '#faf3df';
    c.fill();
    c.fillStyle = '#2a3335';
    // As big as the white spot allows (measured on Jost Heavy's ink): one digit fills it, two digits still fit inside.
    c.font = `800 ${(r * (n > 9 ? 0.74 : 1) * pop).toFixed(1)}px ${numberFont}`;
    c.textAlign = 'center';
    c.textBaseline = 'alphabetic';
    // Centre on the ink of the digits themselves (the font's own line box sits low).
    const ink = c.measureText?.(String(n));
    const rise = ink?.actualBoundingBoxAscent, drop = ink?.actualBoundingBoxDescent;
    c.fillText(String(n), x, y + (Number.isFinite(rise) && Number.isFinite(drop) ? (rise - drop) / 2 : r * 0.3));
    c.restore();
  }
  // The shine.
  c.save();
  c.beginPath();
  c.arc(x, y, r * 0.8, Math.PI * 1.05, Math.PI * 1.4);
  c.lineWidth = r * 0.1;
  c.lineCap = 'round';
  c.strokeStyle = '#ffffff';
  c.globalAlpha = 0.55;
  c.stroke();
  c.restore();
}

// --- 2. Eyes: two oval eyes with a face that reacts ---------------------------------------------------------------------
// Looks: calm (the eyes follow the shuttle), squeezed "> <" (a hit, SHOCK, a GUST), worried (brows: FREEZE, BOMB, a point lost),
// surprised (taller eyes: BALLOON, the nets, BUMPER, TRAMPOLINE), happy "^ ^" (a point won). Each look is a number that eases
// toward its goal, so the face changes smoothly and never jumps.
const squeezeEffects = ['shock', 'wind'];
const worryEffects = ['freeze', 'bomb'];
const surpriseEffects = ['balloon', 'highNet', 'lowNet', 'bumper', 'trampoline'];
export function eyesMood(p) {
  const effect = p.effect;
  const lost = Boolean(p.flash && !p.flash.mine && p.flash.age < 1.1);
  const won = Boolean(p.flash?.mine && p.flash.age < 1.1);
  return {
    squeeze: (p.sinceHit < 0.16 || squeezeEffects.includes(effect) || p.shake > 0) ? 1 : 0,
    worry: (worryEffects.includes(effect) || lost) ? 1 : 0,
    surprise: surpriseEffects.includes(effect) ? 1 : 0,
    happy: won ? 1 : 0
  };
}

function eyes(c, p) {
  const { x, y, r } = p;
  const { state, dt } = step(p);
  const want = eyesMood(p);
  const ease = 1 - Math.exp(-dt * 14);
  for (const key of Object.keys(want)) state[key] = (state[key] ?? want[key]) + (want[key] - (state[key] ?? want[key])) * ease;
  // Blink now and then.
  const blink = !p.reduced && p.t % 4.3 < 0.12 ? 0.12 : 1;
  state.blink = (state.blink ?? 1) + (blink - (state.blink ?? 1)) * (1 - Math.exp(-dt * 40));
  // Where it looks: toward the shuttle, wandering when INVISIBLE hides it, darting when there are DECOYs.
  let look = p.toward ? { x: p.toward.dx, y: p.toward.dy } : { x: 0, y: -0.2 };
  if (!p.reduced && p.effect === 'invisible') look = { x: Math.sin(p.t * 1.7) * 60, y: Math.cos(p.t * 1.1) * 25 };
  if (!p.reduced && p.effect === 'decoy') look = { x: Math.sin(p.t * 7) * 60, y: Math.sin(p.t * 5.3) * 30 };
  const length = Math.hypot(look.x, look.y) || 1;
  const pull = clamp((p.toward?.dist ?? length) / 40, 0, 1);   // a shuttle right on top of the racket pulls the eyes less
  const goalX = look.x / length * pull, goalY = look.y / length * pull;
  const follow = 1 - Math.exp(-dt * 7);
  state.gx = (state.gx ?? goalX) + (goalX - (state.gx ?? goalX)) * follow;
  state.gy = (state.gy ?? goalY) + (goalY - (state.gy ?? goalY)) * follow;
  // The racket takes the picked colour; the eyes are the same colour, darker (or lighter on a dark racket).
  const body = p.colour ?? '#c7deba';
  const ink = tone(body, 0.5);
  disc(c, x, y, r);
  c.fillStyle = body;
  c.fill();
  const tall = 1 + 0.35 * state.surprise + 0.2 * state.happy;
  const open = clamp(1 - 2 * Math.max(state.squeeze, state.happy), 0, 1);
  const rx = r * 0.13 * (1 + 0.15 * state.surprise), ry = r * 0.21 * tall * state.blink * open;
  for (const side of [-1, 1]) {
    const ex = x + side * r * 0.3 + state.gx * r * 0.2;
    const ey = y - r * 0.02 + r * 0.1 * state.worry + state.gy * r * 0.17;
    if (open > 0.12) {
      c.beginPath();
      c.ellipse(ex, ey, rx, Math.max(ry, r * 0.02), 0, 0, TAU);
      c.fillStyle = ink;
      c.fill();
    }
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.strokeStyle = ink;
    c.lineWidth = r * 0.09;
    // Worried brows: slanted, the inner end higher.
    if (state.worry > 0.05) {
      c.save();
      c.globalAlpha *= state.worry;
      c.beginPath();
      c.moveTo(ex - side * r * 0.2, ey - r * 0.36);
      c.lineTo(ex + side * r * 0.2, ey - r * 0.24);
      c.stroke();
      c.restore();
    }
    // Squeezed ">" "<" and happy "^".
    if (state.squeeze > 0.05) {
      c.save();
      c.globalAlpha *= state.squeeze;
      c.beginPath();
      // ">" on the left, "<" on the right: the points face each other.
      c.moveTo(ex + side * r * 0.15, ey - r * 0.17);
      c.lineTo(ex - side * r * 0.12, ey);
      c.lineTo(ex + side * r * 0.15, ey + r * 0.17);
      c.stroke();
      c.restore();
    }
    if (state.happy > 0.05) {
      c.save();
      c.globalAlpha *= state.happy;
      c.beginPath();
      c.moveTo(ex - r * 0.17, ey + r * 0.08);
      c.quadraticCurveTo(ex, ey - r * 0.22, ex + r * 0.17, ey + r * 0.08);
      c.stroke();
      c.restore();
    }
  }
}

// --- 3. Swirl: two colours around the centre -------------------------------------------------------------------------
function swirl(c, p) {
  const { x, y, r } = p;
  const base = p.colour ?? '#c9dfc4';
  disc(c, x, y, r);
  c.fillStyle = base;
  c.fill();
  c.save();
  disc(c, x, y, r);
  c.clip();
  const turn = p.reduced ? 0 : p.t * 1.3;
  c.strokeStyle = tone(base, 0.3);
  c.lineWidth = r * 0.34;
  c.lineCap = 'butt';
  for (let arm = 0; arm < 3; arm++) {
    c.beginPath();
    for (let i = 0; i <= 40; i++) {
      const u = i / 40;
      const angle = turn + arm * TAU / 3 + u * 5.2;
      const radius = u * r * 1.15;
      c[i ? 'lineTo' : 'moveTo'](x + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
    }
    c.stroke();
  }
  c.restore();
}

// --- 4. Mini Court: a point lights one half --------------------------------------------------------------------------
function minicourt(c, p) {
  const { x, y, r } = p;
  const green = p.colour ?? '#5f8f78';
  disc(c, x, y, r);
  c.fillStyle = green;
  c.fill();
  const w = r * 1.5, h = r * 1.05, left = x - w / 2, top = y - h / 2;
  c.fillStyle = tint(green, 0.88, 0.7);
  c.fillRect(left, top, w, h);
  if (p.flash && p.flash.age < 0.9) {
    // The halves as the player sees them: their own on the left, the opponent's on the right.
    c.fillStyle = '#ffffff';
    c.globalAlpha = 0.85 * (1 - p.flash.age / 0.9);
    c.fillRect(p.flash.mine ? left : x, top, w / 2, h);
    c.globalAlpha = 1;
  }
  c.strokeStyle = green;
  c.lineWidth = r * 0.06;
  c.strokeRect(left, top, w, h);
  c.beginPath();
  c.moveTo(left, y);
  c.lineTo(left + w, y);
  c.moveTo(x, top);
  c.lineTo(x, top + h);
  c.stroke();
  c.fillStyle = '#2a3335';
  c.fillRect(x - r * 0.04, top - r * 0.08, r * 0.08, h + r * 0.16);   // the net
}

// --- 5. Eclipse: the moon slips across -------------------------------------------------------------------------------
function eclipse(c, p) {
  const { x, y, r } = p;
  disc(c, x, y, r);
  c.fillStyle = '#3f5878';
  c.fill();
  c.save();
  disc(c, x, y, r);
  c.clip();
  const slide = p.reduced ? 0.45 : Math.sin(p.t * 0.7);
  disc(c, x, y, r * 0.55);
  c.fillStyle = '#f0dfb8';
  c.fill();
  disc(c, x + slide * r * 0.62, y - r * 0.08, r * 0.52);
  c.fillStyle = '#3f5878';
  c.fill();
  c.fillStyle = '#f0dfb8';
  for (const [sx, sy, size] of [[-0.62, -0.5, 0.06], [0.6, -0.55, 0.05], [-0.7, 0.35, 0.05], [0.55, 0.6, 0.07], [0.1, -0.82, 0.04]]) {
    c.globalAlpha = p.reduced ? 0.9 : 0.55 + 0.45 * Math.sin(p.t * 2 + sx * 9);
    disc(c, x + sx * r, y + sy * r, r * size);
    c.fill();
  }
  c.restore();
}

// --- 6. Compass: the needle points at the shuttle ---------------------------------------------------------------------
function compass(c, p) {
  const { x, y, r } = p;
  const { state, dt } = step(p);
  disc(c, x, y, r);
  c.fillStyle = p.colour ?? '#ecdcb8';
  c.fill();
  c.lineWidth = r * 0.12;
  c.strokeStyle = tone(p.colour ?? '#ecdcb8', 0.2);
  disc(c, x, y, r * 0.9);
  c.stroke();
  c.lineWidth = r * 0.05;
  c.strokeStyle = tone(p.colour ?? '#ecdcb8', 0.38);
  for (let i = 0; i < 12; i++) {
    const a = i * TAU / 12, inner = i % 3 ? r * 0.7 : r * 0.62;
    c.beginPath();
    c.moveTo(x + Math.cos(a) * inner, y + Math.sin(a) * inner);
    c.lineTo(x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78);
    c.stroke();
  }
  const wanted = p.toward ? Math.atan2(p.toward.dy, p.toward.dx) : (p.reduced ? -Math.PI / 2 : -Math.PI / 2 + Math.sin(p.t * 0.8) * 0.5);
  state.needle = state.needle === undefined ? wanted : turnTo(state.needle, wanted, Math.min(1, dt * 10));
  const a = state.needle, long = r * 0.74, wide = r * 0.17;
  const tip = (angle, length) => [x + Math.cos(angle) * length, y + Math.sin(angle) * length];
  for (const [angle, colour] of [[a, '#c75b4f'], [a + Math.PI, '#4a8a8f']]) {
    const [tx, ty] = tip(angle, long);
    c.beginPath();
    c.moveTo(tx, ty);
    c.lineTo(x + Math.cos(angle + Math.PI / 2) * wide, y + Math.sin(angle + Math.PI / 2) * wide);
    c.lineTo(x + Math.cos(angle - Math.PI / 2) * wide, y + Math.sin(angle - Math.PI / 2) * wide);
    c.closePath();
    c.fillStyle = colour;
    c.fill();
  }
  disc(c, x, y, r * 0.09);
  c.fillStyle = '#2a3335';
  c.fill();
}

function circleRings(r) {
  const ring = [];
  for (let i = 0; i < 40; i++) ring.push({ x: Math.cos(i * TAU / 40) * r, y: Math.sin(i * TAU / 40) * r });
  return [ring];
}

// --- 7. Flame: a tail along the way the racket has just come, and fire licking all the way round -----------------------
// The tail follows the real path (so it always trails behind) and splits into three tongues; a racket that holds still
// has none. All of it is outside the circle: the hitbox is the plain circle, and the game draws its ring over this.
const trailSeconds = 0.9;     // how long the way is remembered
const swingSeconds = 0.16;    // the movement in this window is how long the tail wants to be
const retract = 0.17;         // after a swing the tail draws back in over about this time, never all at once
const trailLength = 4.2;   // in radii, measured along the path from the centre

// Points are kept in radii and in screen directions, so the copy drawn past the court edge (other units, same moment)
// can use the same path. Returns the path from the racket backwards, as offsets from its centre, and keeps in
// state.reach how much of it (in radii) is alight.
export function flameTrail(state, p) {
  const flip = p.mirror ? -1 : 1;
  let path = state.path ?? [];
  const head = path[0];
  let jumped = false;
  if (p.demo) {   // a still picture in a list: pretend it came straight from behind
    const speed = Math.hypot(p.vx || 0, p.vy || 0) || 1;
    path = Array.from({ length: 12 }, (_, i) => ({ t: p.t - i * 0.02, x: -(p.vx || 0) * flip / speed * i * 0.4, y: -(p.vy || 0) / speed * i * 0.4 }));
    state.reach = trailLength;
  } else if (!head || p.t > head.t) {
    const point = { t: p.t, x: p.x * flip / p.r, y: p.y / p.r };
    jumped = Boolean(head) && (p.t - head.t > 0.25 || Math.hypot(point.x - head.x, point.y - head.y) > 12);
    path = [point, ...(jumped ? [] : path.filter(old => p.t - old.t <= trailSeconds))];
    let recent = 0;
    for (let i = 1; i < path.length && p.t - path[i].t <= swingSeconds; i++) recent += Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y);
    const kept = jumped || !head ? 0 : (state.reach ?? 0) * Math.exp(-(p.t - head.t) / retract);
    state.reach = Math.min(trailLength, Math.max(recent, kept));
  }
  state.path = path;
  return path.map(point => ({ x: point.x - path[0].x, y: point.y - path[0].y }));
}

// The path cut to trailLength and resampled evenly; `length` is how much of it there is.
function spine(points, reach, count = 16) {
  const at = [0];
  for (let i = 1; i < points.length; i++) at.push(at[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y));
  const length = Math.min(reach, at[at.length - 1] ?? 0);
  const out = [];
  for (let i = 0, j = 1; i < count; i++) {
    const want = length * i / (count - 1);
    while (j < points.length - 1 && at[j] < want) j++;
    const from = points[j - 1] ?? { x: 0, y: 0 }, to = points[j] ?? from;
    const u = clamp((want - (at[j - 1] ?? 0)) / ((at[j] - at[j - 1]) || 1), 0, 1);
    out.push({ x: from.x + (to.x - from.x) * u, y: from.y + (to.y - from.y) * u });
  }
  return { out, length };
}

function flameTail(c, p, points) {
  const { out, length } = spine(points, p.reach);
  const strength = clamp((length - 0.3) / 2, 0, 1);
  if (!strength) return;
  const { x, y, r, t } = p;
  const last = out.length - 1;
  const alpha = c.globalAlpha;
  c.globalAlpha = alpha * strength;
  for (const [colour, wide, long] of [['#d9622f', 1, 1], ['#f09a50', 0.64, 0.8], ['#ffd27f', 0.3, 0.52]]) {
    c.fillStyle = colour;
    for (const [side, reach, phase] of [[1, 0.68, 2.2], [-1, 0.78, 4.1], [0, 1, 0]]) {
      const left = [], right = [];
      const end = Math.max(2, Math.round(last * reach * long));
      for (let i = 0; i <= end; i++) {
        const u = i / end;
        const before = out[Math.max(0, i - 2)], after = out[Math.min(last, i + 2)];
        const dx = after.x - before.x, dy = after.y - before.y, d = Math.hypot(dx, dy) || 1;
        const nx = -dy / d, ny = dx / d;
        // The outer tongues part from the middle one as they go, and every tongue wags more toward its tip.
        const shift = side * 0.95 * Math.sin(Math.min(1, u * 1.25) * Math.PI / 2) + Math.sin(t * 19 - u * 6 + phase) * 0.2 * u;
        const half = (side ? 0.34 : 0.72) * wide * Math.pow(1 - u, 0.85);
        const px = out[i].x + nx * shift, py = out[i].y + ny * shift;
        left.push([x + (px + nx * half) * r, y + (py + ny * half) * r]);
        right.push([x + (px - nx * half) * r, y + (py - ny * half) * r]);
      }
      c.beginPath();
      [...left, ...right.reverse()].forEach(([px, py], i) => c[i ? 'lineTo' : 'moveTo'](px, py));
      c.closePath();
      c.fill();
    }
  }
  c.globalAlpha = alpha;
}

function flame(c, p) {
  const { x, y, r } = p;
  const { state } = step(p);
  const speed = Math.hypot(p.vx || 0, p.vy || 0);
  state.heat = state.heat === undefined ? 0.62 : state.heat + (clamp(0.62 + speed / 1100, 0.62, 1) - state.heat) * 0.12;
  const heat = state.heat, t = p.reduced ? 0 : p.t, alpha = c.globalAlpha;
  const flip = p.mirror ? -1 : 1;
  // Fire licking around the rim, a little taller on the side the tail goes.
  const lean = (state.leanX ?? 0), leanY = (state.leanY ?? -0.5);
  state.leanX = (state.leanX ?? 0) + (-(p.vx || 0) * flip / 900 - (state.leanX ?? 0)) * 0.15;
  state.leanY = (state.leanY ?? -0.5) + (-(p.vy || 0) / 900 - 0.5 - (state.leanY ?? -0.5)) * 0.15;
  const count = 20;
  for (const [colour, long, wide, phase] of [['#d9622f', 1, 1, 0], ['#f09a50', 0.68, 0.75, 2.1]]) {
    c.fillStyle = colour;
    c.globalAlpha = alpha * 0.92;
    for (let i = 0; i < count; i++) {
      const base = i * TAU / count;
      const nx = Math.cos(base), ny = Math.sin(base);
      const flicker = 0.7 + 0.3 * Math.sin(t * (9 + (i % 4) * 3.3) + i * 1.9 + phase);
      const length = r * (0.3 + 0.3 * heat) * flicker * long * (1 + 0.3 * Math.max(0, nx * lean + ny * leanY));
      const half = (TAU / count) * 0.8 * wide;
      const sway = Math.sin(t * 12 + i * 2.3 + phase) * r * 0.06;
      let tx = nx + lean * 0.5, ty = ny + leanY * 0.5;
      const tl = Math.hypot(tx, ty) || 1;
      tx /= tl; ty /= tl;
      const bx1 = x + Math.cos(base - half) * r * 0.94, by1 = y + Math.sin(base - half) * r * 0.94;
      const bx2 = x + Math.cos(base + half) * r * 0.94, by2 = y + Math.sin(base + half) * r * 0.94;
      const mx = x + nx * r, my = y + ny * r;
      c.beginPath();
      c.moveTo(bx1, by1);
      c.quadraticCurveTo(mx + tx * length * 0.5 + sway - ny * r * 0.07, my + ty * length * 0.5, mx + tx * length + sway, my + ty * length);
      c.quadraticCurveTo(mx + tx * length * 0.5 + sway + ny * r * 0.07, my + ty * length * 0.5, bx2, by2);
      c.closePath();
      c.fill();
    }
  }
  c.globalAlpha = alpha;
  const points = flameTrail(state, p);
  if (!p.reduced) flameTail(c, { ...p, reach: state.reach ?? 0 }, points);
  // HOT POTATO's body and glowing rim on top (without the shuttle's own tail).
  drawHotShuttle(c, {
    x, y, rings: circleRings(r * 0.96), size: r * 0.95,
    heat, t, ink: p.ink, tail: false
  });
  // Inside the disc: a flame of its own, short tongues around a glowing core, in the colours of the fire outside.
  c.save();
  disc(c, x, y, r * 0.93);
  c.clip();
  const glow = c.createRadialGradient(x, y, 0, x, y, r * 0.8);
  glow.addColorStop(0, 'rgba(255, 224, 140, 0.95)');
  glow.addColorStop(0.45, 'rgba(240, 154, 80, 0.55)');
  glow.addColorStop(1, 'rgba(217, 98, 47, 0)');
  c.fillStyle = glow;
  c.fillRect(x - r, y - r, r * 2, r * 2);
  const inner = 9;
  for (const [colour, scale, phase] of [['#f09a50', 1, 0], ['#ffd27f', 0.6, 2.4]]) {
    c.fillStyle = colour;
    c.globalAlpha = alpha * 0.9;
    for (let i = 0; i < inner; i++) {
      const base = i * TAU / inner + 0.3 + (scale < 1 ? 0.35 : 0);
      const nx = Math.cos(base), ny = Math.sin(base);
      const flicker = 0.7 + 0.3 * Math.sin(t * (8 + (i % 3) * 3.7) + i * 2.1 + phase);
      const length = r * (0.3 + 0.2 * heat) * flicker * scale;
      const half = TAU / inner * 0.4 * (scale < 1 ? 0.8 : 1);
      const from = r * 0.2;
      const tx = nx + lean * 0.25, ty = ny + leanY * 0.25;
      const tl = Math.hypot(tx, ty) || 1;
      c.beginPath();
      c.moveTo(x + Math.cos(base - half) * from, y + Math.sin(base - half) * from);
      c.quadraticCurveTo(x + nx * (from + length * 0.5) + tx / tl * length * 0.2, y + ny * (from + length * 0.5) + ty / tl * length * 0.2, x + nx * (from + length) + tx / tl * length * 0.3, y + ny * (from + length) + ty / tl * length * 0.3);
      c.quadraticCurveTo(x + nx * (from + length * 0.5) + tx / tl * length * 0.2, y + ny * (from + length * 0.5) + ty / tl * length * 0.2, x + Math.cos(base + half) * from, y + Math.sin(base + half) * from);
      c.closePath();
      c.fill();
    }
  }
  c.restore();
  c.globalAlpha = alpha;
}

// --- 8. Golden Wings: wings outside a golden racket ---------------------------------------------------------------------
function wings(c, p) {
  const { x, y, r } = p;
  const beat = p.reduced ? 0 : Math.sin(p.t * 3.2) * r * 0.12 - (p.sinceHit < 0.25 ? r * 0.4 * (1 - p.sinceHit / 0.25) : 0);
  c.save();
  c.globalAlpha *= 0.7;   // see-through, so they are never mistaken for the part that hits
  for (const side of [-1, 1]) {
    for (const [reach, rise, colour] of [[1.5, -0.55, '#f3e0b0'], [1.38, -0.27, '#ead08e'], [1.26, 0.02, '#e0bf72']]) {
      c.beginPath();
      c.moveTo(x + side * r * 0.85, y - r * 0.15);
      c.lineTo(x + side * r * reach, y + r * rise + beat);
      c.lineTo(x + side * r * (reach - 0.22), y + r * (rise + 0.38) + beat * 0.6);
      c.lineTo(x + side * r * 0.8, y + r * 0.22);
      c.closePath();
      c.fillStyle = colour;
      c.fill();
      c.lineWidth = r * 0.05;
      c.strokeStyle = '#b08a45';
      c.stroke();
    }
  }
  c.restore();
  disc(c, x, y, r);
  c.fillStyle = '#e0b765';
  c.fill();
  c.lineWidth = r * 0.08;
  c.strokeStyle = '#b08a45';
  disc(c, x, y, r * 0.8);
  c.stroke();
  c.beginPath();
  c.moveTo(x, y - r * 0.4);
  c.lineTo(x + r * 0.3, y);
  c.lineTo(x, y + r * 0.4);
  c.lineTo(x - r * 0.3, y);
  c.closePath();
  c.fillStyle = '#f3e0b0';
  c.fill();
  c.stroke();
}

// --- Mint Court: a tiny rally struck into the metal of each Daily medal -----------------------------------------------
const metals = [
  { light: '#fff2b9', rim: '#af7828', deep: '#6d491d', mid: '#d59d38' },
  { light: '#fafbf7', rim: '#8799a2', deep: '#405660', mid: '#a4b3bc' },
  { light: '#ffd6a4', rim: '#ac5f3c', deep: '#6d3829', mid: '#c0774c' }
];

function mintCourt(c, p, rank) {
  const m = metals[rank - 1], base = rankAccent(rank);
  const { state, dt } = step(p);
  // A hit speeds up the rally without teleporting the little shuttle. The same frame may be drawn twice at a court edge.
  const kick = p.reduced ? 0 : clamp(1 - p.sinceHit / 0.32, 0, 1);
  state.rally = ((state.rally ?? 0.37) + dt * (0.85 + kick * 3.5)) % 2;
  const phase = p.reduced ? 0.73 : state.rally;
  const across = 1 - 2 * Math.abs(1 - phase);
  const age = !p.reduced && p.flash?.mine ? p.flash.age : 9;
  const jump = age < 0.52 ? Math.abs(Math.sin(age * TAU / 0.52)) * (1 - age / 0.52) : 0;

  c.translate(p.x, p.y);
  c.scale(p.r / 100, p.r / 100);
  const dot = (x, y, r, fill) => { disc(c, x, y, r); c.fillStyle = fill; c.fill(); };
  dot(0, 0, 100, m.rim);
  dot(0, -3, 97, base);
  c.lineWidth = 7;
  c.lineCap = 'round';
  c.beginPath(); c.arc(0, 0, 93, 3.12, 5.03); c.strokeStyle = m.light; c.stroke();
  c.beginPath(); c.arc(0, 0, 93, 0.15, 1.45); c.strokeStyle = m.mid; c.stroke();
  dot(0, 2, 83, m.light);
  dot(0, -1, 83, m.rim);
  dot(0, 1, 80, base);
  c.save();
  disc(c, 0, 0, 78);
  c.clip();
  c.fillStyle = m.mid;
  c.fillRect(-80, 35, 160, 45);
  c.fillStyle = m.deep;
  c.fillRect(-80, 32, 160, 6);
  c.fillRect(-3, -7, 6, 42);
  c.fillRect(-10, -10, 20, 6);
  for (const side of [-1, 1]) {
    const y = 4 - 5 * side * across - 16 * jump;
    dot(42 * side, y, 18, m.deep);
    dot(42 * side, y, 12, side < 0 ? m.light : m.mid);
  }
  c.save();
  // At each end one tip just touches the racket, even while both rackets jump.
  const lift = 1 - across * across;
  c.translate(42 * across, -35 - 16 * jump - lift * (17 - 9 * jump + 5 * kick));
  c.rotate(phase * TAU / 3);
  c.beginPath();
  c.moveTo(0, 16); c.lineTo(-8 * Math.sqrt(3), -8); c.lineTo(8 * Math.sqrt(3), -8); c.closePath();
  c.fillStyle = m.deep;
  c.fill();
  c.restore();

  // The engraved place stays legible when the court is mirrored or the score changes.
  c.font = '800 40px ' + numberFont;
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  c.fillStyle = m.light;
  c.fillText(String(rank), 0, 73);
  c.fillStyle = m.deep;
  c.fillText(String(rank), 0, 71);
  for (const side of [-1, 1]) dot(27 * side, 57, 3, m.rim);
  c.restore();

  // A quick, narrow reflection, occasionally and on a point. Keep it inside the hitbox.
  const sweep = age < 0.6 ? age / 0.6 : (p.t % 4.8) / 0.72;
  if (!p.reduced && sweep < 1) {
    disc(c, 0, 0, 96);
    c.clip();
    c.rotate(0.52);
    c.globalAlpha *= age < 0.6 ? 0.42 : 0.24;
    c.fillStyle = m.light;
    const x = 252 * sweep - 126;
    c.fillRect(x - 20, -100, 29, 200);
    c.fillRect(x + 18, -100, 7, 200);
  }
}

const drawers = { billiard, eyes, swirl, minicourt, eclipse, compass, flame, wings };
for (const { id, dailyRank } of dailyMedals) drawers[id] = (c, p) => mintCourt(c, p, dailyRank);

export const skinIds = Object.keys(drawers);

// Draws the skin (the body, and any decoration around it). The game draws the hitbox ring after this.
export function drawSkin(c, id, p) {
  const draw = drawers[id];
  if (!draw) return false;
  c.save();
  if (p.mirror) { c.translate(p.x, 0); c.scale(-1, 1); c.translate(-p.x, 0); }
  draw(c, { sinceHit: 9, ...p });
  c.restore();
  return true;
}
