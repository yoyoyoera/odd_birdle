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
  const ink = p.colour ?? '#1a6a3b';
  disc(c, x, y, r);
  const pale = [1, 3, 5].map(i => Math.round(parseInt(ink.slice(i, i + 2), 16) * 0.22 + 255 * 0.78));
  c.fillStyle = `rgb(${pale})`;
  c.fill();
  const tall = 1 + 0.35 * state.surprise + 0.2 * state.happy;
  const open = clamp(1 - state.squeeze - state.happy * 0.9, 0, 1);
  const rx = r * 0.17 * (1 + 0.15 * state.surprise), ry = r * 0.28 * tall * state.blink * open;
  for (const side of [-1, 1]) {
    const ex = x + side * r * 0.3 + state.gx * r * 0.2;
    const ey = y - r * 0.02 + r * 0.1 * state.worry + state.gy * r * 0.17;
    if (open > 0.04) {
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
      c.moveTo(ex - side * r * 0.15, ey - r * 0.17);
      c.lineTo(ex + side * r * 0.12, ey);
      c.lineTo(ex - side * r * 0.15, ey + r * 0.17);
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

// --- 7. Flame: fire all around the racket, like HOT POTATO's burning shuttle, hotter the faster you swing --------------------
// Tongues of fire stand around the whole rim and lean away from the way the racket moves (and up, as fire does). They are only
// decoration outside the circle: the hitbox is still the plain circle, and the game draws its ring over this.
function flame(c, p) {
  const { x, y, r } = p;
  const { state } = step(p);
  const speed = Math.hypot(p.vx || 0, p.vy || 0);
  state.heat = state.heat === undefined ? 0.62 : state.heat + (clamp(0.62 + speed / 1100, 0.62, 1) - state.heat) * 0.12;
  const heat = state.heat, t = p.reduced ? 0 : p.t;
  // The drift of the tongues, in the way the player sees it (the court may be drawn flipped).
  const flip = p.mirror ? -1 : 1;
  let dx = -(p.vx || 0) * flip / 900, dy = -(p.vy || 0) / 900 - 0.55;
  const drift = Math.hypot(dx, dy);
  if (drift > 1.3) { dx *= 1.3 / drift; dy *= 1.3 / drift; }
  state.dx = state.dx === undefined ? dx : state.dx + (dx - state.dx) * 0.15;
  state.dy = state.dy === undefined ? dy : state.dy + (dy - state.dy) * 0.15;
  const count = 13, alpha = c.globalAlpha;
  for (const [colour, long, wide, phase, fade] of [['#d9622f', 1, 1, 0, 0.9], ['#f09a50', 0.72, 0.8, 2.1, 0.92], ['#ffd27f', 0.42, 0.55, 4.2, 0.95]]) {
    c.fillStyle = colour;
    c.globalAlpha = alpha * fade;
    for (let i = 0; i < count; i++) {
      const base = i * TAU / count + 0.2;
      const nx = Math.cos(base), ny = Math.sin(base);
      // Each tongue flickers on its own, and the ones on the way-the-fire-leans side stretch the most.
      const flicker = 0.72 + 0.28 * Math.sin(t * (8 + (i % 4) * 3.1) + i * 1.9 + phase);
      const lean = clamp(0.62 + 0.5 * (nx * state.dx + ny * state.dy) / 0.9, 0.55, 1.3);
      const length = r * (0.7 + 0.9 * heat) * flicker * lean * long;
      const half = (TAU / count) * 0.95 * wide;
      const sway = Math.sin(t * 11 + i * 2.3 + phase) * r * 0.1;
      let tx = nx * 0.55 + state.dx * 0.85, ty = ny * 0.55 + state.dy * 0.85;
      const tl = Math.hypot(tx, ty) || 1;
      tx /= tl; ty /= tl;
      const a1 = base - half, a2 = base + half;
      const bx1 = x + Math.cos(a1) * r * 0.92, by1 = y + Math.sin(a1) * r * 0.92;
      const bx2 = x + Math.cos(a2) * r * 0.92, by2 = y + Math.sin(a2) * r * 0.92;
      const mx = x + nx * r, my = y + ny * r;
      c.beginPath();
      c.moveTo(bx1, by1);
      c.quadraticCurveTo(mx + tx * length * 0.5 + sway - ny * r * 0.1, my + ty * length * 0.5 - sway * 0.5, mx + tx * length + sway, my + ty * length);
      c.quadraticCurveTo(mx + tx * length * 0.5 + sway + ny * r * 0.1, my + ty * length * 0.5 - sway * 0.5, bx2, by2);
      c.closePath();
      c.fill();
    }
  }
  c.globalAlpha = alpha;
  // A few square sparks drifting up.
  for (let i = 0; i < Math.round(heat * 5); i++) {
    const age = (t * 1.6 + i * 0.37) % 1, ang = i * 2.4 + 0.7, s = r * 0.1 * (1 - age) + 1;
    c.globalAlpha = alpha * (1 - age);
    c.fillStyle = i % 2 ? '#f09a50' : '#d9622f';
    c.fillRect(x + Math.cos(ang) * r * 1.1 + state.dx * r * age * 1.6 - s / 2, y + Math.sin(ang) * r * 1.1 + state.dy * r * age * 1.6 - s / 2, s, s);
  }
  c.globalAlpha = alpha;
  // The racket itself, a hot disc with a bright rim.
  disc(c, x, y, r);
  c.fillStyle = '#b8431f';
  c.fill();
  disc(c, x, y, r * 0.62);
  c.fillStyle = '#e8803f';
  c.fill();
  disc(c, x, y, r * 0.3);
  c.fillStyle = '#ffd27f';
  c.fill();
  disc(c, x, y, r * 0.97);
  c.lineWidth = r * (0.08 + 0.1 * heat);
  c.strokeStyle = '#f09a50';
  c.stroke();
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
