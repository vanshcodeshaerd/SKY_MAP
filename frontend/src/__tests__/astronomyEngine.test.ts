import { describe, expect, it } from 'vitest';
import { getAllCelestialPositions, getClientCelestialPosition } from '../services/astronomyEngine';
import { CELESTIAL_BODY_LIST } from '../types/astronomy';

const delhi = { latitude: 28.6139, longitude: 77.209, elevationM: 216 };
const when = new Date('2026-12-27T12:00:00.000Z');

describe('astronomyEngine', () => {
  it('returns all 9 bodies with verified horizontal coordinates', () => {
    const all = getAllCelestialPositions(delhi, when);
    expect(Object.keys(all).length).toBe(9);
    for (const info of CELESTIAL_BODY_LIST) {
      const p = all[info.id];
      expect(p.azimuthDeg).toBeGreaterThanOrEqual(0);
      expect(p.azimuthDeg).toBeLessThan(360);
      expect(p.altitudeDeg).toBeGreaterThanOrEqual(-90);
      expect(p.altitudeDeg).toBeLessThanOrEqual(90);
      expect(p.positionVerified).toBe(true);
      expect(p.isAboveHorizon).toBe(p.altitudeDeg >= 0);
    }
  });

  it('shared observer batch matches single-body lookup for Sun', () => {
    const batch = getAllCelestialPositions(delhi, when).Sun;
    const solo = getClientCelestialPosition('Sun', delhi, when);
    expect(batch.azimuthDeg).toBeCloseTo(solo.azimuthDeg, 6);
    expect(batch.altitudeDeg).toBeCloseTo(solo.altitudeDeg, 6);
  });
});