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
// which side's arm a person holds cash up with (0: none): a third of the crowd, the arm nearer their own court edge
const suitColours = ['#2f4468', '#6b2f40', '#2f5a4a', '#58406a', '#3c3c46', '#8a6428', '#2f5e66', '#7a3a2a'];
// the colour of the suit this person wears (every fan has one; not their stand-in grey)
const suitOf = person => suitColours[Math.floor(hashOf(person) / 12) % suitColours.length];
const cashSide = person => (hashOf(person) % 3 === 0 ? (person.x < 450 ? 1 : -1) : 0);

// --- Vault: a steel wall with a round vault door, fans in shades and gold chains, cash and coins raining on every point -----------
// --- the hoard: flat treasure shelves on the player's own back edge, between the stands and the floor, running out to the screen's end ---
// Everything is flat 2D shapes in the game's muted tones, a few things on each shelf.
const gold = '#d6ae4a', goldLight = '#ecd58a', goldDark = '#a98b46', cashGreen = '#7fa585', chestBrown = '#8b6a4c';
const shelfItems = {
  bars(c, x, y) {
    for (const [dx, dy] of [[-9, 0], [9, 0], [0, -7]]) {
      c.fillStyle = gold; c.fillRect(x + dx - 8, y + dy - 7, 16, 7);
      c.fillStyle = goldLight; c.fillRect(x + dx - 8, y + dy - 7, 16, 2);
    }
  },
  coins(c, x, y) {
    for (const [dx, h] of [[-12, 12], [0, 20], [12, 16]]) {
      c.fillStyle = gold; c.fillRect(x + dx - 5, y - h, 10, h);
      c.fillStyle = goldDark;
      for (let q = 4; q < h; q += 4) c.fillRect(x + dx - 5, y - q, 10, 1);
      c.fillStyle = goldLight; c.fillRect(x + dx - 5, y - h, 10, 2);
    }
  },
  cash(c, x, y) {
    for (const [dy, dx] of [[0, 0], [-10, 3]]) {
      c.fillStyle = cashGreen; c.fillRect(x - 12 + dx, y + dy - 10, 24, 10);
      c.fillStyle = '#e4dcc0'; c.fillRect(x - 2 + dx, y + dy - 10, 4, 10);
      c.fillStyle = 'rgba(0, 0, 0, 0.12)'; c.fillRect(x - 12 + dx, y + dy - 2, 24, 2);
    }
  },
  chest(c, x, y) {
    c.fillStyle = chestBrown; c.fillRect(x - 16, y - 18, 32, 18);
    c.fillStyle = '#a58262'; c.fillRect(x - 16, y - 18, 32, 6);
    c.fillStyle = goldDark; c.fillRect(x - 16, y - 10, 32, 2.4);
    c.fillStyle = gold; c.fillRect(x - 3, y - 13, 6, 8);
    c.fillStyle = gold; c.beginPath(); c.arc(x - 6, y - 21, 3, 0, TAU); c.arc(x + 1, y - 22, 3.4, 0, TAU); c.arc(x + 8, y - 20.5, 2.8, 0, TAU); c.fill();
  },
  gems(c, x, y) {
    [['#d98a84', -11, 11], ['#86bcd6', 0, 15], ['#9fcf98', 11, 10]].forEach(([colour, dx, h]) => {
      c.fillStyle = colour;
      c.beginPath(); c.moveTo(x + dx, y - h); c.lineTo(x + dx + 6, y - h * 0.5); c.lineTo(x + dx, y); c.lineTo(x + dx - 6, y - h * 0.5); c.closePath(); c.fill();
      c.fillStyle = 'rgba(255, 255, 255, 0.4)';
      c.beginPath(); c.moveTo(x + dx, y - h); c.lineTo(x + dx + 6, y - h * 0.5); c.lineTo(x + dx, y - h * 0.55); c.closePath(); c.fill();
    });
  },
  bag(c, x, y) {
    c.fillStyle = '#cdbd96';
    c.beginPath(); c.moveTo(x - 6, y - 17); c.quadraticCurveTo(x - 17, y - 3, x - 11, y); c.lineTo(x + 11, y); c.quadraticCurveTo(x + 17, y - 3, x + 6, y - 17); c.closePath(); c.fill();
    c.fillStyle = '#b7a67c'; c.fillRect(x - 7, y - 19, 14, 3.4);
    c.fillStyle = gold; c.beginPath(); c.arc(x, y - 8, 4.4, 0, TAU); c.fill();
    c.fillStyle = goldDark; c.fillRect(x - 0.7, y - 11, 1.4, 6);
  }
};
const shelfPlan = [
  ['bars', 'coins', 'gems', 'bars', 'coins'],
  ['cash', 'bag', 'chest', 'cash', 'bag'],
  ['chest', 'coins', 'cash', 'gems', 'chest']
];
function vaultHoard(c, p) {
  const m = moments(p);
  const t = p.reduced ? 0 : p.t;
  const { x0, x1 } = p.area;
  const right = p.edge === 'right';
  const ux0 = right ? 900 - x1 : x0;          // work in "left edge" coordinates: for the right edge, flip the world
  const edgeX = 58;
  c.save();
  if (right) { c.translate(900, 0); c.scale(-1, 1); }
  // no wall, no shelves: the things lie right on the floor at the player's edge, in two staggered rows (the far one first)
  const rows = [[p.floor + 12, 0, ['bars', 'bag', 'coins', 'chest', 'gems']], [p.floor + 40, 26, ['cash', 'chest', 'gems', 'bars', 'coins']]];
  const spots = [];
  for (const [by, shift, kinds] of rows) {
    for (let i = 0, x = edgeX - 26 - shift; x > ux0 - 24 && i < 9; i++, x -= 56) {
      const kind = kinds[i % kinds.length];
      c.save();
      c.translate(x, by);
      c.scale(1.3, 1.3);
      shelfItems[kind](c, 0, 0);
      c.restore();
      spots.push([x, by]);
    }
  }
  // one slow twinkle
  const tw = Math.sin(t * 1.3);
  if (tw > 0.7 && spots.length) {
    const [px, py] = spots[Math.floor(t / 4.8) % spots.length], sx = px, sy = py - 24, a = (tw - 0.7) / 0.3 * (0.5 + 0.5 * m.glow);
    c.fillStyle = `rgba(255, 252, 226, ${a})`;
    c.beginPath();
    c.moveTo(sx, sy - 7); c.lineTo(sx + 1.6, sy - 1.6); c.lineTo(sx + 7, sy); c.lineTo(sx + 1.6, sy + 1.6);
    c.lineTo(sx, sy + 7); c.lineTo(sx - 1.6, sy + 1.6); c.lineTo(sx - 7, sy); c.lineTo(sx - 1.6, sy - 1.6);
    c.closePath(); c.fill();
  }
  c.restore();
}

// The back of the court under the stands: a tone-on-tone diamond lattice with thin gold lines and a gold rail, fading out downwards.
function vaultBackWall(c, p) {
  const m = moments(p);
  const { x0, x1 } = p.area;
  const top = 178, depth = 200, bands = 16;
  for (let k = 0; k < bands; k++) {
    const y = top + k * depth / bands;
    const fadeOut = (1 - (k + 0.5) / bands) ** 1.5;
    const a = 0.42 * fadeOut * (0.75 + 0.25 * m.glow);
    c.save();
    c.beginPath(); c.rect(x0, y, x1 - x0, depth / bands + 0.5); c.clip();
    c.fillStyle = `rgba(170, 130, 50, ${0.13 * fadeOut})`;
    c.fillRect(x0, y, x1 - x0, depth / bands + 0.5);
    c.strokeStyle = `rgba(190, 150, 60, ${a})`;
    c.lineWidth = 1.6;
    c.beginPath();
    for (let x = x0 - 160; x < x1; x += 40) {
      c.moveTo(x, top); c.lineTo(x + depth, top + depth);
      c.moveTo(x + depth, top); c.lineTo(x, top + depth);
    }
    c.stroke();
    c.fillStyle = `rgba(200, 160, 70, ${a * 1.6})`;
    for (let x = Math.floor((x0 - 160) / 80) * 80; x < x1; x += 80) {
      for (const dy of [0, 40, 80, 120, 160]) { c.beginPath(); c.arc(x + 40 * ((dy / 40) % 2) + 40, top + dy, 2, 0, TAU); c.fill(); }
    }
    c.restore();
  }
  // the gold rail where the wall meets the stands' board
  c.fillStyle = 'rgba(214, 174, 74, 0.55)';
  c.fillRect(x0, top, x1 - x0, 3);
  c.fillStyle = 'rgba(255, 244, 190, 0.35)';
  c.fillRect(x0, top, x1 - x0, 1);
}

function vaultOverlay(c, p) {
  const m = moments(p);
  vaultBackWall(c, p);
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
  // (the cash and coins fall once, when you win the match: the app's victory confetti turns into money on this background)
}

function vaultAdorn(c, p, person, gaze, tones) {
  const m = moments(p);
  const t = p.reduced ? 0 : p.t;
  const { x, y, s } = person;
  const headY = y - 15 * s, r = 11 * s;
  drawShades(c, person, gaze, 1, p, 'rgba(255, 233, 160, 0.8)');
  c.save();
  c.lineCap = 'round';
  // a necklace resting at the base of the neck: a short curve from one side of the neck down over the collarbone, with a pendant
  const kind = hashOf(person) % 3;
  // what they wear over their ordinary clothes: a tuxedo, a fur stole, a gold-buttoned jacket, or a gold-trimmed one
  const outfit = Math.floor(hashOf(person) / 3) % 4;
  const dark = 'rgba(40, 36, 44, 0.78)', shirt = '#f3eee2', gold = '#e0b842';
  if (outfit === 0) {
    c.fillStyle = shirt;
    c.beginPath(); c.moveTo(x - 5 * s, y + 0.5 * s); c.lineTo(x + 5 * s, y + 0.5 * s); c.lineTo(x, y + 17 * s); c.closePath(); c.fill();
    c.fillStyle = dark;   // the jacket's lapels
    c.beginPath(); c.moveTo(x - 5 * s, y + 0.5 * s); c.lineTo(x - 8 * s, y + 0.5 * s); c.lineTo(x - 1 * s, y + 19 * s); c.lineTo(x, y + 17 * s); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(x + 5 * s, y + 0.5 * s); c.lineTo(x + 8 * s, y + 0.5 * s); c.lineTo(x + 1 * s, y + 19 * s); c.lineTo(x, y + 17 * s); c.closePath(); c.fill();
    c.fillStyle = '#b8403f';   // bow tie
    c.beginPath(); c.moveTo(x, y + 2.4 * s); c.lineTo(x - 4.2 * s, y); c.lineTo(x - 4.2 * s, y + 4.8 * s); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(x, y + 2.4 * s); c.lineTo(x + 4.2 * s, y); c.lineTo(x + 4.2 * s, y + 4.8 * s); c.closePath(); c.fill();
    c.beginPath(); c.arc(x, y + 2.4 * s, 1.1 * s, 0, TAU); c.fill();
  } else if (outfit === 1) {
    // an off-shoulder dress: bare shoulders above a sweetheart neckline, a gold trim along it
    const w = 18 * s;
    const neck = (px, py) => { c.moveTo(x - w + 1 * s, y + 9.5 * s); c.quadraticCurveTo(x - 9 * s, y + 2 * s, x, y + 8.5 * s); c.quadraticCurveTo(x + 9 * s, y + 2 * s, x + w - 1 * s, y + 9.5 * s); };
    c.fillStyle = tones?.face ?? skinTone;
    c.beginPath();
    c.moveTo(x - w, y + 11 * s);
    c.quadraticCurveTo(x - w, y, x - w + 9 * s, y);
    c.lineTo(x + w - 9 * s, y);
    c.quadraticCurveTo(x + w, y, x + w, y + 11 * s);
    c.lineTo(x + w - 1 * s, y + 9.5 * s);
    c.quadraticCurveTo(x + 9 * s, y + 2 * s, x, y + 8.5 * s);
    c.quadraticCurveTo(x - 9 * s, y + 2 * s, x - w + 1 * s, y + 9.5 * s);
    c.closePath();
    c.fill();
    c.strokeStyle = gold;
    c.lineWidth = 0.9 * s;
    c.beginPath(); neck(); c.stroke();
    c.fillStyle = '#fff6c8';
    c.beginPath(); c.arc(x, y + 8.5 * s, 1.1 * s, 0, TAU); c.fill();
  } else if (outfit === 2) {
    // a jacket closed with a row of gold buttons, gold along the lapel
    c.strokeStyle = dark;
    c.lineWidth = 0.7 * s;
    c.beginPath(); c.moveTo(x, y + 4 * s); c.lineTo(x, y + 26 * s); c.stroke();
    c.strokeStyle = gold;
    c.lineWidth = 0.8 * s;
    c.beginPath(); c.moveTo(x - 6 * s, y + 0.5 * s); c.lineTo(x, y + 9 * s); c.lineTo(x + 6 * s, y + 0.5 * s); c.stroke();
    c.fillStyle = gold;
    for (const by of [12, 17, 22]) {
      c.beginPath(); c.arc(x + 2 * s, y + by * s, 1.2 * s, 0, TAU); c.fill();
      c.beginPath(); c.arc(x - 2 * s, y + by * s, 1.2 * s, 0, TAU); c.fill();
    }
  } else {
    // gold epaulettes, a gold sash across the chest and a pocket square
    c.fillStyle = gold;
    for (const sd of [-1, 1]) {
      c.fillRect(x + sd * 13 * s - 3.4 * s, y + 0.2 * s, 6.8 * s, 2.6 * s);
      c.fillStyle = '#fbe9a6';
      c.fillRect(x + sd * 13 * s - 3.4 * s, y + 0.2 * s, 6.8 * s, 0.7 * s);
      c.fillStyle = gold;
    }
    c.strokeStyle = gold;
    c.lineWidth = 2 * s;
    c.beginPath(); c.moveTo(x - 12 * s, y + 1.5 * s); c.lineTo(x + 12 * s, y + 19 * s); c.stroke();
    c.strokeStyle = '#fbe9a6';
    c.lineWidth = 0.5 * s;
    c.beginPath(); c.moveTo(x - 12 * s, y + 0.7 * s); c.lineTo(x + 12 * s, y + 18.2 * s); c.stroke();
  }
  const nx = 4.4 * s, ny = y + 0.8 * s, drop = y + 6 * s;
  c.lineJoin = 'round';
  if (outfit < 2) {
    // (the tuxedo and the stole come without a necklace)
  } else if (kind === 1) {
    // pearls
    c.fillStyle = '#f6f1e6';
    c.strokeStyle = 'rgba(120, 110, 100, 0.35)';
    c.lineWidth = 0.4 * s;
    for (let q = 0; q <= 8; q++) {
      const u = q / 8, bx = x - nx + 2 * nx * u, by = (1 - u) * (1 - u) * ny + 2 * u * (1 - u) * (drop + 3 * s) + u * u * ny;
      c.beginPath(); c.arc(bx, by, 1.15 * s, 0, TAU); c.fill(); c.stroke();
    }
  } else {
    c.strokeStyle = '#e0b842';
    c.lineWidth = 0.9 * s;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(x - nx, ny);
    c.quadraticCurveTo(x, drop + 3 * s, x + nx, ny);
    c.stroke();
    c.strokeStyle = 'rgba(255, 244, 190, 0.7)';
    c.lineWidth = 0.4 * s;
    c.beginPath();
    c.moveTo(x - nx, ny - 0.4 * s);
    c.quadraticCurveTo(x, drop + 2.4 * s, x + nx, ny - 0.4 * s);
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
  // some hold a fan of cash up in one raised arm, drawn like the crowd's own cheering arm (a round-ended pill from the shoulder,
  // up and a little outward, with a round hand); the person's own arm on that side is left out so they never have three
  const side = cashSide(person);
  if (side) {
    // the cheering arm, straight (a round-ended pill from the shoulder), lowered so the hand holding the cash is at neck height
    const w = 18 * s;
    const bob = p.reduced ? 0 : Math.sin(t * 2.2 + person.x) * 0.8 * s;
    const fromX = x + side * 17.5 * s, fromY = y + 24 * s;   // from the torso's flank, so the arm climbs at about 70 degrees
    const toX = x + side * 27 * s, toY = y + 0 * s + bob;
    c.lineCap = 'round';
    c.strokeStyle = tones?.torso ?? '#a89f90';
    c.lineWidth = 7 * s;
    c.beginPath();
    c.moveTo(fromX, fromY);
    c.lineTo(toX, toY);
    c.stroke();
    for (let k = -1; k <= 1; k++) {
      c.save();
      c.translate(toX, toY - 2 * s);
      c.rotate(k * 0.42);
      c.fillStyle = '#6fa175';
      c.fillRect(-0.45 * r, -1.7 * r, 0.9 * r, 1.7 * r);
      c.fillStyle = '#a9cfa9';
      c.fillRect(-0.3 * r, -1.5 * r, 0.6 * r, 0.25 * r);
      c.restore();
    }
    c.fillStyle = tones?.face ?? skinTone;
    c.beginPath();
    c.arc(toX, toY - 2 * s, 4 * s, 0, TAU);
    c.fill();
  }
  c.restore();
  void m;
}

// A brilliant-cut diamond seen from the side: flat table on top, the crown's girdle, and a pavilion that comes to a point,
// with its facet lines. (x, y) is the middle of the girdle; w is the full width.
function gem(c, x, y, w, tint = '#e8f8fa') {
  const h = w * 0.5, hw = w / 2;
  const table = hw * 0.55, crownTop = y - h * 0.55, bottom = y + h * 1.0;
  c.save();
  c.lineJoin = 'round';
  c.fillStyle = tint;
  c.beginPath();
  c.moveTo(x - table, crownTop); c.lineTo(x + table, crownTop); c.lineTo(x + hw, y); c.lineTo(x, bottom); c.lineTo(x - hw, y);
  c.closePath();
  c.fill();
  // lit and shaded facets
  c.fillStyle = 'rgba(255, 255, 255, 0.85)';
  c.beginPath(); c.moveTo(x - table, crownTop); c.lineTo(x - table * 0.1, crownTop); c.lineTo(x - hw * 0.3, y); c.lineTo(x - hw, y); c.closePath(); c.fill();
  c.fillStyle = 'rgba(112, 170, 188, 0.45)';
  c.beginPath(); c.moveTo(x + hw, y); c.lineTo(x, bottom); c.lineTo(x + hw * 0.3, y); c.closePath(); c.fill();
  c.strokeStyle = '#6fa3b4';
  c.lineWidth = Math.max(0.6, w * 0.06);
  c.beginPath();
  c.moveTo(x - table, crownTop); c.lineTo(x + table, crownTop); c.lineTo(x + hw, y); c.lineTo(x, bottom); c.lineTo(x - hw, y); c.closePath();
  c.moveTo(x - hw, y); c.lineTo(x + hw, y);
  c.moveTo(x - table * 0.1, crownTop); c.lineTo(x - hw * 0.3, y); c.lineTo(x, bottom);
  c.moveTo(x + table * 0.1, crownTop); c.lineTo(x + hw * 0.3, y); c.lineTo(x, bottom);
  c.stroke();
  c.restore();
}

// The stands in gold and diamonds: gold steps, rails and board with glints, and little diamonds set along the board.
function vaultTrim(c, p) {
  const { kind, top, h } = p.trim;
  const t = p.reduced ? 0 : p.t;
  const star = (x, y, r, a) => {
    c.globalAlpha = a;
    c.fillStyle = '#fffbe0';
    c.beginPath();
    c.moveTo(x, y - r * 2); c.lineTo(x + r * 0.45, y - r * 0.45); c.lineTo(x + r * 2, y); c.lineTo(x + r * 0.45, y + r * 0.45);
    c.lineTo(x, y + r * 2); c.lineTo(x - r * 0.45, y + r * 0.45); c.lineTo(x - r * 2, y); c.lineTo(x - r * 0.45, y - r * 0.45);
    c.closePath();
    c.fill();
    c.globalAlpha = 1;
  };
  if (kind === 'step') {
    c.fillStyle = 'rgba(214, 170, 60, 0.28)';
    c.fillRect(30, top, 840, h);
    const g = c.createLinearGradient(0, top, 0, top + 4);
    g.addColorStop(0, '#fff1b0'); g.addColorStop(0.35, '#e9c04e'); g.addColorStop(1, '#b98a24');
    c.fillStyle = g;
    c.fillRect(30, top, 840, 4);
    for (let i = 0; i < 6; i++) {
      const gx = 60 + ((i * 0.618 + top * 0.013) % 1) * 780;
      const tw = Math.max(0, Math.sin(t * 1.3 + i * 2.3 + top));
      if (tw > 0.3) star(gx, top + 1.5, 1.2 + tw * 1.6, 0.9 * tw);
    }
    return;
  }
  // rails
  for (const rx of [24, 868]) {
    const g = c.createLinearGradient(rx, 0, rx + 8, 0);
    g.addColorStop(0, '#b98a24'); g.addColorStop(0.35, '#fbe9a6'); g.addColorStop(0.7, '#e2b840'); g.addColorStop(1, '#a87c1e');
    c.fillStyle = g;
    c.fillRect(rx, 0, 8, 178);
  }
  // the board: a gold band with a row of diamonds
  const g = c.createLinearGradient(0, 152, 0, 178);
  g.addColorStop(0, '#f6dd8a'); g.addColorStop(0.25, '#e2b840'); g.addColorStop(0.7, '#c99a2c'); g.addColorStop(1, '#a87c1e');
  c.globalAlpha = 0.92;
  c.fillStyle = g;
  c.fillRect(0, 152, 900, 26);
  c.globalAlpha = 1;
  c.fillStyle = '#fff3c0';
  c.fillRect(0, 152, 900, 2);
  for (let x = 30; x < 900; x += 60) gem(c, x, 163, 18);
  for (let i = 0; i < 7; i++) {
    const tw = Math.max(0, Math.sin(t * 1.1 + i * 2.7));
    if (tw > 0.35) star(20 + ((i * 0.7548) % 1) * 860, 154 + (i % 3) * 8, 1.6 + tw * 2.2, 0.95 * tw);
  }
}

const drawers = { vault: { overlay: vaultOverlay, adorn: vaultAdorn, trim: vaultTrim }, weather: { scenery: weatherScenery, overlay: weatherOverlay, adorn: weatherAdorn, covers: p => (ageOf(p, weatherNow(p) && p.state.coatAt) < 1.8 ? 2 : p.state.w.rain > 0.35 ? 1 : 0) } };

export const backdropIds = Object.keys(drawers);

// Draws one layer of a background; false when the background has none (the plain stadium).
export function drawBackdrop(c, id, p, layer, extra, more, tones) {
  const draw = drawers[id]?.[layer];
  if (!draw) return false;
  c.save();
  draw(c, p, extra, more, tones);
  c.restore();
  return true;
}

// True while a spectator is zipped into a coat that keeps their arms in (so the crowd keeps them down).
// 1 while a coat keeps their arms in, 2 for a moment when it has just gone on or off (they sit that point out), else 0.
export function backdropCovers(id, p) {
  return drawers[id]?.covers?.(p) ?? 0;
}

// True when a background puts its own performers in the front row (the people sitting there are left out).
// The arm a person holds up for the background (so the crowd's own arm on that side is left out), or 0.
export function backdropArm(id, person) {
  return id === 'vault' ? cashSide(person) : 0;
}

// The colour of the clothes a background dresses a person in, or undefined.
export function backdropDress(id, person) {
  return id === 'vault' ? suitOf(person) : undefined;
}

export function backdropHasFrontRow(id) {
  return !!drawers[id]?.frontRow;
}
