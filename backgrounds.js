// How each background is drawn (the list and prices are in rackets.js). A background only changes what is behind and over the
// court on the owner's own screen; it never touches play, and it stays calm so the shuttle is always easy to follow.
// Two layers: 'scenery' is painted inside the stands (after the wall, before the people), 'overlay' over the whole court (after
// the net, before the rackets and the shuttle). `p`:
//   t        seconds
//   lead     my score minus theirs (0 when level)
//   state    an object the background keeps between frames
//   reduced  no movement of its own
//   width, floor   the court's size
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
function weatherWeights(p) {
  const state = p.state;
  const goal = p.lead > 0 ? 'sun' : p.lead < 0 ? 'rain' : 'cloud';
  const dt = state.t === undefined ? 1 : clamp(p.t - state.t, 0, 0.1);
  state.t = p.t;
  const w = state.w ??= { sun: goal === 'sun' ? 1 : 0, cloud: goal === 'cloud' ? 1 : 0, rain: goal === 'rain' ? 1 : 0 };
  const step = Math.min(1, dt * 1.6);   // about a second and a half to turn
  for (const key of Object.keys(w)) w[key] += ((key === goal ? 1 : 0) - w[key]) * step;
  return w;
}

function weatherScenery(c, p) {
  const w = weatherWeights(p);
  const t = p.reduced ? 0 : p.t;
  for (const [index, win] of windows.entries()) {
    c.save();
    c.beginPath();
    c.rect(win.x, 6, win.w, 118);
    c.clip();
    // The sky in each window: pale blue, grey, or slate, mixed by how the weather is turning.
    const sky = c.createLinearGradient(0, 6, 0, 124);
    sky.addColorStop(0, `rgb(${Math.round(190 * w.sun + 178 * w.cloud + 108 * w.rain)}, ${Math.round(224 * w.sun + 184 * w.cloud + 124 * w.rain)}, ${Math.round(240 * w.sun + 190 * w.cloud + 140 * w.rain)})`);
    sky.addColorStop(1, `rgb(${Math.round(232 * w.sun + 214 * w.cloud + 150 * w.rain)}, ${Math.round(238 * w.sun + 218 * w.cloud + 162 * w.rain)}, ${Math.round(236 * w.sun + 220 * w.cloud + 172 * w.rain)})`);
    c.globalAlpha = 1;
    c.fillStyle = sky;
    c.fillRect(win.x, 6, win.w, 118);
    if (w.sun > 0.02 && index === 2) {
      const glow = c.createRadialGradient(win.x + 70, 46, 4, win.x + 70, 46, 70);
      glow.addColorStop(0, `rgba(255, 244, 190, ${0.95 * w.sun})`);
      glow.addColorStop(1, 'rgba(255, 244, 190, 0)');
      c.fillStyle = glow;
      c.fillRect(win.x, 6, win.w, 118);
      c.globalAlpha = w.sun;
      c.fillStyle = '#f7d26a';
      c.beginPath();
      c.arc(win.x + 70, 46, 17, 0, TAU);
      c.fill();
    }
    const drift = ((index * 61 + t * (6 + index * 1.5)) % (win.w + 90)) - 45;
    cloud(c, win.x + drift, 44 + (index % 3) * 14, 17, 0.9 * Math.max(w.cloud, w.rain * 0.9), w.rain > w.cloud ? '#8794a0' : '#f4f6f4');
    if (w.sun > 0.02 && index !== 2) cloud(c, win.x + drift, 40 + (index % 2) * 18, 13, 0.7 * w.sun, '#ffffff');
    if (w.rain > 0.02) {
      c.globalAlpha = 0.45 * w.rain;
      c.strokeStyle = '#d8e4ee';
      c.lineWidth = 1.4;
      for (let i = 0; i < 9; i++) {
        const x = win.x + ((i * 29 + index * 13) % win.w);
        const y = 6 + ((i * 47 + t * 260) % 118);
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x - 4, y + 12);
        c.stroke();
      }
    }
    c.restore();
  }
  c.globalAlpha = 1;
}

function weatherOverlay(c, p) {
  const w = weatherWeights(p);
  const t = p.reduced ? 0 : p.t;
  const { width, floor } = p;
  c.save();
  // The light of the day over everything: warm, grey or dark.
  if (w.sun > 0.01) {
    c.fillStyle = '#ffd47a';
    c.globalAlpha = 0.07 * w.sun;
    c.fillRect(0, 0, width, floor);
    c.fillStyle = '#fff1b8';
    for (let k = 0; k < 4; k++) {
      const sway = Math.sin(t * 0.4 + k * 1.7) * 18;
      const x0 = 150 + k * 190 + sway;
      c.globalAlpha = (0.055 + 0.02 * Math.sin(t * 0.7 + k)) * w.sun;
      c.beginPath();
      c.moveTo(x0, 0);
      c.lineTo(x0 + 70, 0);
      c.lineTo(x0 + 70 + 160, floor);
      c.lineTo(x0 + 160, floor);
      c.closePath();
      c.fill();
    }
  }
  if (w.cloud > 0.01) {
    c.fillStyle = '#7f8a90';
    c.globalAlpha = 0.11 * w.cloud;
    c.fillRect(0, 0, width, floor);
    for (let k = 0; k < 4; k++) cloud(c, ((k * 270 + t * 12) % (width + 240)) - 120, 8 + (k % 2) * 16, 34, 0.22 * w.cloud, '#aab3b8');
  }
  if (w.rain > 0.01) {
    c.fillStyle = '#3d5568';
    c.globalAlpha = 0.17 * w.rain;
    c.fillRect(0, 0, width, floor);
    c.strokeStyle = '#d6e4f0';
    c.lineWidth = 1.3;
    c.globalAlpha = 0.3 * w.rain;
    c.beginPath();
    for (let i = 0; i < 70; i++) {
      const x = (i * 97 + t * 90) % (width + 80) - 40;
      const y = (i * 53 % floor + t * (560 + (i % 5) * 45)) % floor;
      c.moveTo(x, y);
      c.lineTo(x - 7, y + 17);
    }
    c.stroke();
    // Small rings where the drops land on the floor.
    c.globalAlpha = 0.28 * w.rain;
    c.lineWidth = 1;
    for (let i = 0; i < 6; i++) {
      const age = ((t * 1.3 + i * 0.37) % 1);
      c.beginPath();
      c.ellipse(80 + i * 148 + (i % 2) * 40, floor + 10 + (i % 3) * 3, 3 + age * 12, 1 + age * 3.5, 0, 0, TAU);
      c.stroke();
    }
  }
  c.restore();
}

const drawers = { weather: { scenery: weatherScenery, overlay: weatherOverlay } };

export const backdropIds = Object.keys(drawers);

// Draws one layer of a background; false when the background has none (the plain stadium).
export function drawBackdrop(c, id, p, layer) {
  const draw = drawers[id]?.[layer];
  if (!draw) return false;
  c.save();
  draw(c, p);
  c.restore();
  return true;
}
