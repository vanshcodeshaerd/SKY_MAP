/**
 * DE421 positions from FastAPI, used as a correction to the positions calculated on the phone.
 *
 * The two differ by a tiny amount that changes very slowly. So the server is asked about every
 * 30 seconds, and in between its last correction is added to the phone's own calculation.
 */

import * as THREE from '../lib/vec';
import { GeodeticLocation, CelestialBodyId, CelestialCoordinates, CELESTIAL_BODY_LIST } from '../types/astronomy';
import { apiFetch } from './apiCore';
import { azAltToEnuVector } from './coordinateTransforms';
import { getAllCelestialPositions } from './astronomyEngine';

type Positions = Record<CelestialBodyId, CelestialCoordinates>;

/** What to add to the phone's calculation, and when and where the server was asked. */
type Correction = {
  lat: number;
  lon: number;
  at: number;
  turn: Partial<Record<CelestialBodyId, { az: number; alt: number }>>;
};

/** Ask again once the sky's clock has moved this far, forwards or backwards. */
export const REFRESH_MS = 30_000;
/** Keep using an older correction this long while a slow server answers. */
const KEEP_MS = 120_000;
/** After a failed request, wait before trying again. */
const RETRY_MS = 30_000;
/** Degrees. GPS wobble is far smaller than this. */
const SAME_PLACE = 0.02;

let correction: Correction | null = null;
let asking = false;
let failedAt = -Infinity;

const isNear = (c: Correction | null, location: GeodeticLocation, date: Date, ms: number): c is Correction =>
  !!c &&
  Math.abs(date.getTime() - c.at) < ms &&
  Math.abs(location.latitude - c.lat) < SAME_PLACE &&
  Math.abs(location.longitude - c.lon) < SAME_PLACE;

export function needsServerPositions(location: GeodeticLocation, date: Date): boolean {
  return !asking && Date.now() - failedAt >= RETRY_MS && !isNear(correction, location, date, REFRESH_MS);
}

/** Asks the server once and remembers the correction. Never throws. */
export async function refreshServerPositions(location: GeodeticLocation, date: Date): Promise<void> {
  if (!needsServerPositions(location, date)) return;
  asking = true;
  try {
    const params = new URLSearchParams({
      latitude: location.latitude.toString(),
      longitude: location.longitude.toString(),
      elevation_m: (location.elevationM ?? 0).toString(),
      timestamp: date.toISOString(),
    });
    const res = await apiFetch(`/solar/positions/batch?${params}`);
    const data: { positions: Record<string, { azimuth_degrees: number; altitude_degrees: number }> } = await res.json();
    const own = getAllCelestialPositions(location, date);
    const turn: Correction['turn'] = {};
    for (const { id } of CELESTIAL_BODY_LIST) {
      const item = data.positions[id.toLowerCase()];
      if (!item) continue;
      const az = ((item.azimuth_degrees - own[id].azimuthDeg + 540) % 360) - 180;
      const alt = item.altitude_degrees - own[id].altitudeDeg;
      if (Number.isFinite(az) && Number.isFinite(alt)) turn[id] = { az, alt };
    }
    if (Object.keys(turn).length < 8) throw new Error('Incomplete positions');
    correction = { lat: location.latitude, lon: location.longitude, at: date.getTime(), turn };
    failedAt = -Infinity;
  } catch {
    failedAt = Date.now(); // the phone's own calculation carries on
  } finally {
    asking = false;
  }
}

/** The phone's positions with the server's last correction, if it is recent enough. */
export function correctedPositions(
  own: Positions,
  location: GeodeticLocation,
  date: Date
): { positions: Positions; vectors: Record<CelestialBodyId, THREE.Vector3> } {
  const turn = isNear(correction, location, date, KEEP_MS) ? correction.turn : {};
  const positions = {} as Positions;
  const vectors = {} as Record<CelestialBodyId, THREE.Vector3>;
  for (const { id } of CELESTIAL_BODY_LIST) {
    const t = turn[id];
    const p = own[id];
    const altitudeDeg = p.altitudeDeg + (t?.alt ?? 0);
    positions[id] = t
      ? {
          ...p,
          azimuthDeg: (p.azimuthDeg + t.az + 360) % 360,
          altitudeDeg,
          geometricAltitudeDeg: altitudeDeg - p.refractionDeg,
          isAboveHorizon: altitudeDeg >= 0,
          positionVerified: true,
        }
      : p;
    vectors[id] = azAltToEnuVector(positions[id].azimuthDeg, positions[id].altitudeDeg);
  }
  return { positions, vectors };
}
