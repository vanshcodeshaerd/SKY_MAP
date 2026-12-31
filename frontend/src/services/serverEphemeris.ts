/**
 * Optional DE421 batch positions from FastAPI when the backend is online.
 * Vectors and CelestialCoordinates always share the same ephemeris source.
 */

import * as THREE from '../lib/vec';
import {
  GeodeticLocation,
  CelestialBodyId,
  CelestialCoordinates,
  CELESTIAL_BODIES,
  CELESTIAL_BODY_LIST,
} from '../types/astronomy';
import { apiFetch } from './apiCore';
import { azAltToEnuVector } from './coordinateTransforms';
import { getAllCelestialPositions } from './astronomyEngine';

const BODY_API_TO_ID: Record<string, CelestialBodyId> = {
  sun: 'Sun',
  moon: 'Moon',
  mercury: 'Mercury',
  venus: 'Venus',
  mars: 'Mars',
  jupiter: 'Jupiter',
  saturn: 'Saturn',
  uranus: 'Uranus',
  neptune: 'Neptune',
};

const KM_PER_AU = 149597870.7;

type CacheKey = string;

export type HybridEphemeris = {
  vectors: Record<CelestialBodyId, THREE.Vector3>;
  positions: Record<CelestialBodyId, CelestialCoordinates>;
  source: 'de421' | 'client';
};

let lastKey: CacheKey | null = null;
let lastHybrid: HybridEphemeris | null = null;
let lastFetchMs = 0;

function cacheKey(location: GeodeticLocation, date: Date): CacheKey {
  const minute = Math.floor(date.getTime() / 60000);
  return `${location.latitude.toFixed(4)},${location.longitude.toFixed(4)},${minute}`;
}

function clientEphemeris(location: GeodeticLocation, date: Date): HybridEphemeris {
  const positions = getAllCelestialPositions(location, date);
  const vectors = {} as Record<CelestialBodyId, THREE.Vector3>;
  for (const info of CELESTIAL_BODY_LIST) {
    const pos = positions[info.id];
    vectors[info.id] = azAltToEnuVector(pos.azimuthDeg, pos.altitudeDeg);
  }
  return { vectors, positions, source: 'client' };
}

function batchItemToCoords(
  bodyId: CelestialBodyId,
  item: {
    timestamp_utc: string;
    azimuth_degrees: number;
    altitude_degrees: number;
    is_above_horizon: boolean;
    atmospheric_refraction_deg: number;
    distance_au: number;
  }
): CelestialCoordinates {
  const meta = CELESTIAL_BODIES[bodyId];
  const refractionDeg = Math.max(0, item.atmospheric_refraction_deg);
  const geometricAlt = item.altitude_degrees - refractionDeg;
  return {
    bodyId,
    name: meta.name,
    symbol: meta.symbol,
    color: meta.color,
    azimuthDeg: item.azimuth_degrees,
    altitudeDeg: item.altitude_degrees,
    geometricAltitudeDeg: geometricAlt,
    refractionDeg,
    distanceAu: item.distance_au,
    distanceKm: item.distance_au * KM_PER_AU,
    isAboveHorizon: item.is_above_horizon,
    timestampUtc: item.timestamp_utc,
    positionVerified: true,
  };
}

export function getLastEphemerisSource(): 'de421' | 'client' {
  return lastHybrid?.source ?? 'client';
}

export async function getHybridEphemeris(
  location: GeodeticLocation,
  date: Date,
  serverReachable: boolean
): Promise<HybridEphemeris> {
  const key = cacheKey(location, date);
  const now = Date.now();
  if (lastKey === key && lastHybrid && now - lastFetchMs < 900) {
    return lastHybrid;
  }

  if (serverReachable) {
    try {
      const params = new URLSearchParams({
        latitude: location.latitude.toString(),
        longitude: location.longitude.toString(),
        elevation_m: (location.elevationM ?? 0).toString(),
        timestamp: date.toISOString(),
      });
      const res = await apiFetch(`/solar/positions/batch?${params}`);
      const data = await res.json();
      const vectors = {} as Record<CelestialBodyId, THREE.Vector3>;
      const positions = {} as Record<CelestialBodyId, CelestialCoordinates>;

      for (const [apiBody, item] of Object.entries(
        data.positions as Record<
          string,
          {
            timestamp_utc: string;
            azimuth_degrees: number;
            altitude_degrees: number;
            is_above_horizon: boolean;
            atmospheric_refraction_deg: number;
            distance_au: number;
            vector_enu?: number[];
          }
        >
      )) {
        const id = BODY_API_TO_ID[apiBody];
        if (!id) continue;
        positions[id] = batchItemToCoords(id, item);
        const enuArr = item.vector_enu;
        vectors[id] =
          enuArr && enuArr.length === 3
            ? new THREE.Vector3(enuArr[0], enuArr[1], enuArr[2]).normalize()
            : azAltToEnuVector(item.azimuth_degrees, item.altitude_degrees);
      }

      if (Object.keys(vectors).length >= 8) {
        const hybrid: HybridEphemeris = { vectors, positions, source: 'de421' };
        lastKey = key;
        lastHybrid = hybrid;
        lastFetchMs = now;
        return hybrid;
      }
    } catch {
      /* fall through to client */
    }
  }

  const hybrid = clientEphemeris(location, date);
  lastKey = key;
  lastHybrid = hybrid;
  lastFetchMs = now;
  return hybrid;
}

/** @deprecated Prefer getHybridEphemeris for aligned HUD + overlay coordinates */
export async function getBodyEnuVectorsHybrid(
  location: GeodeticLocation,
  date: Date,
  serverReachable: boolean
): Promise<Record<CelestialBodyId, THREE.Vector3>> {
  const h = await getHybridEphemeris(location, date, serverReachable);
  return h.vectors;
}