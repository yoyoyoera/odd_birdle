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

// --- Cheer squad: bunting and banners on the wall, fans waving flags and shaking pom-poms, confetti on every point -------------
const cheerColours = ['#d9695c', '#e8b94a', '#5b8fc4', '#64a67e', '#9b78c4'];

function cheerScenery(c, p) {
  const m = moments(p);
  const t = p.reduced ? 0 : p.t;
  const lift = clamp(0.35 + p.lead * 0.2, 0.1, 1);   // the bunting swings wider the better you are doing
  // bunting: a sagging string with a flag every 22 units
  for (const [from, to, y0] of [[40, 450, 14], [450, 862, 14]]) {
    const sag = 16;
    c.strokeStyle = 'rgba(60, 50, 40, 0.5)';
    c.lineWidth = 1.2;
    c.beginPath();
    for (let x = from; x <= to; x += 6) {
      const u = (x - from) / (to - from);
      const yy = y0 + Math.sin(u * Math.PI) * sag;
      if (x === from) c.moveTo(x, yy); else c.lineTo(x, yy);
    }
    c.stroke();
    for (let x = from + 14, k = 0; x < to - 8; x += 22, k++) {
      const u = (x - from) / (to - from);
      const yy = y0 + Math.sin(u * Math.PI) * sag;
      const swing = Math.sin(t * 2 + k * 0.9) * 2.5 * lift;
      c.fillStyle = cheerColours[k % cheerColours.length];
      c.beginPath();
      c.moveTo(x - 7, yy);
      c.lineTo(x + 7, yy);
      c.lineTo(x + swing, yy + 17);
      c.closePath();
      c.fill();
    }
  }
  void m;
}

function cheerOverlay(c, p) {
  const m = moments(p);
  const { x0, y0, x1, y1 } = p.area;
  const spanX = x1 - x0, spanY = y1 - y0;
  const age = p.t - (m.popAt ?? -99);
  if (age < 3 && !p.reduced) {
    const fade = 1 - smooth((age - 2.3) / 0.7);
    for (let i = 0; i < 80; i++) {
      const vy = 170 + (i % 6) * 38, delay = (i % 9) * 0.07;
      const a = age - delay;
      if (a < 0) continue;
      const px = x0 + ((i * 0.6180339) % 1) * spanX + Math.sin(a * 3 + i) * 16;
      const py = y0 - 20 + a * vy;
      if (py > y1 + 10) continue;
      c.save();
      c.translate(px, py);
      c.rotate(i + a * (3 + i % 5));
      c.scale(1, Math.abs(Math.cos(a * 4 + i)) * 0.8 + 0.2);
      c.globalAlpha = 0.85 * fade;
      c.fillStyle = cheerColours[i % cheerColours.length];
      c.fillRect(-4, -2, 8, 4);
      c.restore();
    }
  }
}


// Long straight banners hang from the top of the stands over the pillars, down past the board toward the court, all the time.
function cheerFront(c, p) {
  for (let k = 0; k < 7; k++) {
    const x = 43 + 130 * k;
    if (x < p.span[0] || x > p.span[1]) continue;
    const top = 2, len = 214 + (k % 2) * 26, w = 22;
    c.fillStyle = cheerColours[(k * 2) % cheerColours.length];
    c.beginPath();
    c.moveTo(x - w / 2, top);
    c.lineTo(x + w / 2, top);
    c.lineTo(x + w / 2, top + len);
    c.lineTo(x, top + len - 15);
    c.lineTo(x - w / 2, top + len);
    c.closePath();
    c.fill();
    c.fillStyle = 'rgba(255, 255, 255, 0.28)';
    c.fillRect(x - w / 2 + 3, top, 3, len - 6);
    c.fillStyle = '#fff4cf';
    c.beginPath();
    for (let q = 0; q < 10; q++) {
      const a = -Math.PI / 2 + q * Math.PI / 5, rr = q % 2 ? 3.2 : 7.5;
      c.lineTo(x + Math.cos(a) * rr, 70 + Math.sin(a) * rr);
    }
    c.closePath();
    c.fill();
    c.fillStyle = '#6e5d47';
    c.fillRect(x - w / 2 - 3, top - 2, w + 6, 5);
  }
}

// The front row of the stands is the squad: white uniforms, ponytails, pom-poms, all moving together (more when you score).
const uniform = { skin: '#f2d7c0', white: '#fdfcf8', whiteS: '#e2dccd', coral: '#d9695c', navy: '#35506b', hair: '#4a372e', ink: '#2f2a26' };
function limb(c, points, width, colour) {
  c.strokeStyle = colour;
  c.lineWidth = width;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.beginPath();
  points.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)));
  c.stroke();
}
function pomPom(c, x, y, r) {
  for (let k = 0; k < 10; k++) {
    const a = k / 10 * TAU;
    c.fillStyle = k % 2 ? uniform.coral : '#f0a79a';
    c.beginPath();
    c.arc(x + Math.cos(a) * r * 0.85, y + Math.sin(a) * r * 0.85, r * 0.62, 0, TAU);
    c.fill();
  }
  c.fillStyle = uniform.coral;
  c.beginPath(); c.arc(x, y, r * 0.8, 0, TAU); c.fill();
  c.fillStyle = '#f6c3b9';
  c.beginPath(); c.arc(x - r * 0.15, y - r * 0.15, r * 0.42, 0, TAU); c.fill();
}
function cheerleader(c, x, footY, sc, pose, t, vigor, flip) {
  const U = uniform;
  const hop = Math.abs(Math.sin(t * 4.2 + pose.phase)) * (1.5 + 8 * vigor);
  const swing = Math.sin(t * 8.4 + pose.phase) * (1 + 3.5 * vigor);
  c.save();
  c.translate(x, footY - hop * sc);
  c.scale(sc * flip, sc);
  // shadow stays on the step
  c.fillStyle = 'rgba(60, 50, 40, 0.16)';
  c.beginPath(); c.ellipse(0, hop + 2, 20, 4.5, 0, 0, TAU); c.fill();
  // arms by pose: 0 = both up in a V, 1 = one up and one out, 2 = megaphone
  const up = (d, k) => [[d * 6, -88], [d * (17 + swing * 0.2), -97 - swing * 0.3], [d * (26 + swing * 0.4), -118 + k]];
  const armL = pose.kind === 2 ? [[-6, -88], [-17, -80], [-10, -66]] : up(-1, 0);
  const armR = pose.kind === 0 ? up(1, 0) : pose.kind === 1 ? [[6, -88], [18, -90], [30, -82 + swing * 0.4]] : [[6, -88], [14, -88], [9, -99]];
  // ponytail first, behind everything
  const sway = Math.sin(t * 4.2 + pose.phase - 0.8) * 3;
  limb(c, [[6, -113], [22 + sway, -118], [24 + sway, -102], [15 + sway * 0.5, -94]], 7.5, U.hair);
  // legs, straight, under the skirt
  const stance = pose.kind === 1 ? 7 : 3;
  limb(c, [[-3, -58], [-6 - stance * 0.4, -30], [-8 - stance, 0]], 5.6, U.skin);
  limb(c, [[3, -58], [6 + stance * 0.4, -30], [8 + stance, 0]], 5.6, U.skin);
  for (const d of [-1, 1]) {
    const fx = d * (8 + stance);
    c.fillStyle = U.white; c.fillRect(fx - 3.3, -13, 6.6, 12);
    c.fillStyle = U.navy; c.fillRect(fx - 3.3, -9, 6.6, 1.8);
    c.fillStyle = U.white;
    c.beginPath(); c.moveTo(fx - 3.4, -2); c.lineTo(fx - 3.4, 4); c.quadraticCurveTo(fx - 3.4, 7, fx, 7); c.lineTo(fx + 8, 7); c.quadraticCurveTo(fx + 10, 7, fx + 10, 4.5); c.quadraticCurveTo(fx + 10, 2, fx + 7, 1.6); c.lineTo(fx + 3.4, 0.6); c.lineTo(fx + 3.4, -2); c.closePath(); c.fill();
    c.fillStyle = U.coral; c.fillRect(fx + 1, 2.4, 6, 1.2);
  }
  limb(c, [[-6, -88], ...armL.slice(1)].slice(0, 3), 4.6, U.skin);
  // pleated skirt with coral and navy hem bands
  c.fillStyle = U.white;
  c.beginPath(); c.moveTo(-8.5, -62); c.lineTo(8.5, -62); c.lineTo(17, -42); c.quadraticCurveTo(0, -37, -17, -42); c.closePath(); c.fill();
  c.strokeStyle = U.whiteS; c.lineWidth = 1.1;
  for (const q of [-12, -6, 0, 6, 12]) { c.beginPath(); c.moveTo(q * 0.55, -62); c.lineTo(q * 1.3, -40); c.stroke(); }
  c.fillStyle = U.coral;
  c.beginPath(); c.moveTo(-15.8, -45.5); c.quadraticCurveTo(0, -40.5, 15.8, -45.5); c.lineTo(17, -42); c.quadraticCurveTo(0, -37, -17, -42); c.closePath(); c.fill();
  c.fillStyle = U.navy;
  c.beginPath(); c.moveTo(-16.6, -43); c.quadraticCurveTo(0, -38, 16.6, -43); c.lineTo(17.2, -41); c.quadraticCurveTo(0, -36, -17.2, -41); c.closePath(); c.fill();
  // midriff and crop top with a V neck and a star
  c.fillStyle = U.skin;
  c.fillRect(-7.2, -70, 14.4, 8);
  c.fillStyle = U.white;
  c.beginPath(); c.moveTo(-6.4, -89); c.quadraticCurveTo(0, -92, 6.4, -89); c.lineTo(8, -72); c.quadraticCurveTo(0, -69.5, -8, -72); c.closePath(); c.fill();
  c.fillStyle = U.navy;
  c.beginPath(); c.moveTo(-8, -72); c.quadraticCurveTo(0, -69.5, 8, -72); c.lineTo(8.2, -70); c.quadraticCurveTo(0, -67.5, -8.2, -70); c.closePath(); c.fill();
  c.strokeStyle = U.navy; c.lineWidth = 1.5; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(-4.2, -89.5); c.lineTo(0, -83); c.lineTo(4.2, -89.5); c.stroke();
  c.fillStyle = U.coral;
  c.beginPath();
  for (let q = 0; q < 10; q++) { const a = -Math.PI / 2 + q * Math.PI / 5, rr = q % 2 ? 1.9 : 4.3; c.lineTo(Math.cos(a) * rr, -78 + Math.sin(a) * rr); }
  c.closePath(); c.fill();
  limb(c, [[6, -88], ...armR.slice(1)], 4.6, U.skin);
  // hands, pom-poms, megaphone
  c.fillStyle = U.skin;
  for (const h of [armL[2], armR[2]]) { c.beginPath(); c.arc(h[0], h[1], 2.8, 0, TAU); c.fill(); }
  if (pose.kind !== 2) pomPom(c, armL[2][0] - 1, armL[2][1] - 4, 7);
  if (pose.kind === 0) pomPom(c, armR[2][0] + 1, armR[2][1] - 4, 7);
  if (pose.kind === 1) pomPom(c, armR[2][0] + 1, armR[2][1] - 3, 7);
  // neck, head, hair, bow, face: eyes and blush, no mouth
  c.fillStyle = U.skin;
  c.fillRect(-2.4, -95, 4.8, 7);
  c.beginPath(); c.arc(0, -103, 11, 0, TAU); c.fill();
  c.fillStyle = U.hair;
  c.beginPath(); c.moveTo(-11.4, -104); c.quadraticCurveTo(-12, -116, 0, -116.5); c.quadraticCurveTo(12, -116, 11.4, -104); c.quadraticCurveTo(8, -108.5, 2, -109); c.quadraticCurveTo(-6, -109, -11.4, -104); c.closePath(); c.fill();
  c.save(); c.translate(6, -113);
  c.fillStyle = U.coral;
  c.beginPath(); c.moveTo(0, 0); c.lineTo(-9, -6); c.lineTo(-9, 6); c.closePath(); c.fill();
  c.beginPath(); c.moveTo(0, 0); c.lineTo(9, -6); c.lineTo(9, 6); c.closePath(); c.fill();
  c.fillStyle = '#b9524a'; c.beginPath(); c.arc(0, 0, 2.4, 0, TAU); c.fill();
  c.restore();
  c.fillStyle = U.ink;
  for (const d of [-1, 1]) { c.beginPath(); c.arc(d * 4.2, -103, 1.7, 0, TAU); c.fill(); }
  c.fillStyle = 'rgba(239, 179, 164, 0.7)';
  for (const d of [-1, 1]) { c.beginPath(); c.arc(d * 7, -98.8, 2, 0, TAU); c.fill(); }
  if (pose.kind === 2) {
    c.save(); c.translate(armR[2][0] + 1, armR[2][1] + 1); c.rotate(-0.14);
    c.fillStyle = '#e8b94a';
    c.beginPath(); c.moveTo(0, -4); c.lineTo(22, -11); c.lineTo(22, 11); c.lineTo(0, 4); c.closePath(); c.fill();
    c.fillStyle = '#c99a2e'; c.beginPath(); c.ellipse(22, 0, 3, 11, 0, 0, TAU); c.fill();
    c.restore();
    c.fillStyle = U.skin; c.beginPath(); c.arc(armR[2][0], armR[2][1] + 1, 2.8, 0, TAU); c.fill();
  }
  c.restore();
}

// The row itself: two squad members in every gap between pillars on the owner's half.
function cheerRow(c, p) {
  const m = moments(p);
  const t = p.reduced ? 0 : p.t;
  const popAge = p.t - (m.popAt ?? -99);
  const vigor = p.lead < 0 ? 0.05 : clamp(0.25 + 0.2 * p.lead, 0, 0.6) + clamp(1 - popAge / 1.8, 0, 1) * 0.8;
  let n = 0;
  for (let gap = 0; gap < 6; gap++) {
    const mid = 108 + 130 * gap;
    for (const off of [-29, 29]) {
      const x = mid + off;
      if (x < p.span[0] || x > p.span[1]) continue;
      const kind = (n + (off > 0 ? 1 : 0)) % 3 === 2 ? 2 : (n % 2);
      cheerleader(c, x, 152, 0.8, { kind, phase: n * 0.35 }, t, Math.min(1, vigor), off < 0 ? 1 : -1);
      n++;
    }
  }
}

function cheerAdorn(c, p, person) {
  const m = moments(p);
  const t = p.reduced ? 0 : p.t;
  const { x, y, s } = person;
  const headY = y - 15 * s, r = 11 * s;
  const kind = hashOf(person) % 4;
  const popAge = p.t - (m.popAt ?? -99);
  const fever = clamp(1 - popAge / 2.2, 0, 1);            // a point for you: everything waves harder
  const mood = p.lead < 0 ? 0.45 : 1;                       // behind: flags droop, pom-poms barely move
  const colour = cheerColours[(person.row + person.hair * 2 + person.face) % cheerColours.length];
  const side = person.x < 450 ? 1 : -1;
  c.save();
  c.lineCap = 'round';
  c.lineJoin = 'round';
  if (kind === 0 || kind === 3) {
    // a team headband
    c.fillStyle = colour;
    c.fillRect(x - r * 0.98, headY - 0.55 * r, r * 1.96, 0.28 * r);
  } else if (kind === 1 || kind === 2) {
    // a flag on a pole in one hand, waving
    const px = x + side * 1.5 * r, handY = headY + 1.2 * r, top = headY - (1.7 + 0.5 * fever) * r * (mood < 1 ? 0.7 : 1);
    const tilt = (mood < 1 ? side * 0.25 : Math.sin(t * 3 + person.x) * 0.08 * (1 + fever * 2));
    const tx = px + Math.sin(tilt) * (handY - top), ty = handY - Math.cos(tilt) * (handY - top);
    c.strokeStyle = '#5a4d40';
    c.lineWidth = 0.14 * r;
    c.beginPath();
    c.moveTo(px, handY);
    c.lineTo(tx, ty);
    c.stroke();
    // the flag: a ribbon rippling away from the pole
    c.fillStyle = colour;
    c.beginPath();
    const len = 1.9 * r, hgt = 1.15 * r, wave = Math.sin(t * (4 + 6 * fever)) * (0.18 + 0.3 * fever) * r * mood;
    const dir = mood < 1 ? 0.2 : 1;
    c.moveTo(tx, ty);
    c.quadraticCurveTo(tx + side * len * 0.5 * dir, ty + wave, tx + side * len * dir, ty + 0.1 * r + (mood < 1 ? 0.9 * r : 0));
    c.lineTo(tx + side * len * dir, ty + hgt + 0.1 * r + (mood < 1 ? 0.5 * r : 0));
    c.quadraticCurveTo(tx + side * len * 0.5 * dir, ty + hgt - wave, tx, ty + hgt);
    c.closePath();
    c.fill();
    c.fillStyle = skinTone;
    c.beginPath();
    c.arc(px, handY, 0.26 * r, 0, TAU);
    c.fill();
  }
  c.restore();
}

// --- Vault: a steel wall with a round vault door, fans in shades and gold chains, cash and coins raining on every point -----------
function vaultScenery(c, p) {
  const m = moments(p);
  const t = p.reduced ? 0 : p.t;
  const glow = clamp(0.25 + m.glow * 0.75, 0, 1);
  const steel = c.createLinearGradient(0, 0, 0, 152);
  steel.addColorStop(0, '#9aa3a9');
  steel.addColorStop(1, '#7c868d');
  c.fillStyle = steel;
  c.fillRect(0, 0, 900, 152);
  // rivets along panel seams
  c.fillStyle = 'rgba(40, 48, 54, 0.28)';
  for (let x = 40; x < 880; x += 26) for (const y of [8, 144]) { c.beginPath(); c.arc(x, y, 2, 0, TAU); c.fill(); }
  // a round vault door in each half: heavy rings, bolts, a spoked wheel, gold light leaking from behind it
  for (const cx of [225, 675]) {
    const cy = 74;
    const halo = c.createRadialGradient(cx, cy, 30, cx, cy, 86);
    halo.addColorStop(0, `rgba(240, 196, 74, ${0.5 * glow})`);
    halo.addColorStop(1, 'rgba(240, 196, 74, 0)');
    c.fillStyle = halo;
    c.fillRect(cx - 90, cy - 90, 180, 180);
    c.fillStyle = '#5d676e';
    c.beginPath(); c.arc(cx, cy, 66, 0, TAU); c.fill();
    c.fillStyle = '#aeb6bb';
    c.beginPath(); c.arc(cx, cy, 60, 0, TAU); c.fill();
    c.fillStyle = '#8a949a';
    c.beginPath(); c.arc(cx, cy, 46, 0, TAU); c.fill();
    c.fillStyle = '#5d676e';
    for (let k = 0; k < 12; k++) {
      const a = k * TAU / 12;
      c.beginPath(); c.arc(cx + Math.cos(a) * 53, cy + Math.sin(a) * 53, 3, 0, TAU); c.fill();
    }
    // the wheel, turning a little
    const turn = Math.sin(t * 0.3) * 0.15;
    c.strokeStyle = '#4b555b';
    c.lineWidth = 5;
    c.lineCap = 'round';
    for (let k = 0; k < 3; k++) {
      const a = turn + k * Math.PI / 3;
      c.beginPath();
      c.moveTo(cx + Math.cos(a) * 34, cy + Math.sin(a) * 34);
      c.lineTo(cx - Math.cos(a) * 34, cy - Math.sin(a) * 34);
      c.stroke();
    }
    c.fillStyle = '#e1b94a';
    c.beginPath(); c.arc(cx, cy, 11, 0, TAU); c.fill();
    c.fillStyle = '#fbe9a6';
    c.beginPath(); c.arc(cx - 3, cy - 3, 3.5, 0, TAU); c.fill();
  }
  // gold bars stacked in the corners
  for (const [bx, rowsN] of [[56, 3], [844, 3]]) {
    for (let row = 0; row < rowsN; row++) for (let k = 0; k <= row; k++) {
      const gx = bx + (k - row / 2) * 22 - 10, gy = 140 - row * 11;
      c.fillStyle = '#d9ab3b';
      c.fillRect(gx, gy, 20, 10);
      c.fillStyle = '#f3d77a';
      c.fillRect(gx + 2, gy + 1.5, 16, 2.5);
    }
  }
}

function vaultOverlay(c, p) {
  const m = moments(p);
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
  // a gold chain round the neck with a gem
  c.strokeStyle = '#e0b842';
  c.lineWidth = 0.2 * r;
  c.beginPath();
  c.moveTo(x - 0.8 * r, headY + 0.95 * r);
  c.quadraticCurveTo(x, headY + 2.05 * r, x + 0.8 * r, headY + 0.95 * r);
  c.stroke();
  const gem = ['#6fc6e6', '#e7746e', '#9be08f'][hashOf(person) % 3];
  c.fillStyle = gem;
  c.beginPath();
  c.moveTo(x, headY + 1.45 * r);
  c.lineTo(x + 0.28 * r, headY + 1.72 * r);
  c.lineTo(x, headY + 2.02 * r);
  c.lineTo(x - 0.28 * r, headY + 1.72 * r);
  c.closePath();
  c.fill();
  const flash = Math.max(0, Math.sin(t * 2.3 + person.x));
  if (flash > 0.85) {
    c.fillStyle = 'rgba(255, 255, 255, 0.9)';
    c.fillRect(x - 0.05 * r, headY + 1.45 * r, 0.1 * r, 0.5 * r);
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

const drawers = { cheer: { scenery: cheerScenery, overlay: cheerOverlay, adorn: cheerAdorn, front: cheerFront, row: cheerRow, frontRow: true }, vault: { scenery: vaultScenery, overlay: vaultOverlay, adorn: vaultAdorn }, weather: { scenery: weatherScenery, overlay: weatherOverlay, adorn: weatherAdorn, covers: p => (ageOf(p, weatherNow(p) && p.state.coatAt) < 1.8 ? 2 : p.state.w.rain > 0.35 ? 1 : 0) } };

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
