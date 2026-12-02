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
// you cracks lightning; going from rain back to sun lifts a rainbow; the spectators put on raincoats in the rain and put on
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
  if (state.goal !== undefined && (state.goal === 'rain') !== (goal === 'rain')) state.coatAt = p.t;   // raincoats going on or off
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

// What the spectators wear: raincoats in the rain, sunglasses in the sun. `person` is where one sits (x, y, s as in stands.js) and
// `gaze` where they are looking (the shuttle), so the sunglasses follow their eyes.
const coatColours = ['#e3b93e', '#dd8a45', '#5a8fc0', '#62a57e', '#cc6a5e'];
function weatherAdorn(c, p, person, gaze) {
  const w = weatherNow(p);
  const { x, y, s } = person;
  const headY = y - 15 * s, r = 11 * s;
  const open = smooth((w.rain - 0.25) / 0.5);
  if (open > 0.02) {
    // A raincoat, no outlines: a hood round the face, and a long slicker down over the chest and belly in one colour, closed by a
    // column of buttons that runs well down the front.
    const colour = coatColours[(person.row + person.hair * 2 + person.face) % coatColours.length];
    const shade = 'rgba(30, 40, 50, 0.4)';
    c.save();
    c.globalAlpha *= open;
    c.fillStyle = colour;
    c.beginPath();
    c.moveTo(x - 0.75 * r, headY + 0.75 * r);
    c.quadraticCurveTo(x - 1.5 * r, headY + 1.0 * r, x - 1.7 * r, headY + 2.3 * r);
    c.lineTo(x - 1.7 * r, headY + 9 * r);
    c.lineTo(x + 1.7 * r, headY + 9 * r);
    c.lineTo(x + 1.7 * r, headY + 2.3 * r);
    c.quadraticCurveTo(x + 1.5 * r, headY + 1.0 * r, x + 0.75 * r, headY + 0.75 * r);
    c.closePath();
    c.fill();
    // hood: a ring round the face (outer shape minus the face opening)
    c.beginPath();
    c.ellipse(x, headY - 0.08 * r, 1.3 * r, 1.25 * r, 0, 0, TAU);
    c.ellipse(x, headY + 0.1 * r, 0.9 * r, 0.93 * r, 0, 0, TAU, true);
    c.fill('evenodd');
    // a darker inside to the hood's edge at the chin, and the buttons all the way down
    c.fillStyle = shade;
    for (let k = 0; k < 5; k++) {
      c.beginPath();
      c.arc(x, headY + (1.45 + k * 0.85) * r, 0.14 * r, 0, TAU);
      c.fill();
    }
    c.restore();
  }
  const shadeAmount = smooth((w.sun - 0.55) / 0.3);
  if (shadeAmount > 0.02) drawShades(c, person, gaze, shadeAmount, p);
}


// Dark glasses over the eyes that follow where the person looks (`gaze`), with a tiny glint.
function drawShades(c, person, gaze, amount, p, glint = 'rgba(255, 255, 255, 0.55)') {
  const { x, y, s } = person;
  const headY = y - 15 * s;
  let lookX = 0, lookY = 0;
  if (gaze) {
    const dx = gaze.x - x, dy = gaze.y - headY, distance = Math.hypot(dx, dy) || 1;
    lookX = dx / distance * 1.8 * s;
    lookY = dy / distance * 1.8 * s;
  }
  const ey = headY + s + lookY;
  c.save();
  c.globalAlpha *= amount;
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
  c.fillStyle = glint;
  for (const d of [-1, 1]) c.fillRect(x + d * 4 * s + lookX - 1.6 * s, ey - 1.5 * s, 1.1 * s, 0.8 * s);
  c.restore();
}

// Events every background can use: a point for you (`popAt`) and one against you (`dropAt`), and an easing `glow` that is 1 while
// you lead. Shared between the frames of one moment.
function moments(p) {
  const state = p.state;
  if (state.evStamp === p.t) return state;
  if (state.evLast !== undefined) {
    if (p.lead > state.evLast) state.popAt = p.t;
    else if (p.lead < state.evLast) state.dropAt = p.t;
  }
  const dt = state.evStamp === undefined ? 1 : clamp(p.t - state.evStamp, 0, 0.1);
  state.glow = (state.glow ?? (p.lead > 0 ? 1 : 0)) + ((p.lead > 0 ? 1 : 0) - (state.glow ?? 0)) * Math.min(1, dt * 1.6);
  state.evLast = p.lead;
  state.evStamp = p.t;
  return state;
}
const hashOf = person => Math.abs(Math.floor(person.x / 7) * 31 + person.row * 17 + person.hair * 5);
const skinTone = '#dccbb6';

// --- Vault: a steel wall with a round vault door, fans in shades and gold chains, cash and coins raining on every point -----------
function vaultScenery(c, p) {
  const m = moments(p);
  const t = p.reduced ? 0 : p.t;
  const glow = clamp(0.3 + m.glow * 0.7, 0, 1);
  // a rich wall: deep green with a gold diamond lattice, gold cornice on top and a gold rail along the bottom
  const wall = c.createLinearGradient(0, 0, 0, 152);
  wall.addColorStop(0, '#3f5a4b');
  wall.addColorStop(1, '#2f4639');
  c.fillStyle = wall;
  c.fillRect(0, 0, 900, 152);
  c.strokeStyle = `rgba(232, 196, 96, ${0.16 + 0.1 * glow})`;
  c.lineWidth = 1.2;
  c.beginPath();
  for (let x = -150; x < 900; x += 38) {
    c.moveTo(x, 0); c.lineTo(x + 152, 152);
    c.moveTo(x + 152, 0); c.lineTo(x, 152);
  }
  c.stroke();
  c.fillStyle = `rgba(240, 206, 110, ${0.22 + 0.12 * glow})`;
  for (let x = 0; x < 900; x += 76) for (const y of [0, 76, 152]) { c.beginPath(); c.arc(x + (y === 76 ? 38 : 0), y, 3.2, 0, TAU); c.fill(); }
  const trim = c.createLinearGradient(0, 0, 0, 9);
  trim.addColorStop(0, '#f1d57c');
  trim.addColorStop(1, '#c99a2e');
  c.fillStyle = trim;
  c.fillRect(0, 0, 900, 8);
  c.fillRect(0, 144, 900, 8);
  c.fillStyle = 'rgba(255, 244, 200, 0.5)';
  c.fillRect(0, 2, 900, 1.5);
  // warm lamps above the pillars
  for (let k = 0; k < 7; k++) {
    const lx = 43 + 130 * k, flick = 1 + Math.sin(t * 2.2 + k * 1.9) * 0.05;
    const lamp = c.createRadialGradient(lx, 20, 2, lx, 20, 46 * flick);
    lamp.addColorStop(0, `rgba(255, 226, 140, ${0.6 * glow})`);
    lamp.addColorStop(1, 'rgba(255, 226, 140, 0)');
    c.fillStyle = lamp;
    c.fillRect(lx - 50, 0, 100, 76);
    c.fillStyle = '#e8c458';
    c.beginPath(); c.arc(lx, 18, 5, 0, TAU); c.fill();
  }
}

// --- the hoard behind the court: chests, cash, coins, gems and gold bars piled along the back, in front of the stands' board ---
const gold = '#e6bc44', goldLight = '#fbe9a6', goldDark = '#b98a24';
function hoardChest(c, x, y, t, k) {
  c.fillStyle = gold;   // overflowing coins
  c.beginPath(); c.moveTo(x - 17, y - 14); c.quadraticCurveTo(x, y - 40, x + 17, y - 14); c.closePath(); c.fill();
  c.fillStyle = goldLight;
  for (const [dx, dy] of [[-8, -24], [0, -30], [8, -23], [-3, -20], [11, -18]]) { c.beginPath(); c.arc(x + dx, y + dy, 2.6, 0, TAU); c.fill(); }
  const gem = ['#e7746e', '#6fc6e6', '#9be08f'][k % 3];
  c.fillStyle = gem;
  c.beginPath(); c.moveTo(x + 2, y - 29); c.lineTo(x + 6, y - 25); c.lineTo(x + 2, y - 20); c.lineTo(x - 2, y - 25); c.closePath(); c.fill();
  c.fillStyle = '#8a5a3a';   // box
  c.fillRect(x - 20, y - 16, 40, 16);
  c.fillStyle = '#a06c46';
  c.fillRect(x - 20, y - 16, 40, 4);
  c.fillStyle = goldDark;
  c.fillRect(x - 20, y - 9, 40, 2.5);
  c.fillRect(x - 15, y - 16, 4, 16); c.fillRect(x + 11, y - 16, 4, 16);
  c.fillStyle = gold;
  c.fillRect(x - 3.5, y - 12, 7, 8);
  c.fillStyle = '#5a3a24';
  c.beginPath(); c.arc(x, y - 8.5, 1.4, 0, TAU); c.fill();
}
function hoardCash(c, x, y) {
  for (const [dx, level, tilt] of [[-14, 0, 0], [3, 0, 0], [-6, 1, 0.05], [12, 0, 0]]) {
    const bx = x + dx, by = y - level * 11;
    c.save(); c.translate(bx, by); c.rotate(tilt);
    c.fillStyle = '#6fa175'; c.fillRect(-8, -11, 16, 11);
    c.fillStyle = '#8fbf8f'; c.fillRect(-8, -11, 16, 2.5);
    c.fillStyle = '#e8dfc0'; c.fillRect(-2.5, -11, 5, 11);
    c.fillStyle = '#4f7a58'; c.fillRect(-8, -3, 16, 1.4);
    c.restore();
  }
  c.fillStyle = '#6fa175';
  c.save(); c.translate(x - 4, y - 26); c.rotate(-0.28); c.fillRect(-9, -3, 18, 6); c.restore();
}
function hoardCoins(c, x, y, t, k) {
  c.fillStyle = gold;
  c.beginPath(); c.moveTo(x - 24, y); c.quadraticCurveTo(x - 10, y - 30, x, y - 31); c.quadraticCurveTo(x + 10, y - 30, x + 24, y); c.closePath(); c.fill();
  c.fillStyle = goldDark;
  c.beginPath(); c.moveTo(x - 24, y); c.quadraticCurveTo(x, y - 6, x + 24, y); c.lineTo(x + 24, y + 1); c.lineTo(x - 24, y + 1); c.closePath(); c.fill();
  c.strokeStyle = goldLight; c.lineWidth = 1.2;
  for (const [dx, dy] of [[-12, -8], [-3, -17], [8, -10], [14, -4], [-16, -3], [2, -6]]) { c.beginPath(); c.ellipse(x + dx, y + dy, 4.2, 2.2, 0.3, 0, TAU); c.stroke(); }
  c.fillStyle = gold;
  for (const dx of [-30, 30]) { c.beginPath(); c.ellipse(x + dx, y - 1.5, 3.8, 2, 0, 0, TAU); c.fill(); }
}
function hoardGems(c, x, y, t, k) {
  const cols = ['#e7746e', '#6fc6e6', '#9be08f', '#f4f1ea', '#c493e8'];
  c.fillStyle = '#2b3d33';
  c.beginPath(); c.ellipse(x, y - 2, 25, 5, 0, 0, TAU); c.fill();
  [[-14, 8], [-5, 11], [5, 10], [14, 7], [-9, 18], [3, 20], [-1, 5]].forEach(([dx, h], i) => {
    const gx = x + dx, gy = y - 3 - (i > 3 ? 8 : 0);
    c.fillStyle = cols[(i + k) % cols.length];
    c.beginPath(); c.moveTo(gx, gy - h * 0.8); c.lineTo(gx + 6, gy - h * 0.35); c.lineTo(gx, gy); c.lineTo(gx - 6, gy - h * 0.35); c.closePath(); c.fill();
    c.fillStyle = 'rgba(255, 255, 255, 0.55)';
    c.beginPath(); c.moveTo(gx, gy - h * 0.8); c.lineTo(gx + 6, gy - h * 0.35); c.lineTo(gx, gy - h * 0.45); c.closePath(); c.fill();
  });
}
function hoardBars(c, x, y) {
  for (const [dx, dy] of [[-22, 0], [0, 0], [22, 0], [-11, -9], [11, -9], [0, -18]]) {
    const bx = x + dx, by = y + dy;
    c.fillStyle = gold;
    c.beginPath(); c.moveTo(bx - 10, by); c.lineTo(bx + 10, by); c.lineTo(bx + 8, by - 8); c.lineTo(bx - 8, by - 8); c.closePath(); c.fill();
    c.fillStyle = goldLight; c.fillRect(bx - 7, by - 7, 14, 2.2);
    c.fillStyle = goldDark; c.fillRect(bx - 10, by - 1.4, 20, 1.4);
  }
}
// The hoard piled against the back edge of the player's own court (the phone's near edge): chests, cash, coins, gems and gold bars
// stacked high, filling the strip beside the court too. `edge` says which screen edge is the player's.
function vaultHoard(c, p) {
  const m = moments(p);
  const t = p.reduced ? 0 : p.t;
  const { x0, x1, y1 } = p.area;
  const right = p.edge === 'right';
  // work in "left edge" coordinates: for the right edge, flip the world
  const ux0 = right ? 900 - x1 : x0;
  const baseY = p.floor + 34;
  c.save();
  if (right) { c.translate(900, 0); c.scale(-1, 1); }
  // a ground of loose coins under it all, down to the bottom of the screen
  c.fillStyle = goldDark;
  c.fillRect(ux0, baseY, 48 - ux0, Math.max(0, y1 - baseY));
  c.fillStyle = gold;
  for (let q = 0; q < 26; q++) {
    const gx = ux0 + ((q * 37) % Math.max(60, 48 - ux0)), gy = baseY + 2 + ((q * 13) % Math.max(12, y1 - baseY));
    c.beginPath(); c.ellipse(gx, gy, 5, 2.4, 0, 0, TAU); c.fill();
  }
  const kinds = [hoardChest, hoardCash, hoardCoins, hoardGems, hoardBars, hoardCoins, hoardChest, hoardCash];
  for (let tier = 6; tier >= 0; tier--) {
    for (let col = 0; ; col++) {
      const x = 22 - col * 62 + (tier % 2) * 30;
      if (x < ux0 - 40) break;
      const draw = kinds[(tier * 3 + col * 5) % kinds.length];
      c.save();
      c.translate(x, baseY - tier * 34 + (col % 2) * 3);
      c.scale(1.35, 1.35);
      draw(c, 0, 0, t, tier + col);
      c.restore();
    }
  }
  // twinkles on the gold
  for (let i = 0; i < 9; i++) {
    const tw = Math.sin(t * 1.7 + i * 2.4);
    if (tw < 0.55) continue;
    const a = (tw - 0.55) / 0.45 * (0.6 + 0.4 * m.glow), sx = 24 - (i * 41) % Math.max(60, 60 - ux0), sy = baseY - 16 - (i * 29) % 210;
    c.fillStyle = `rgba(255, 252, 226, ${a})`;
    c.beginPath();
    c.moveTo(sx, sy - 7); c.lineTo(sx + 1.6, sy - 1.6); c.lineTo(sx + 7, sy); c.lineTo(sx + 1.6, sy + 1.6);
    c.lineTo(sx, sy + 7); c.lineTo(sx - 1.6, sy + 1.6); c.lineTo(sx - 7, sy); c.lineTo(sx - 1.6, sy - 1.6);
    c.closePath(); c.fill();
  }
  c.restore();
}

function vaultOverlay(c, p) {
  const m = moments(p);
  if (p.edge) vaultHoard(c, p);
  const t = p.reduced ? 0 : p.t;
  const { x0, y0, x1, y1 } = p.area;
  const spanX = x1 - x0, spanY = y1 - y0;
  // while you lead, gold dust glints slowly over everything
  if (m.glow > 0.02) {
    c.fillStyle = '#ffe9a0';
    for (let i = 0; i < 22; i++) {
      const gx = x0 + ((i * 0.7548776) % 1) * spanX, gy = y0 + ((i * 0.5698402 + 0.1) % 1) * spanY;
      const tw = Math.max(0, Math.sin(t * 1.4 + i * 2.1));
      if (tw < 0.2) continue;
      c.globalAlpha = 0.6 * m.glow * tw;
      const rr = 1.5 + tw * 3;
      c.beginPath();
      c.moveTo(gx, gy - rr * 2); c.lineTo(gx + rr * 0.5, gy - rr * 0.5); c.lineTo(gx + rr * 2, gy); c.lineTo(gx + rr * 0.5, gy + rr * 0.5);
      c.lineTo(gx, gy + rr * 2); c.lineTo(gx - rr * 0.5, gy + rr * 0.5); c.lineTo(gx - rr * 2, gy); c.lineTo(gx - rr * 0.5, gy - rr * 0.5);
      c.closePath();
      c.fill();
    }
    c.globalAlpha = 1;
  }
  const age = p.t - (m.popAt ?? -99);
  if (age < 3.2 && !p.reduced) {
    const fade = 1 - smooth((age - 2.5) / 0.7);
    for (let i = 0; i < 46; i++) {
      const delay = (i % 10) * 0.08, a = age - delay;
      if (a < 0) continue;
      const px = x0 + ((i * 0.6180339) % 1) * spanX + Math.sin(a * 2.2 + i) * 26;
      const cash = i % 3 !== 0;
      const py = y0 - 20 + a * (cash ? 150 + (i % 4) * 25 : 230 + (i % 5) * 30);
      if (py > y1 + 10) continue;
      c.save();
      c.translate(px, py);
      c.globalAlpha = fade;
      if (cash) {
        // a banknote tumbling down
        c.rotate(Math.sin(a * 2 + i) * 0.9);
        c.scale(1, 0.55 + 0.45 * Math.abs(Math.cos(a * 3 + i)));
        c.fillStyle = '#6fa175';
        c.fillRect(-11, -5.5, 22, 11);
        c.strokeStyle = '#a9cfa9';
        c.lineWidth = 1;
        c.strokeRect(-9, -3.5, 18, 7);
        c.fillStyle = '#a9cfa9';
        c.beginPath(); c.arc(0, 0, 2.6, 0, TAU); c.fill();
      } else {
        // a coin spinning on its edge
        c.scale(Math.abs(Math.cos(a * 5 + i)) * 0.85 + 0.15, 1);
        c.fillStyle = '#e6bc44';
        c.beginPath(); c.arc(0, 0, 5.5, 0, TAU); c.fill();
        c.strokeStyle = '#fbe9a6';
        c.lineWidth = 1.2;
        c.beginPath(); c.arc(0, 0, 3.3, 0.6, 2.6); c.stroke();
      }
      c.restore();
    }
  }
}

function vaultAdorn(c, p, person, gaze) {
  const m = moments(p);
  const t = p.reduced ? 0 : p.t;
  const { x, y, s } = person;
  const headY = y - 15 * s, r = 11 * s;
  drawShades(c, person, gaze, 1, p, 'rgba(255, 233, 160, 0.8)');
  c.save();
  c.lineCap = 'round';
  // a necklace resting at the base of the neck: a short curve from one side of the neck down over the collarbone, with a pendant
  const kind = hashOf(person) % 3;
  const nx = 4.6 * s, ny = y - 5.5 * s, drop = y + 9 * s;
  c.lineJoin = 'round';
  if (kind === 1) {
    // pearls
    c.fillStyle = '#f6f1e6';
    c.strokeStyle = 'rgba(120, 110, 100, 0.35)';
    c.lineWidth = 0.4 * s;
    for (let q = 0; q <= 8; q++) {
      const u = q / 8, bx = x - nx + 2 * nx * u, by = (1 - u) * (1 - u) * ny + 2 * u * (1 - u) * (drop + 4 * s) + u * u * ny;
      c.beginPath(); c.arc(bx, by, 1.15 * s, 0, TAU); c.fill(); c.stroke();
    }
  } else {
    c.strokeStyle = '#e0b842';
    c.lineWidth = 1.2 * s;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(x - nx, ny);
    c.quadraticCurveTo(x, drop + 4 * s, x + nx, ny);
    c.stroke();
    c.strokeStyle = 'rgba(255, 244, 190, 0.7)';
    c.lineWidth = 0.4 * s;
    c.beginPath();
    c.moveTo(x - nx, ny - 0.4 * s);
    c.quadraticCurveTo(x, drop + 3.4 * s, x + nx, ny - 0.4 * s);
    c.stroke();
    // pendant: a coin or a gem
    if (kind === 0) {
      c.fillStyle = ['#6fc6e6', '#e7746e', '#9be08f'][hashOf(person) % 3];
      c.beginPath();
      c.moveTo(x, drop - 0.2 * s); c.lineTo(x + 2.2 * s, drop + 2.2 * s); c.lineTo(x, drop + 5 * s); c.lineTo(x - 2.2 * s, drop + 2.2 * s);
      c.closePath(); c.fill();
      c.fillStyle = 'rgba(255, 255, 255, 0.6)';
      c.beginPath(); c.moveTo(x, drop - 0.2 * s); c.lineTo(x + 2.2 * s, drop + 2.2 * s); c.lineTo(x, drop + 1.8 * s); c.closePath(); c.fill();
    } else {
      c.fillStyle = '#e6bc44';
      c.beginPath(); c.arc(x, drop + 2.6 * s, 2.3 * s, 0, TAU); c.fill();
      c.strokeStyle = '#b98a24'; c.lineWidth = 0.4 * s;
      c.beginPath(); c.arc(x, drop + 2.6 * s, 1.4 * s, 0, TAU); c.stroke();
    }
  }
  // some hold a fan of cash in one hand
  if (hashOf(person) % 3 === 0) {
    const side = person.x < 450 ? 1 : -1;
    const hx = x + side * 1.7 * r, hy = headY + 1.4 * r;
    for (let k = -1; k <= 1; k++) {
      c.save();
      c.translate(hx, hy);
      c.rotate(k * 0.35 - side * 0.2 + Math.sin(t * 2 + k) * 0.04);
      c.fillStyle = '#6fa175';
      c.fillRect(-0.45 * r, -1.5 * r, 0.9 * r, 1.5 * r);
      c.fillStyle = '#a9cfa9';
      c.fillRect(-0.3 * r, -1.3 * r, 0.6 * r, 0.25 * r);
      c.restore();
    }
    c.fillStyle = skinTone;
    c.beginPath();
    c.arc(hx, hy, 0.26 * r, 0, TAU);
    c.fill();
  }
  c.restore();
  void m;
}

const drawers = { vault: { scenery: vaultScenery, overlay: vaultOverlay, adorn: vaultAdorn }, weather: { scenery: weatherScenery, overlay: weatherOverlay, adorn: weatherAdorn, covers: p => (ageOf(p, weatherNow(p) && p.state.coatAt) < 1.8 ? 2 : p.state.w.rain > 0.35 ? 1 : 0) } };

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

// True while a spectator is zipped into a coat that keeps their arms in (so the crowd keeps them down).
// 1 while a coat keeps their arms in, 2 for a moment when it has just gone on or off (they sit that point out), else 0.
export function backdropCovers(id, p) {
  return drawers[id]?.covers?.(p) ?? 0;
}

// True when a background puts its own performers in the front row (the people sitting there are left out).
export function backdropHasFrontRow(id) {
  return !!drawers[id]?.frontRow;
}
