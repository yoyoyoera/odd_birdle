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

function billiard(c, p) {
  const { x, y, r } = p;
  const n = clamp(Math.floor(p.score || 0), 0, 20);
  c.save();
  disc(c, x, y, r);
  c.clip();
  if (n === 0) { c.fillStyle = ballColours[0]; c.fillRect(x - r, y - r, r * 2, r * 2); }
  else if (n <= 8) { c.fillStyle = ballColours[n]; c.fillRect(x - r, y - r, r * 2, r * 2); }
  else if (n <= 15) {
    c.fillStyle = ballColours[0];
    c.fillRect(x - r, y - r, r * 2, r * 2);
    c.fillStyle = ballColours[n - 8];
    c.fillRect(x - r, y - r * 0.5, r * 2, r);   // the stripe
  } else {
    const look = ballSpecials[n - 16];
    c.fillStyle = look.base;
    c.fillRect(x - r, y - r, r * 2, r * 2);
    c.fillStyle = look.mark;
    if (look.how === 'diagonal') { c.beginPath(); c.moveTo(x - r, y + r); c.lineTo(x + r, y - r); c.lineTo(x + r, y + r); c.closePath(); c.fill(); }
    else if (look.how === 'quarters') { c.fillRect(x, y - r, r, r); c.fillRect(x - r, y, r, r); }
    else if (look.how === 'band') c.fillRect(x - r, y - r * 0.22, r * 2, r * 0.44);
    else { disc(c, x, y, r * 0.82); c.lineWidth = r * 0.14; c.strokeStyle = look.mark; c.stroke(); }
  }
  c.restore();
  if (n > 0) {
    c.save();
    disc(c, x, y, r * 0.44);
    c.fillStyle = '#faf3df';
    c.fill();
    c.fillStyle = '#2a3335';
    c.font = `700 ${(r * (n > 9 ? 0.5 : 0.62)).toFixed(1)}px system-ui, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(String(n), x, y + r * 0.04);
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

// --- 2. Eyes: two eyes, like the crowd watching the shuttle (no body, just the two eyes) ------------------------------------
function eyes(c, p) {
  const { x, y, r } = p;
  const { state, dt } = step(p);
  // Wide open when the shuttle is close or a point was just won, half closed when it is far, shut for a blink or a hit.
  let open = p.toward ? clamp(1.15 - p.toward.dist / 420, 0.5, 1) : 0.62;
  if (p.flash?.mine && p.flash.age < 0.7) open = 1;
  if (p.sinceHit < 0.14) open = 0.1;
  if (!p.reduced && p.t % 4.3 < 0.12) open = 0.06;
  state.open = state.open === undefined ? open : state.open + (open - state.open) * Math.min(1, dt * 20);
  const look = p.toward ? { x: p.toward.dx, y: p.toward.dy } : { x: 0, y: -0.2 };
  const length = Math.hypot(look.x, look.y) || 1;
  state.gx = (state.gx ?? 0) + (look.x / length - (state.gx ?? 0)) * Math.min(1, dt * 9);
  state.gy = (state.gy ?? 0) + (look.y / length - (state.gy ?? 0)) * Math.min(1, dt * 9);
  const rx = r * 0.46;
  for (const side of [-1, 1]) {
    const ex = x + side * r * 0.5;
    const ry = Math.max(rx * 0.1, r * 0.8 * clamp(state.open, 0, 1));
    c.save();
    c.beginPath();
    c.ellipse(ex, y, rx, ry, 0, 0, TAU);
    c.fillStyle = '#ffffff';
    c.fill();
    c.clip();
    const pupil = rx * (0.5 + 0.12 * clamp(state.open - 0.5, 0, 0.5));
    const px = ex + state.gx * (rx - pupil) * 0.9, py = y + state.gy * Math.max(0, ry - pupil) * 0.9;
    disc(c, px, py, pupil);
    c.fillStyle = p.colour ?? '#2a3335';
    c.fill();
    disc(c, px - pupil * 0.3, py - pupil * 0.35, pupil * 0.25);
    c.fillStyle = '#ffffff';
    c.fill();
    c.restore();
    c.beginPath();
    c.ellipse(ex, y, rx, ry, 0, 0, TAU);
    c.lineWidth = r * 0.08;
    c.strokeStyle = p.ink;
    c.stroke();
  }
}

// --- 3. Swirl: two colours around the centre -------------------------------------------------------------------------
function swirl(c, p) {
  const { x, y, r } = p;
  disc(c, x, y, r);
  c.fillStyle = '#d8d3a8';
  c.fill();
  c.save();
  disc(c, x, y, r);
  c.clip();
  const turn = p.reduced ? 0 : p.t * 1.3;
  c.strokeStyle = p.colour ?? '#5f8f78';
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
  c.fillStyle = '#e9ddb4';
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
  c.strokeStyle = '#b89a68';
  disc(c, x, y, r * 0.9);
  c.stroke();
  c.lineWidth = r * 0.05;
  c.strokeStyle = '#8a7048';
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

// --- 7. Flame: the same fire as HOT POTATO's shuttle, lit by how fast the racket moves --------------------------------
function circleRings(r) {
  const ring = [];
  for (let i = 0; i < 40; i++) ring.push({ x: Math.cos(i * TAU / 40) * r, y: Math.sin(i * TAU / 40) * r });
  return [ring];
}
function flame(c, p) {
  const { state } = step(p);
  state.move ??= { angle: -Math.PI / 2, spin: 0, time: undefined };
  const speed = Math.hypot(p.vx || 0, p.vy || 0);
  state.heat = state.heat === undefined ? 0.62 : state.heat + (clamp(0.62 + speed / 1100, 0.62, 1) - state.heat) * 0.12;
  drawHotShuttle(c, {
    x: p.x, y: p.y, rings: circleRings(p.r * 0.96), size: p.r * 0.95, vx: p.vx || 0, vy: p.vy || 0,
    heat: state.heat, t: p.reduced ? 0 : p.t, ink: p.ink, move: state.move
  });
  // A small flame on the body, so it still reads as a flame when the tail is short.
  const { x, y, r } = p;
  const sway = p.reduced ? 0 : Math.sin(p.t * 9) * r * 0.05;
  for (const [scale, colour] of [[1, '#e8905a'], [0.58, '#ffd27f']]) {
    c.beginPath();
    c.moveTo(x, y - r * 0.62 * scale);
    c.quadraticCurveTo(x + r * 0.5 * scale + sway, y - r * 0.05 * scale, x + r * 0.3 * scale, y + r * 0.42 * scale);
    c.quadraticCurveTo(x, y + r * 0.62 * scale, x - r * 0.3 * scale, y + r * 0.42 * scale);
    c.quadraticCurveTo(x - r * 0.5 * scale + sway, y - r * 0.05 * scale, x, y - r * 0.62 * scale);
    c.closePath();
    c.fillStyle = colour;
    c.fill();
  }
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

const drawers = { billiard, eyes, swirl, minicourt, eclipse, compass, flame, wings };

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
