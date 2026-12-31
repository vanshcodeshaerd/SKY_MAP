/**
 * Finds bright things in a photo, on this device. The steps and settings follow
 * backend/app/services/image_processor.py (OpenCV): grey, Gaussian blur, threshold,
 * opening and closing, then the centre of each region from its moments.
 */
export type Kind = 'bright' | 'stars';
export interface Blob { x: number; y: number; area: number; radius: number; round: number }
export interface Stages { width: number; height: number; grey: Uint8Array; smooth: Uint8Array; mask: Uint8Array; blobs: Blob[] }

const clamp = (v: number, hi: number) => (v < 0 ? 0 : v > hi ? hi : v);
const mirror = (i: number, n: number) => (n === 1 ? 0 : i < 0 ? -i : i >= n ? 2 * n - 2 - i : i);

export function toGrey(rgba: Uint8ClampedArray, w: number, h: number) {
  const out = new Uint8Array(w * h);
  for (let i = 0, j = 0; i < out.length; i++, j += 4) out[i] = Math.round(0.299 * rgba[j] + 0.587 * rgba[j + 1] + 0.114 * rgba[j + 2]);
  return out;
}

export function blur(src: Uint8Array, w: number, h: number, half: number, sigma: number) {
  const k = Array.from({ length: half * 2 + 1 }, (_, i) => Math.exp(-((i - half) ** 2) / (2 * sigma * sigma)));
  const sum = k.reduce((a, b) => a + b, 0);
  const mid = new Float32Array(w * h), out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let t = 0; for (let i = -half; i <= half; i++) t += k[i + half] * src[y * w + clamp(mirror(x + i, w), w - 1)]; mid[y * w + x] = t / sum; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let t = 0; for (let i = -half; i <= half; i++) t += k[i + half] * mid[clamp(mirror(y + i, h), h - 1) * w + x]; out[y * w + x] = Math.round(t / sum); }
  return out;
}

/** Half-widths of each row of OpenCV's 7 by 7 ellipse. */
const ELLIPSE = [0, 2, 3, 3, 3, 2, 0];
/** want = 1 grows the bright areas, want = 0 shrinks them. */
function spread(m: Uint8Array, w: number, h: number, want: 0 | 1) {
  const out = new Uint8Array(m.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let hit = false;
    for (let r = -3; r <= 3 && !hit; r++) {
      const yy = y + r;
      if (yy < 0 || yy >= h) continue;
      const e = ELLIPSE[r + 3];
      for (let xx = Math.max(0, x - e); xx <= Math.min(w - 1, x + e); xx++) if (m[yy * w + xx] === want) { hit = true; break; }
    }
    out[y * w + x] = hit ? want : 1 - want;
  }
  return out;
}

/** Regions that touch, corners included, with any holes inside them filled. */
function regions(mask: Uint8Array, w: number, h: number): Blob[] {
  const outside = new Uint8Array(mask.length), stack: number[] = [];
  const open = (i: number) => { if (!mask[i] && !outside[i]) { outside[i] = 1; stack.push(i); } };
  for (let x = 0; x < w; x++) { open(x); open((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { open(y * w); open(y * w + w - 1); }
  while (stack.length) { const i = stack.pop()!, x = i % w; if (x) open(i - 1); if (x < w - 1) open(i + 1); if (i >= w) open(i - w); if (i < w * (h - 1)) open(i + w); }
  const seen = new Uint8Array(mask.length), blobs: Blob[] = [];
  for (let s = 0; s < mask.length; s++) {
    if (outside[s] || seen[s]) continue;
    const mine = [s]; seen[s] = 1;
    let sx = 0, sy = 0;
    for (let q = 0; q < mine.length; q++) {
      const i = mine[q], x = i % w, y = (i - x) / w; sx += x; sy += y;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const xx = x + a, yy = y + b; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; const n = yy * w + xx; if (!outside[n] && !seen[n]) { seen[n] = 1; mine.push(n); } }
    }
    const cx = sx / mine.length, cy = sy / mine.length;
    let far = 0;
    for (const i of mine) far = Math.max(far, Math.hypot((i % w) - cx, Math.floor(i / w) - cy));
    blobs.push({ x: cx, y: cy, area: mine.length, radius: far + 0.5, round: Math.min(1, mine.length / (Math.PI * (far + 0.5) ** 2)) });
  }
  return blobs;
}

export function detect(rgba: Uint8ClampedArray, w: number, h: number, kind: Kind, threshold: number): Stages {
  const grey = toGrey(rgba, w, h);
  // Stars are only a few pixels wide, so they get a lighter blur and skip the clean-up that would erase them.
  const smooth = kind === 'bright' ? blur(grey, w, h, 4, 2) : blur(grey, w, h, 1, 0.8);
  let mask: Uint8Array = new Uint8Array(smooth.length);
  for (let i = 0; i < mask.length; i++) mask[i] = smooth[i] > threshold ? 1 : 0;
  if (kind === 'bright') { mask = spread(spread(mask, w, h, 0), w, h, 1); mask = spread(spread(mask, w, h, 1), w, h, 0); }
  const blobs = regions(mask, w, h).filter((b) => b.area >= (kind === 'bright' ? 16 : 2)).sort((a, b) => b.area - a.area);
  return { width: w, height: h, grey, smooth, mask, blobs };
}

/** A sensible first setting: Otsu's split for one big thing, well above the background for stars. */
export function firstThreshold(rgba: Uint8ClampedArray, w: number, h: number, kind: Kind) {
  const g = toGrey(rgba, w, h), hist = new Float64Array(256);
  let sum = 0;
  for (const v of g) { hist[v]++; sum += v; }
  const mean = sum / g.length;
  if (kind === 'stars') { let v2 = 0; for (let i = 0; i < 256; i++) v2 += hist[i] * (i - mean) ** 2; return Math.round(Math.min(235, Math.max(45, mean + 3 * Math.sqrt(v2 / g.length)))); }
  let best = 0, at = 128, n0 = 0, s0 = 0;
  for (let t = 0; t < 255; t++) {
    n0 += hist[t]; s0 += t * hist[t];
    const n1 = g.length - n0;
    if (!n0 || !n1) continue;
    const between = n0 * n1 * (s0 / n0 - (sum - s0) / n1) ** 2;
    if (between > best) { best = between; at = t; }
  }
  return Math.min(250, Math.max(40, at));
}
