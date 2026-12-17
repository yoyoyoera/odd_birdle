import test from 'node:test';
import assert from 'node:assert/strict';
import { morphOutline, shapeCount, shuttleOutline, shuttleSizeOptions, setMirroredShapes } from '../game.js';

// The app has more shuttle shapes than the website (brand shuttles, shapes a stage fixes): every pair must morph cleanly.
const sizes = shuttleSizeOptions.map(option => option.size ?? option);
const finiteRings = layers => layers.every(layer => layer.alpha >= 0 && layer.alpha <= 1 && layer.rings.length > 0
  && layer.rings.every(ring => ring.length >= 3 && ring.every(point => Number.isFinite(point.x) && Number.isFinite(point.y))));

for (const mirrored of [false, true]) {
  test(`every shape pair morphs to finite outlines at every step${mirrored ? ' (mirrored)' : ''}`, () => {
    setMirroredShapes(mirrored);
    try {
      for (let a = 0; a < shapeCount; a++) {
        for (let b = 0; b < shapeCount; b++) {
          for (const [sizeA, sizeB] of [[sizes[0], sizes.at(-1)], [sizes.at(-1), sizes[0]]]) {
            const from = { shape: a, size: sizeA, angle: 1.1 };
            const to = { shape: b, size: sizeB, angle: 0 };
            for (const t of [0, 0.01, 0.25, 0.5, 0.75, 0.99, 1]) {
              const layers = morphOutline(from, to, t);
              assert.ok(finiteRings(layers), `shape ${a}->${b} at t=${t}`);
              const weight = layers.reduce((sum, layer) => sum + layer.alpha, 0);
              assert.ok(Math.abs(weight - 1) < 1e-9, `alpha sums to 1 for ${a}->${b}`);
            }
            assert.deepEqual(morphOutline(from, to, 1)[0].rings, shuttleOutline({ ...to, angle: 0 }));
            assert.deepEqual(morphOutline(from, to, 0)[0].rings, shuttleOutline(from));
          }
        }
      }
    } finally {
      setMirroredShapes(false);
    }
  });
}
