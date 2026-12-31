import { describe, expect, it } from 'vitest';
import { detect, firstThreshold } from '../services/detectLight';

function scene(w: number, h: number, base: number, spots: [number, number, number, number][]) {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let v = base;
    for (const [a, b, r, s] of spots) if (Math.hypot(x - a, y - b) <= r) v = s;
    const i = (y * w + x) * 4; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255;
  }
  return d;
}

describe('photo detection', () => {
  it('finds the centre of a bright disc, holes and all', () => {
    const d = scene(200, 160, 12, [[120, 70, 30, 230], [110, 60, 8, 20]]);
    const { blobs } = detect(d, 200, 160, 'bright', firstThreshold(d, 200, 160, 'bright'));
    expect(blobs).toHaveLength(1);
    expect(blobs[0].x).toBeCloseTo(120, 0);
    expect(blobs[0].y).toBeCloseTo(70, 0);
    expect(blobs[0].round).toBeGreaterThan(0.9);
  });
  it('counts stars, and ignores a faint sky', () => {
    const d = scene(200, 160, 14, [[20, 20, 1.5, 250], [90, 100, 2, 240], [180, 40, 1.5, 200]]);
    expect(detect(d, 200, 160, 'stars', firstThreshold(d, 200, 160, 'stars')).blobs).toHaveLength(3);
  });
  it('drops single bright specks when looking for something big', () => {
    expect(detect(scene(80, 80, 10, [[40, 40, 0, 255]]), 80, 80, 'bright', 120).blobs).toHaveLength(0);
  });
});
