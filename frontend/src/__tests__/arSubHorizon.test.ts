import { describe, expect, it } from 'vitest';
import {
  buildSubHorizonCatalog,
  classifyArBodyVisibility,
  isInArViewport,
  AR_SUB_HORIZON_BOTTOM_EXTRA_PX,
} from '../features/ar-view/arSubHorizon';
import { getAllCelestialPositions } from '../services/astronomyEngine';
import type { CelestialBodyId } from '../types/astronomy';

const viewport = { width: 400, height: 800 };
const loc = { latitude: 28.6139, longitude: 77.209, elevationM: 216 };

describe('arSubHorizon', () => {
  it('isInArViewport extends below fold when bottomExtra set', () => {
    expect(isInArViewport(50, 790, viewport, 15, 0)).toBe(false);
    expect(isInArViewport(50, 790, viewport, 15, AR_SUB_HORIZON_BOTTOM_EXTRA_PX)).toBe(true);
  });

  it('buildSubHorizonCatalog lists only bodies with altitude < 0', () => {
    const positions = getAllCelestialPositions(loc, new Date('2026-06-15T22:00:00.000Z'));
    const catalog = buildSubHorizonCatalog(positions);
    for (const entry of catalog) {
      expect(entry.coords.altitudeDeg).toBeLessThan(0);
      expect(entry.horizonEnu.length()).toBeCloseTo(1, 4);
    }
  });

  it('classifyArBodyVisibility hides sub-horizon when layer off', () => {
    const proj = {
      u: 200,
      v: 700,
      isInFront: true,
      angularSeparationDeg: 5,
      azimuthOffsetDeg: 0,
      elevationOffsetDeg: -10,
    };
    expect(classifyArBodyVisibility(-15, proj, viewport, false)).toBe('hidden');
    expect(classifyArBodyVisibility(-15, proj, viewport, true)).toBe('sub-surface');
  });

  it('sub-horizon bodies appear in catalog for mixed skies', () => {
    const positions = getAllCelestialPositions(loc, new Date());
    const above = (Object.keys(positions) as CelestialBodyId[]).filter(
      (id) => positions[id].altitudeDeg >= 0
    );
    const below = buildSubHorizonCatalog(positions).map((e) => e.bodyId);
    expect(above.length + below.length).toBe(9);
  });
});