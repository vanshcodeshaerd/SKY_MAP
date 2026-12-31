/** Where the stars are, right now, from here. Directions are East-North-Up unit vectors. */
import * as Astronomy from 'astronomy-engine';
import raw from '../data/sky.json';

export type Vec = [number, number, number];
export interface Star { hip: number; ra: number; dec: number; mag: number; bv: number; name?: string; eq: Vec }
export interface Art { file: string; size: number[]; anchors: { x: number; y: number; eq: Vec }[] }

const RAD = Math.PI / 180;
export const eqVec = (ra: number, dec: number): Vec => [Math.cos(dec * RAD) * Math.cos(ra * RAD), Math.cos(dec * RAD) * Math.sin(ra * RAD), Math.sin(dec * RAD)];
export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const norm = (v: Vec): Vec => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
export const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const angleBetween = (a: Vec, b: Vec) => Math.acos(Math.min(1, Math.max(-1, dot(a, b)))) / RAD;

const data = raw as unknown as {
  stars: [number, number, number, number, number, string?][];
  lines: Record<string, [number, number][]>;
  art: Record<string, { file: string; size: number[]; anchors: (number | null)[][] }>;
};

export const STARS: Star[] = data.stars.map(([hip, ra, dec, mag, bv, name]) => ({ hip, ra, dec, mag, bv, name, eq: eqVec(ra, dec) }));
export const STAR = new Map(STARS.map((s) => [s.hip, s]));
export const LINES = data.lines;
export const ART: Record<string, Art> = Object.fromEntries(
  Object.entries(data.art).map(([id, a]) => [id, {
    file: a.file, size: a.size,
    anchors: a.anchors.filter((p) => p[2] !== null).map((p) => ({ x: p[0]!, y: p[1]!, eq: eqVec(p[2]!, p[3]!) })),
  }]),
);

export const starsOf = (id: string) => [...new Set(LINES[id].flat())].map((h) => STAR.get(h)!);
export const centreOf = (id: string): Vec => norm(starsOf(id).reduce<Vec>((t, s) => [t[0] + s.eq[0], t[1] + s.eq[1], t[2] + s.eq[2]], [0, 0, 0]));
export const radiusOf = (id: string) => { const c = centreOf(id); return Math.max(...starsOf(id).map((s) => angleBetween(c, s.eq))); };

/** Returns a function that turns J2000 directions into East-North-Up for this place and time. */
export function skyTurner(place: { lat: number; lon: number }, date: Date): (v: Vec) => Vec {
  const m = Astronomy.Rotation_EQJ_HOR(date, new Astronomy.Observer(place.lat, place.lon, 0)).rot;
  // astronomy-engine horizontal axes are x = north, y = west, z = up
  return (v) => {
    const n = m[0][0] * v[0] + m[1][0] * v[1] + m[2][0] * v[2];
    const w = m[0][1] * v[0] + m[1][1] * v[1] + m[2][1] * v[2];
    const z = m[0][2] * v[0] + m[1][2] * v[1] + m[2][2] * v[2];
    return [-w, n, z];
  };
}

export const azAlt = (v: Vec) => ({ az: (Math.atan2(v[0], v[1]) / RAD + 360) % 360, alt: Math.asin(Math.min(1, Math.max(-1, v[2]))) / RAD });
export const fromAzAlt = (az: number, alt: number): Vec => [Math.cos(alt * RAD) * Math.sin(az * RAD), Math.cos(alt * RAD) * Math.cos(az * RAD), Math.sin(alt * RAD)];

/** Image-to-target transform [a,b,c,d,e,f] from two or three matching points. */
export function fitPicture(src: { x: number; y: number }[], dst: { x: number; y: number }[]): [number, number, number, number, number, number] | null {
  if (src.length < 2) return null;
  const [p, q, r] = src, [P, Q, R] = dst;
  const [x1, y1] = [q.x - p.x, q.y - p.y];
  if (!r) {
    const l = x1 * x1 + y1 * y1, X = Q.x - P.x, Y = Q.y - P.y;
    const c = (x1 * X + y1 * Y) / l, s = (x1 * Y - y1 * X) / l;
    return [c, s, -s, c, P.x - c * p.x + s * p.y, P.y - s * p.x - c * p.y];
  }
  const [x2, y2] = [r.x - p.x, r.y - p.y];
  const D = x1 * y2 - x2 * y1;
  if (Math.abs(D) < 1e-6) return null;
  const [X1, Y1, X2, Y2] = [Q.x - P.x, Q.y - P.y, R.x - P.x, R.y - P.y];
  const a = (X1 * y2 - X2 * y1) / D, c = (X2 * x1 - X1 * x2) / D;
  const b = (Y1 * y2 - Y2 * y1) / D, d = (Y2 * x1 - Y1 * x2) / D;
  return [a, b, c, d, P.x - a * p.x - c * p.y, P.y - b * p.x - d * p.y];
}
