// How each background is drawn (the list and prices are in rackets.js). A background only changes what is behind and over the
// court on the owner's own screen; it never touches play, and it stays calm so the shuttle is always easy to follow.
// Two layers: 'scenery' is painted inside the stands (after the wall, before the people), 'overlay' over the whole court (after
// the net, before the rackets and the shuttle). `p`:
//   t        seconds
//   lead     my score minus theirs (0 when level)
//   state    an object the background keeps between frames
//   reduced  no movement of its own
//   half     0 for the left half of the court, 1 for the right (a background belongs to one half)
//   area     the part of the screen the overlay covers, in court units: { x0, y0, x1, y1 } (the strips beside the court too)
//   floor    where the floor line is
const TAU = Math.PI * 2;
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

const windows = [0, 1, 2, 3, 4, 5].map(k => ({ x: 46 + k * 130, w: 124 }));

// --- Weather: sun while you lead, cloud when it is level, rain when you are behind --------------------------------------
// It lives on the owner's half of the court (`half` 0 is the left one, 1 the right) and reads the score from that player's side, so
// two players with weather see their own sky each. The things that happen: a point for you bursts the sun open; a point against
// you cracks lightning; going from rain back to sun lifts a rainbow; the spectators open umbrellas in the rain and put on
// sunglasses in the sun; behind by a lot, the rain turns into a storm.
const smooth = u => { const x = clamp(u, 0, 1); return x * x * (3 - 2 * x); };

function weatherNow(p) {
  const state = p.state;
  if (state.stamp === p.t && state.w) return state.w;   // every layer of one frame shares one update
  const goal = p.lead > 0 ? 'sun' : p.lead < 0 ? 'rain' : 'cloud';
  const dt = state.t === undefined ? 1 : clamp(p.t - state.t, 0, 0.1);
  if (state.last !== undefined) {
    const change = p.lead - state.last;
    if (change === 1) state.sunAt = p.t;
    else if (change === -1) state.zapAt = p.t;
  }
  if (state.goal === 'rain' && goal === 'sun') state.rainbowAt = p.t;
  state.last = p.lead;
  state.goal = goal;
  state.t = p.t;
  state.stamp = p.t;
  const w = state.w ??= { sun: goal === 'sun' ? 1 : 0, cloud: goal === 'cloud' ? 1 : 0, rain: goal === 'rain' ? 1 : 0 };
  const step = Math.min(1, dt * 1.6);   // about a second and a half to turn
  for (const key of Object.keys(w)) w[key] += ((key === goal ? 1 : 0) - w[key]) * step;
  state.storm = clamp((-p.lead - 1) / 3, 0, 1) * w.rain;
  return w;
}
const ageOf = (p, at) => (at === undefined ? Infinity : p.t - at);

const sunWindow = p => (p.half ? 4 : 1);

function weatherScenery(c, p) {
  const w = weatherNow(p);
  const t = p.reduced ? 0 : p.t;
  const zap = ageOf(p, p.state.zapAt), burst = ageOf(p, p.state.sunAt), bow = ageOf(p, p.state.rainbowAt);
  for (const [index, win] of windows.entries()) {
    c.save();
    c.beginPath();
    c.rect(win.x, 6, win.w, 118);
    c.clip();
    // The sky in each window: pale blue, grey, or slate, mixed by how the weather is turning.
    const sky = c.createLinearGradient(0, 6, 0, 124);
    sky.addColorStop(0, `rgb(${Math.round(190 * w.sun + 178 * w.cloud + 96 * w.rain)}, ${Math.round(224 * w.sun + 184 * w.cloud + 112 * w.rain)}, ${Math.round(240 * w.sun + 190 * w.cloud + 130 * w.rain)})`);
    sky.addColorStop(1, `rgb(${Math.round(232 * w.sun + 214 * w.cloud + 140 * w.rain)}, ${Math.round(238 * w.sun + 218 * w.cloud + 152 * w.rain)}, ${Math.round(236 * w.sun + 220 * w.cloud + 164 * w.rain)})`);
    c.globalAlpha = 1;
    c.fillStyle = sky;
    c.fillRect(win.x, 6, win.w, 118);
    if (w.sun > 0.02 && index === sunWindow(p)) {
      const cx = win.x + 62, cy = 44;
      // Slow rays turning round the sun, and a swell when you score.
      const swell = 1 + 0.5 * Math.max(0, 1 - burst / 0.9);
      c.globalAlpha = 0.5 * w.sun;
      c.fillStyle = '#fff0a8';
      for (let k = 0; k < 10; k++) {
        const angle = t * 0.25 + k * TAU / 10;
        c.beginPath();
        c.moveTo(cx, cy);
        c.lineTo(cx + Math.cos(angle - 0.09) * 90 * swell, cy + Math.sin(angle - 0.09) * 90 * swell);
        c.lineTo(cx + Math.cos(angle + 0.09) * 90 * swell, cy + Math.sin(angle + 0.09) * 90 * swell);
        c.closePath();
        c.fill();
      }
      const glow = c.createRadialGradient(cx, cy, 4, cx, cy, 64 * swell);
      glow.addColorStop(0, `rgba(255, 246, 196, ${0.95 * w.sun})`);
      glow.addColorStop(1, 'rgba(255, 246, 196, 0)');
      c.globalAlpha = 1;
      c.fillStyle = glow;
      c.fillRect(win.x, 6, win.w, 118);
      c.globalAlpha = w.sun;
      c.fillStyle = '#f7d26a';
      c.beginPath();
      c.arc(cx, cy, 16 * swell, 0, TAU);
      c.fill();
    }
    // Two birds crossing in the sun.
    if (w.sun > 0.3 && (index === 0 || index === 3)) {
      const bx = win.x + ((t * 22 + index * 40) % (win.w + 30)) - 15, by = 22 + Math.sin(t * 2 + index) * 4;
      c.globalAlpha = 0.6 * w.sun;
      c.strokeStyle = '#4a5a62';
      c.lineWidth = 1.6;
      c.beginPath();
      const flap = Math.sin(t * 9 + index) * 3;
      c.moveTo(bx - 6, by - flap); c.quadraticCurveTo(bx - 2, by - 3, bx, by); c.quadraticCurveTo(bx + 2, by - 3, bx + 6, by - flap);
      c.stroke();
    }
    if (w.rain > 0.02) {
      c.globalAlpha = (0.4 + 0.2 * p.state.storm) * w.rain;
      c.strokeStyle = '#d8e4ee';
      c.lineWidth = 1.4;
      const drops = 9 + Math.round(8 * p.state.storm);
      for (let i = 0; i < drops; i++) {
        const x = win.x + ((i * 29 + index * 13) % win.w);
        const y = 6 + ((i * 47 + t * 280) % 118);
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x - 5, y + 13);
        c.stroke();
      }
    }
    // Lightning cracks in the windows of a half that just lost a point.
    if (zap < 0.5 && !p.reduced) {
      const a = 1 - zap / 0.5;
      c.globalAlpha = a;
      c.strokeStyle = '#fff7c2';
      c.lineWidth = 2.6;
      c.beginPath();
      const x0 = win.x + 40 + ((index * 37) % 50);
      c.moveTo(x0, 6);
      c.lineTo(x0 - 12, 38); c.lineTo(x0 + 6, 46); c.lineTo(x0 - 16, 90); c.lineTo(x0 + 4, 98); c.lineTo(x0 - 6, 124);
      c.stroke();
      c.fillStyle = `rgba(255, 255, 255, ${0.55 * a})`;
      c.fillRect(win.x, 6, win.w, 118);
    }
    c.restore();
  }
  // A rainbow across the windows when the sun comes back after the rain.
  if (bow < 7 && !p.reduced) {
    const a = smooth(bow / 0.8) * (1 - smooth((bow - 5) / 2));
    c.globalAlpha = 0.5 * a;
    ['#e8776b', '#f2ad5e', '#f5dd6a', '#7cc388', '#6aaee0', '#8a79d6'].forEach((colour, k) => {
      c.strokeStyle = colour;
      c.lineWidth = 5;
      c.beginPath();
      c.arc(p.half ? 640 : 260, 150, 120 - k * 5, Math.PI * 1.08, Math.PI * 1.92);
      c.stroke();
    });
  }
  c.globalAlpha = 1;
}

function weatherOverlay(c, p) {
  const w = weatherNow(p);
  const t = p.reduced ? 0 : p.t;
  const { x0, y0, x1, y1 } = p.area;
  const spanX = x1 - x0, spanY = y1 - y0;
  const zap = ageOf(p, p.state.zapAt), burst = ageOf(p, p.state.sunAt);
  c.save();
  // The light of the day over everything: warm, grey or dark.
  if (w.sun > 0.01) {
    c.fillStyle = '#ffd47a';
    c.globalAlpha = 0.07 * w.sun;
    c.fillRect(x0, y0, spanX, spanY);
    c.fillStyle = '#fff1b8';
    for (let k = 0; k < 5; k++) {
      const sway = Math.sin(t * 0.4 + k * 1.7) * 18;
      const start = x0 + (k + 0.3) * spanX / 5 + sway;
      c.globalAlpha = (0.055 + 0.02 * Math.sin(t * 0.7 + k)) * w.sun;
      c.beginPath();
      c.moveTo(start, y0);
      c.lineTo(start + 70, y0);
      c.lineTo(start + 70 + 160, y1);
      c.lineTo(start + 160, y1);
      c.closePath();
      c.fill();
    }
    // Dust motes drifting up in the light.
    c.fillStyle = '#fff6cf';
    for (let i = 0; i < 18; i++) {
      const mx = x0 + (i * 131) % spanX, my = y1 - ((i * 73 + t * (10 + i % 5 * 3)) % spanY);
      c.globalAlpha = 0.35 * w.sun * (0.5 + 0.5 * Math.sin(t * 1.5 + i));
      c.beginPath();
      c.arc(mx, my, 1.3 + (i % 3) * 0.5, 0, TAU);
      c.fill();
    }
    // A point for you: a ring of light opens from the sun and sparkles rise.
    if (burst < 1.1 && !p.reduced) {
      const u = burst / 1.1;
      const cx = x0 + spanX * (p.half ? 0.62 : 0.38), cy = y0 + 40;
      c.globalAlpha = 0.5 * (1 - u);
      c.strokeStyle = '#ffe9a0';
      c.lineWidth = 10 * (1 - u) + 1;
      c.beginPath();
      c.arc(cx, cy, 20 + u * 340, 0, TAU);
      c.stroke();
      c.fillStyle = '#fff4c2';
      for (let i = 0; i < 14; i++) {
        c.globalAlpha = 0.8 * (1 - u);
        const sx = x0 + spanX * ((i * 0.137) % 1), sy = y1 - u * (80 + i * 17) - (i % 4) * 20;
        c.beginPath();
        c.moveTo(sx, sy - 5); c.lineTo(sx + 1.6, sy - 1.6); c.lineTo(sx + 5, sy); c.lineTo(sx + 1.6, sy + 1.6);
        c.lineTo(sx, sy + 5); c.lineTo(sx - 1.6, sy + 1.6); c.lineTo(sx - 5, sy); c.lineTo(sx - 1.6, sy - 1.6);
        c.closePath();
        c.fill();
      }
    }
  }
  if (w.rain > 0.01) {
    const storm = p.state.storm;
    c.fillStyle = '#3d5568';
    c.globalAlpha = (0.07 + 0.08 * storm) * w.rain;
    c.fillRect(x0, y0, spanX, spanY);
    c.strokeStyle = '#d6e4f0';
    c.lineWidth = 1.3;
    c.globalAlpha = (0.3 + 0.1 * storm) * w.rain;
    c.beginPath();
    const drops = 70 + Math.round(60 * storm);
    const slant = 7 + 6 * storm;
    for (let i = 0; i < drops; i++) {
      const x = x0 + ((i * 97 + t * (90 + 80 * storm)) % (spanX + 80)) - 40;
      const y = y0 + ((i * 53 % spanY + t * (560 + (i % 5) * 45)) % spanY);
      c.moveTo(x, y);
      c.lineTo(x - slant, y + 17);
    }
    c.stroke();
    // Small rings where the drops land on the floor, and a pool at its edge.
    c.globalAlpha = 0.28 * w.rain;
    c.lineWidth = 1;
    for (let i = 0; i < 9; i++) {
      const age = ((t * 1.3 + i * 0.37) % 1);
      c.beginPath();
      c.ellipse(x0 + ((i * 163) % spanX), p.floor + 10 + (i % 3) * 3, 3 + age * 12, 1 + age * 3.5, 0, 0, TAU);
      c.stroke();
    }
  }
  // A point against you: a white flash and a short dark beat after it.
  if (zap < 0.6 && !p.reduced) {
    const flash = zap < 0.12 ? 0.5 : zap < 0.2 ? 0.1 : zap > 0.28 && zap < 0.36 ? 0.3 : 0;
    if (flash) { c.globalAlpha = flash; c.fillStyle = '#ffffff'; c.fillRect(x0, y0, spanX, spanY); }
  }
  c.restore();
}

// What the spectators wear: umbrellas in the rain, sunglasses in the sun. `person` is where one sits (x, y, s as in stands.js) and
// `gaze` where they are looking (the shuttle), so the sunglasses follow their eyes.
const umbrellaColours = ['#c0675a', '#5f86ad', '#d0a640', '#6f9b78', '#8a6fb0'];
function weatherAdorn(c, p, person, gaze) {
  const w = weatherNow(p);
  const { x, y, s } = person;
  const headY = y - 15 * s, r = 11 * s;
  const open = smooth((w.rain - 0.25) / 0.5);
  if (open > 0.02) {
    // An umbrella drawn like the artwork: a big dome with ribs and a scalloped rim whose five points end in little balls, a straight
    // pole sticking out over the top, and a round hand holding the pole low down beside the head. Sizes are in head radii (r).
    const side = person.x < 450 ? 1 : -1;
    const sway = Math.sin(p.t * 1.3 + person.x * 0.07) * 0.05 * r * (p.reduced ? 0 : 1);
    const px = x + side * 1.12 * r + sway;
    const handY = headY + 1.7 * r;
    const grow = open;   // opens up from the hand
    const at = yy => handY + (yy - handY) * grow;
    const rim = at(headY - 1.03 * r), apex = at(headY - 2.93 * r), half = 2.1 * r * grow;
    const colour = umbrellaColours[(person.row + person.hair * 2 + person.face) % umbrellaColours.length];
    c.save();
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.globalAlpha *= Math.min(1, open * 1.5);
    // pole, from just above the dome down to the hand
    c.strokeStyle = '#34495a';
    c.lineWidth = 0.18 * r;
    c.beginPath();
    c.moveTo(px, apex - 0.25 * r * grow);
    c.lineTo(px, handY);
    c.stroke();
    // dome
    c.fillStyle = colour;
    c.beginPath();
    c.moveTo(px - half, rim);
    c.bezierCurveTo(px - half, apex + (rim - apex) * 0.1, px - half * 0.5, apex, px, apex);
    c.bezierCurveTo(px + half * 0.5, apex, px + half, apex + (rim - apex) * 0.1, px + half, rim);
    // scalloped rim: four arches between the five tips
    for (let k = 4; k > 0; k--) {
      const x1 = px - half + half * 2 * (k - 1) / 4, x0 = px - half + half * 2 * k / 4;
      c.quadraticCurveTo((x0 + x1) / 2, rim - 0.6 * r * grow, x1, rim);
    }
    c.closePath();
    c.fill();
    // ribs from the top to the middle three tips
    c.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    c.lineWidth = 0.07 * r;
    c.beginPath();
    for (const k of [-0.5, 0, 0.5]) {
      c.moveTo(px, apex);
      c.quadraticCurveTo(px + k * half * 1.15, apex + (rim - apex) * 0.45, px + k * half, rim);
    }
    c.stroke();
    // a little ball at each of the five tips
    c.fillStyle = 'rgba(40, 50, 60, 0.55)';
    for (let k = 0; k < 5; k++) {
      c.beginPath();
      c.arc(px - half + half * k / 2, rim, 0.15 * r * grow, 0, TAU);
      c.fill();
    }
    // the hand
    c.fillStyle = '#d9cdbd';
    c.beginPath();
    c.arc(px, handY, 0.28 * r * grow, 0, TAU);
    c.fill();
    c.restore();
  }
  const shades = smooth((w.sun - 0.55) / 0.3);
  if (shades > 0.02) {
    // Lenses sit over the eyes and shift with where they look, with a tiny glint.
    let lookX = 0, lookY = 0;
    if (gaze) {
      const dx = gaze.x - x, dy = gaze.y - headY, distance = Math.hypot(dx, dy) || 1;
      lookX = dx / distance * 1.8 * s;
      lookY = dy / distance * 1.8 * s;
    }
    const ey = headY + s + lookY;
    c.save();
    c.globalAlpha *= shades;
    c.fillStyle = '#242a2d';
    c.strokeStyle = '#242a2d';
    c.lineWidth = 0.9 * s;
    for (const d of [-1, 1]) {
      c.beginPath();
      c.ellipse(x + d * 4 * s + lookX, ey, 3.3 * s, 2.5 * s, 0, 0, TAU);
      c.fill();
    }
    c.beginPath();
    c.moveTo(x - 1 * s + lookX, ey - 0.4 * s);
    c.lineTo(x + 1 * s + lookX, ey - 0.4 * s);
    c.stroke();
    c.fillStyle = 'rgba(255, 255, 255, 0.55)';
    for (const d of [-1, 1]) c.fillRect(x + d * 4 * s + lookX - 1.6 * s, ey - 1.5 * s, 1.1 * s, 0.8 * s);
    c.restore();
  }
}

const drawers = { weather: { scenery: weatherScenery, overlay: weatherOverlay, adorn: weatherAdorn } };

export const backdropIds = Object.keys(drawers);

// Draws one layer of a background; false when the background has none (the plain stadium).
export function drawBackdrop(c, id, p, layer, extra, more) {
  const draw = drawers[id]?.[layer];
  if (!draw) return false;
  c.save();
  draw(c, p, extra, more);
  c.restore();
  return true;
}
