import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CELESTIAL_BODY_LIST } from '../types/astronomy';
import { getAllCelestialPositions } from '../services/astronomyEngine';

const here = { latitude: 28.6139, longitude: 77.209, elevationM: 216 } as any;
const start = Date.UTC(2027, 0, 1, 4);
const AZ = 0.013, ALT = -0.008; // how far the pretend server differs from the phone

let asked = 0, broken = false;
const server = (time: Date) => ({
  positions: Object.fromEntries(Object.entries(getAllCelestialPositions(here, time)).map(([id, p]) => [
    id.toLowerCase(), { azimuth_degrees: (p.azimuthDeg + AZ + 360) % 360, altitude_degrees: p.altitudeDeg + ALT },
  ])),
});

beforeEach(() => {
  vi.resetModules(); vi.useFakeTimers(); vi.setSystemTime(start); asked = 0; broken = false;
  vi.doMock('../services/apiCore', () => ({
    apiFetch: async (path: string) => {
      asked++;
      if (broken) throw new Error('offline');
      return { json: async () => server(new Date(new URLSearchParams(path.split('?')[1]).get('timestamp')!)) };
    },
  }));
});
afterEach(() => { vi.useRealTimers(); vi.doUnmock('../services/apiCore'); });

/** One clock tick per second, like the scanner. */
async function watch(seconds: number, each?: (m: typeof import('../services/serverEphemeris'), d: Date) => void) {
  const m = await import('../services/serverEphemeris');
  for (let i = 0; i < seconds; i++) {
    const d = new Date(start + i * 1000);
    vi.setSystemTime(d);
    await m.refreshServerPositions(here, d);
    each?.(m, d);
  }
  return m;
}

describe('server positions', () => {
  it('asks 4 times in two minutes and still matches the server every second', async () => {
    let worst = 0;
    await watch(120, (m, d) => {
      const { positions } = m.correctedPositions(getAllCelestialPositions(here, d), here, d);
      const truth = server(d).positions;
      for (const { id } of CELESTIAL_BODY_LIST) {
        const t = truth[id.toLowerCase()];
        worst = Math.max(worst, Math.abs(positions[id].azimuthDeg - t.azimuth_degrees), Math.abs(positions[id].altitudeDeg - t.altitude_degrees));
      }
    });
    expect(asked).toBe(4);
    expect(worst).toBeLessThan(1e-6);
  });

  it('asks again after a jump in time or place, and never applies the old correction there', async () => {
    const m = await watch(1);
    const later = new Date(start + 3600e3), own = getAllCelestialPositions(here, later);
    expect(m.needsServerPositions(here, later)).toBe(true);
    expect(m.correctedPositions(own, here, later).positions.Mars).toEqual(own.Mars);
    expect(m.needsServerPositions({ ...here, latitude: 40 }, new Date(start))).toBe(true);
    expect(m.needsServerPositions({ ...here, latitude: here.latitude + 0.0002 }, new Date(start))).toBe(false);
  });

  it('waits between tries when the server is down and uses the phone calculation', async () => {
    broken = true;
    const m = await watch(60);
    expect(asked).toBe(2);
    const d = new Date(start), own = getAllCelestialPositions(here, d);
    expect(m.correctedPositions(own, here, d).positions).toEqual(own);
  });
});
