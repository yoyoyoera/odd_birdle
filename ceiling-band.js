import { mix } from './stands.js';

// The strip above the stands (tablets and the Duo show more of the screen there than the court itself has). Instead of one flat
// colour it carries on the scene: a roof that darkens upward, two rails and lamps hanging at a steady spacing.
export function ceilingBand(c, x0, x1, y0, { base, rail, lamp = '#f4dc9a', shade = '#0b130f', every = 130 }) {
  const h = -y0, w = x1 - x0;
  if (h <= 0 || w <= 0) return;
  const roof = c.createLinearGradient(0, y0, 0, 0);
  roof.addColorStop(0, mix(base, shade, .32));
  roof.addColorStop(1, base);
  c.fillStyle = roof;
  c.fillRect(x0, y0, w, h);
  c.fillStyle = mix(base, rail, .6);
  for (const f of [.3, .62]) c.fillRect(x0, y0 + h * f, w, 1.8);
  const drop = Math.min(h * .55, 30);
  for (let x = Math.floor(x0 / every) * every + every / 2; x < x1 + every; x += every) {
    const y = y0 + h - drop;
    c.fillStyle = mix(base, rail, .5);
    c.fillRect(x - .6, y0, 1.2, h - drop);
    const glow = c.createRadialGradient(x, y, 0, x, y, 17);
    glow.addColorStop(0, `${lamp}99`);
    glow.addColorStop(1, `${lamp}00`);
    c.fillStyle = glow;
    c.fillRect(x - 17, y - 17, 34, 34);
    c.beginPath();
    c.arc(x, y, 3.1, 0, 2 * Math.PI);
    c.fillStyle = lamp;
    c.fill();
  }
}
