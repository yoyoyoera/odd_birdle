// HOT POTATO's bird: it heats up (colour and a bright rim) and drags a thin flat tail behind it. The outline, which is
// also what can be hit, is never covered. heat 0..1; (vx, vy) is the way it flies; t (seconds) drives the flicker.
const mix = (a, b, u) => {
  const parts = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const from = parts(a), to = parts(b);
  return `rgb(${from.map((value, i) => Math.round(value + (to[i] - value) * u))})`;
};

// Long thin shapes would be lost in a strong tail: they get a fainter one.
export const tailStrength = (rings, size) => {
  let area = 0;
  for (const ring of rings) ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length]; area += p.x * q.y - q.x * p.y; });
  return Math.min(1, Math.max(0.55, Math.abs(area) / 2 / (size * size * 1.4)));
};

// Which way the flame points is a spring, not a snapshot: a hit turns it over a moment, and a bird that is nearly
// still (the top of a lob) cannot make it flip back and forth. Angle in radians, 0 = right, so up is -PI/2.
const flame = { angle: -Math.PI / 2, spin: 0, time: undefined };
const wrapAngle = a => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
export function aimFlame(dx, dy, t, move = flame) {
  const dt = move.time === undefined ? Infinity : t - move.time;
  move.time = t;
  const speed = Math.hypot(dx, dy);
  if (dt <= 0 || dt > 0.25) {   // a new bird, a new match or a long pause: no turning to show
    move.spin = 0;
    if (speed > 1e-3) move.angle = Math.atan2(dy, dx);
    return move.angle;
  }
  if (speed > 0.2) {   // too small a push has no real direction: keep the way it already points
    const diff = wrapAngle(Math.atan2(dy, dx) - move.angle);
    // Spring toward the wanted way with some drag, and never faster than about two turns a second.
    move.spin += (130 * diff - 17 * move.spin) * Math.min(dt, 0.05);
    move.spin = Math.max(-12, Math.min(12, move.spin));
  } else move.spin *= 0.9;
  move.angle = wrapAngle(move.angle + move.spin * Math.min(dt, 0.05));
  return move.angle;
}

// `move` keeps the flame's turning for one burning thing; a second one (a racket) passes its own.
export function drawHotShuttle(ctx, { x, y, rings, size, vx, vy, heat, t, ink, move, tail = true }) {
  const body = () => {
    ctx.beginPath();
    for (const ring of rings) {
      ring.forEach((point, i) => ctx[i ? 'lineTo' : 'moveTo'](x + point.x, y + point.y));
      ctx.closePath();
    }
  };
  const alpha = ctx.globalAlpha;
  // A bird that has only just arrived has no tail yet.
  if (tail && heat > 0.22) {
    const grown = (heat - 0.22) / 0.78;
    const strength = tailStrength(rings, size);
    // Away from where it is going; a slow bird's flame leans up.
    const angle = aimFlame(-vx / 260, -vy / 260 - 0.55, t, move);
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const nx = -dy, ny = dx, radius = size * 0.82, reach = size * (1 + 2.7 * grown);
    for (const [colour, wide, long, phase] of [['#d9622f', 1, 1, 0], ['#f09a50', 0.66, 0.72, 2.1], ['#ffd27f', 0.34, 0.44, 4.2]]) {
      const w = radius * wide * (0.5 + 0.5 * grown), l = reach * long;
      const wag = Math.sin(t * 17 + phase) * size * 0.3, wag2 = Math.sin(t * 23 + phase * 2) * size * 0.2;
      ctx.beginPath();
      ctx.moveTo(x + nx * w, y + ny * w);
      ctx.quadraticCurveTo(x + dx * l * 0.55 + nx * (w * 0.9 + wag2), y + dy * l * 0.55 + ny * (w * 0.9 + wag2), x + dx * l + nx * wag, y + dy * l + ny * wag);
      ctx.quadraticCurveTo(x + dx * l * 0.5 - nx * (w * 0.55 - wag2), y + dy * l * 0.5 - ny * (w * 0.55 - wag2), x - nx * w, y - ny * w);
      ctx.quadraticCurveTo(x - dx * w * 1.1, y - dy * w * 1.1, x + nx * w, y + ny * w);
      ctx.globalAlpha = alpha * (0.5 + 0.5 * grown) * strength;
      ctx.fillStyle = colour;
      ctx.fill();
    }
    // A few square sparks falling behind.
    for (let i = 0; i < Math.round(grown * 4); i++) {
      const age = (t * 2.2 + i * 0.37) % 1, side = Math.sin(i * 7.3) * size * 0.9, s = 3.2 * (1 - age) + 1;
      ctx.globalAlpha = alpha * (1 - age) * strength;
      ctx.fillStyle = i % 2 ? '#f09a50' : '#d9622f';
      ctx.fillRect(x + dx * reach * (0.7 + age) + nx * side - s / 2, y + dy * reach * (0.7 + age) + ny * side - s / 2, s, s);
    }
    ctx.globalAlpha = alpha;
  }
  if (heat > 0.2) {
    const pulse = heat > 0.8 ? 0.5 + 0.5 * Math.sin(t * 26) : 0;
    body();
    ctx.lineJoin = 'round';
    ctx.strokeStyle = mix('#e58a44', '#ffd27f', pulse);
    ctx.lineWidth = 2 + 4 * heat;
    ctx.stroke();
  }
  body();
  ctx.fillStyle = heat < 0.5 ? mix(ink, '#a9512f', heat / 0.5) : mix('#a9512f', '#d4431f', (heat - 0.5) / 0.5);
  ctx.fill('evenodd');
}
