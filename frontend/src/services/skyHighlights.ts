/**
 * Real-time Moon Phase, Upcoming Eclipse, and Planetary Conjunction calculations
 * powered by astronomy-engine.
 */

import * as Astronomy from 'astronomy-engine';
import { CelestialBodyId, CelestialCoordinates, GeodeticLocation } from '../types/astronomy';
import { azAltToEnuVector } from './coordinateTransforms';
import { getMoonPhaseName } from './astronomyEngine';

export interface MoonPhaseSnapshot {
  phaseAngleDeg: number;
  illuminationPct: number;
  phaseName: string;
  nextFullMoon: Date | null;
  nextNewMoon: Date | null;
}

export interface EclipseSnapshot {
  lunarKind: string;
  lunarPeak: Date | null;
  solarKind: string;
  solarPeak: Date | null;
}

export interface PlanetaryConjunction {
  bodyA: CelestialBodyId;
  bodyB: CelestialBodyId;
  separationDeg: number;
  isCloseConjunction: boolean;
  bothAboveHorizon: boolean;
}

export function getMoonPhaseSnapshot(date: Date): MoonPhaseSnapshot {
  let phaseAngleDeg = 0;
  let illuminationPct = 0;
  let nextFullMoon: Date | null = null;
  let nextNewMoon: Date | null = null;

  try {
    phaseAngleDeg = Astronomy.MoonPhase(date);
    const illum = Astronomy.Illumination(Astronomy.Body.Moon, date);
    illuminationPct = Math.round((illum.phase_fraction ?? 0) * 1000) / 10;
    const full = Astronomy.SearchMoonPhase(180, date, 35);
    if (full) nextFullMoon = full.date;
    const newM = Astronomy.SearchMoonPhase(0, date, 35);
    if (newM) nextNewMoon = newM.date;
  } catch {
    // Fallback safely if out of ephemeris range
  }

  return {
    phaseAngleDeg,
    illuminationPct,
    phaseName: getMoonPhaseName(phaseAngleDeg),
    nextFullMoon,
    nextNewMoon,
  };
}

export function getUpcomingEclipses(date: Date): EclipseSnapshot {
  let lunarKind = 'Unknown';
  let lunarPeak: Date | null = null;
  let solarKind = 'Unknown';
  let solarPeak: Date | null = null;

  try {
    const lunar = Astronomy.SearchLunarEclipse(date);
    if (lunar) {
      lunarKind = lunar.kind;
      lunarPeak = lunar.peak.date;
    }
  } catch {
    // Ignore
  }

  try {
    const solar = Astronomy.SearchGlobalSolarEclipse(date);
    if (solar) {
      solarKind = solar.kind;
      solarPeak = solar.peak.date;
    }
  } catch {
    // Ignore
  }

  return { lunarKind, lunarPeak, solarKind, solarPeak };
}

const CONJUNCTION_BODIES: CelestialBodyId[] = [
  'Moon',
  'Mercury',
  'Venus',
  'Mars',
  'Jupiter',
  'Saturn',
];

export function getClosestPlanetaryConjunctions(
  positions: Record<CelestialBodyId, CelestialCoordinates>,
  _location: GeodeticLocation,
  limit: number = 3
): PlanetaryConjunction[] {
  const pairs: PlanetaryConjunction[] = [];

  for (let i = 0; i < CONJUNCTION_BODIES.length; i++) {
    for (let j = i + 1; j < CONJUNCTION_BODIES.length; j++) {
      const bodyA = CONJUNCTION_BODIES[i];
      const bodyB = CONJUNCTION_BODIES[j];
      const posA = positions[bodyA];
      const posB = positions[bodyB];
      if (!posA || !posB) continue;

      const vA = azAltToEnuVector(posA.azimuthDeg, posA.altitudeDeg);
      const vB = azAltToEnuVector(posB.azimuthDeg, posB.altitudeDeg);
      const dot = Math.max(-1, Math.min(1, vA.x * vB.x + vA.y * vB.y + vA.z * vB.z));
      const separationDeg = (Math.acos(dot) * 180) / Math.PI;

      pairs.push({
        bodyA,
        bodyB,
        separationDeg,
        isCloseConjunction: separationDeg <= 10.0,
        bothAboveHorizon: posA.isAboveHorizon && posB.isAboveHorizon,
      });
    }
  }

  pairs.sort((a, b) => a.separationDeg - b.separationDeg);
  return pairs.slice(0, limit);
}
