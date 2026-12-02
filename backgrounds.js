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

function cloud(c, x, y, size, alpha, colour) {
  c.globalAlpha = alpha;
  c.fillStyle = colour;
  for (const [dx, dy, r] of [[0, 0, 1], [0.9, 0.2, 0.8], [-0.9, 0.25, 0.75], [0.35, -0.45, 0.8], [-0.4, -0.3, 0.7]]) {
    c.beginPath();
    c.arc(x + dx * size, y + dy * size, r * size, 0, TAU);
    c.fill();
  }
}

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
    const drift = ((index * 61 + t * (6 + index * 1.5)) % (win.w + 90)) - 45;
    cloud(c, win.x + drift, 44 + (index % 3) * 14, 17, 0.9 * Math.max(w.cloud, w.rain * 0.95), w.rain > w.cloud ? '#6f7c88' : '#f4f6f4');
    if (w.sun > 0.02 && index !== sunWindow(p)) cloud(c, win.x + drift, 40 + (index % 2) * 18, 13, 0.7 * w.sun, '#ffffff');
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
  if (w.cloud > 0.01) {
    c.fillStyle = '#7f8a90';
    c.globalAlpha = 0.11 * w.cloud;
    c.fillRect(x0, y0, spanX, spanY);
    // Cloud shadows gliding over the floor.
    c.fillStyle = '#4b565c';
    for (let k = 0; k < 3; k++) {
      const gx = x0 + (((k * 0.37 + t * 0.012) % 1.3) - 0.15) * spanX;
      c.globalAlpha = 0.07 * w.cloud;
      c.beginPath();
      c.ellipse(gx, p.floor - 60 + k * 30, 170, 46, -0.2, 0, TAU);
      c.fill();
    }
    for (let k = 0; k < 5; k++) cloud(c, x0 + (((k * 270 + t * 12) % (spanX + 240))) - 120, y0 + 8 + (k % 2) * 16, 34, 0.22 * w.cloud, '#aab3b8');
  }
  if (w.rain > 0.01) {
    const storm = p.state.storm;
    c.fillStyle = '#3d5568';
    c.globalAlpha = (0.17 + 0.1 * storm) * w.rain;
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

// What the spectators wear: umbrellas in the rain, sunglasses in the sun. `person` is where one sits (x, y, s as in stands.js).
const umbrellaColours = ['#b9695d', '#5f86ad', '#c9a34e', '#6f9b78', '#8a6fb0'];
function weatherAdorn(c, p, person) {
  const w = weatherNow(p);
  const { x, y, s } = person;
  const headY = y - 15 * s, r = 11 * s;
  const open = smooth((w.rain - 0.25) / 0.5);
  if (open > 0.02) {
    const cx = x + 3 * s, cy = headY - r - 5 * s, size = 23 * s * open;
    c.save();
    c.strokeStyle = '#4a4f55';
    c.lineWidth = 1.6 * s;
    c.beginPath();
    c.moveTo(cx, cy);
    c.lineTo(x + 1.5 * s, headY - r * 0.1);
    c.stroke();
    c.fillStyle = umbrellaColours[(person.row + person.hair * 2) % umbrellaColours.length];
    c.beginPath();
    c.arc(cx, cy, size, Math.PI, TAU);
    c.closePath();
    c.fill();
    // Scalloped edge: four small bumps under the rim.
    for (let k = 0; k < 4; k++) {
      c.beginPath();
      c.arc(cx - size + size * (2 * k + 1) / 4, cy, size / 4, 0, Math.PI);
      c.fill();
    }
    c.restore();
  }
  const shades = smooth((w.sun - 0.55) / 0.3);
  if (shades > 0.02) {
    c.save();
    c.globalAlpha *= shades;
    c.fillStyle = '#242a2d';
    c.fillRect(x - 8 * s, headY - 2.5 * s, 6.5 * s, 4.2 * s);
    c.fillRect(x + 1.5 * s, headY - 2.5 * s, 6.5 * s, 4.2 * s);
    c.fillRect(x - 2 * s, headY - 2 * s, 4 * s, 1.2 * s);
    c.restore();
  }
}

const drawers = { weather: { scenery: weatherScenery, overlay: weatherOverlay, adorn: weatherAdorn } };

export const backdropIds = Object.keys(drawers);

// Draws one layer of a background; false when the background has none (the plain stadium).
export function drawBackdrop(c, id, p, layer, extra) {
  const draw = drawers[id]?.[layer];
  if (!draw) return false;
  c.save();
  draw(c, p, extra);
  c.restore();
  return true;
}
