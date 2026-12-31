import { describe, expect, it } from 'vitest';
import * as Astronomy from 'astronomy-engine';
import { PICTURES } from '../data/starPictures';
import { WORLDS } from '../data/worlds';
import { MISSIONS } from '../data/spaceMissions';
import { choose, help, isFinished, newPuzzle, nextStars } from '../services/joinTheDots';
import { ART, LINES, STAR, azAlt, fitPicture, skyTurner } from '../services/starSky';
import { huntTargets } from '../services/skyGames';
import { getAllCelestialPositions } from '../services/astronomyEngine';
import { directionWord, nextTimes, seeing } from '../services/skyWords';
import type { CelestialCoordinates } from '../types/astronomy';

const delhi = { latitude: 28.61, longitude: 77.21, elevationM: 216 };
const turn = (d: Date) => skyTurner({ lat: delhi.latitude, lon: delhi.longitude }, d);

describe('where the stars are', () => {
  it('puts Polaris due north, as high as the latitude', () => {
    const p = azAlt(turn(new Date('2027-01-01T15:30:00Z'))(STAR.get(11767)!.eq));
    expect(Math.abs(p.alt - delhi.latitude)).toBeLessThan(1);
    expect(directionWord(p.az)).toBe('north');
  });
  it('agrees with a separate calculation for Sirius', () => {
    const when = new Date('2027-01-01T18:00:00Z'), s = STAR.get(32349)!, ob = new Astronomy.Observer(delhi.latitude, delhi.longitude, 0);
    Astronomy.DefineStar(Astronomy.Body.Star1, s.ra / 15, s.dec, 8.6);
    const e = Astronomy.Equator(Astronomy.Body.Star1, when, ob, true, true), h = Astronomy.Horizon(when, ob, e.ra, e.dec);
    const p = azAlt(turn(when)(s.eq));
    expect(Math.abs(p.az - h.azimuth)).toBeLessThan(0.05);
    expect(Math.abs(p.alt - h.altitude)).toBeLessThan(0.05);
  });
});

describe('star pictures', () => {
  it('can all be finished, with help alone or by following the glow', () => {
    for (const { id } of PICTURES) {
      const a = newPuzzle(LINES[id]);
      for (let i = 0; i < LINES[id].length; i++) help(a);
      expect(isFinished(a), id).toBe(true);
      const b = newPuzzle(LINES[id]);
      let taps = 0;
      while (!isFinished(b) && taps++ < 200) choose(b, nextStars(b)[0]);
      expect(isFinished(b), id).toBe(true);
    }
  });
  it('a wrong star draws nothing', () => {
    const p = newPuzzle([[1, 2], [2, 3]]);
    choose(p, 1);
    expect(choose(p, 3)).toBe('moved');
    expect(p.done).toEqual([false, false]);
  });
  it('drawings land on their stars', () => {
    for (const { id } of PICTURES) expect(ART[id].anchors.length, id).toBeGreaterThanOrEqual(2);
    const n = fitPicture([{ x: 1, y: 2 }, { x: 9, y: 3 }, { x: 4, y: 8 }], [{ x: 0, y: 1 }, { x: 7, y: 7 }, { x: -3, y: 2 }])!;
    expect(n[0] * 4 + n[2] * 8 + n[4]).toBeCloseTo(-3);
    expect(n[1] * 4 + n[3] * 8 + n[5]).toBeCloseTo(2);
  });
});

describe('planet hunt', () => {
  it('never sends anyone to the Sun, near the Sun, or below the horizon', () => {
    for (let h = 0; h < 24 * 20; h += 5) {
      const all = getAllCelestialPositions(delhi, new Date(Date.UTC(2027, 0, 1, h)));
      for (const id of huntTargets(all)) {
        expect(id).not.toBe('Sun');
        expect(all[id].altitudeDeg).toBeGreaterThan(8);
      }
    }
    const at = (azimuthDeg: number, altitudeDeg: number) => ({ azimuthDeg, altitudeDeg }) as CelestialCoordinates;
    const near = Object.fromEntries(['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'].map((id) => [id, at(180, -20)])) as Parameters<typeof huntTargets>[0];
    near.Sun = at(180, 40);
    near.Venus = at(190, 42);
    near.Mars = at(90, 40);
    expect(huntTargets(near)).toEqual(['Mars']);
  });
});

describe('plain words about the sky', () => {
  it('next rise and set are always in the future', () => {
    for (const h of [0, 6, 12, 18, 23]) {
      const now = new Date(Date.UTC(2027, 0, 1, h));
      for (const id of ['Sun', 'Moon', 'Mars'] as const) {
        const t = nextTimes(id, delhi, now);
        if (t.rise) expect(new Date(t.rise).getTime()).toBeGreaterThanOrEqual(now.getTime());
        if (t.set) expect(new Date(t.set).getTime()).toBeGreaterThanOrEqual(now.getTime());
      }
    }
  });
  it('faint planets in daylight are not promised', () => {
    const noon = getAllCelestialPositions(delhi, new Date('2027-01-01T06:50:00Z'));
    for (const id of ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'] as const) expect(['daylight', 'down']).toContain(seeing(id, noon));
  });
});

it('every world has a mission, and every quiz question has a real answer', () => {
  for (const w of WORLDS) {
    expect(MISSIONS.some((m) => m.world === w.id), w.id).toBe(true);
    for (const q of w.quiz) expect(q.options[q.answer], q.q).toBeTruthy();
  }
});
