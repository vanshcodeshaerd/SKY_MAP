import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { azAltToEnuVector, enuToAzAlt, projectEnuToScreen } from '../services/coordinateTransforms';

describe('coordinateTransforms', () => {
  it('azAltToEnuVector is unit length for representative bearings', () => {
    for (const [az, alt] of [
      [0, 0],
      [90, 45],
      [180, -10],
      [270, 88],
    ]) {
      const v = azAltToEnuVector(az, alt);
      expect(v.length()).toBeCloseTo(1, 5);
    }
  });

  it('enuToAzAlt round-trips within 0.02°', () => {
    const cases = [
      { az: 45, alt: 30 },
      { az: 200.5, alt: -12.3 },
      { az: 359.9, alt: 5 },
    ];
    for (const { az, alt } of cases) {
      const enu = azAltToEnuVector(az, alt);
      const back = enuToAzAlt(enu);
      const azErr = Math.abs(((back.azimuthDeg - az + 540) % 360) - 180);
      expect(azErr).toBeLessThan(0.02);
      expect(Math.abs(back.altitudeDeg - alt)).toBeLessThan(0.02);
    }
  });

  it('projectEnuToScreen places zenith near top center when camera pitched up', () => {
    const zenith = new THREE.Vector3(0, 0, 1);
    const p = projectEnuToScreen(zenith, 0, 85, 0, 400, 800, 60);
    expect(p.isInFront).toBe(true);
    expect(Math.abs(p.u - 200)).toBeLessThan(20);
    expect(p.v).toBeLessThan(400);
  });
});