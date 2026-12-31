/** Turns angles, distances and times into words a ten-year-old can use outside. */
import { getClientCelestialEvents } from './astronomyEngine';
import type { CelestialBodyId, CelestialCoordinates, GeodeticLocation } from '../types/astronomy';

const DIRECTIONS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
export const directionWord = (az: number) => DIRECTIONS[Math.round((((az % 360) + 360) % 360) / 45) % 8];

export function heightWord(alt: number) {
  if (alt < 0) return 'below the horizon';
  if (alt < 10) return 'very low';
  if (alt < 30) return 'low down';
  if (alt < 60) return 'about halfway up';
  if (alt < 80) return 'high up';
  return 'almost overhead';
}

export const distanceWords = (km: number) =>
  km >= 1e9 ? `${(km / 1e9).toFixed(2)} billion km` : km >= 1e6 ? `${(km / 1e6).toFixed(1)} million km` : `${(Math.round(km / 100) * 100).toLocaleString('en')} km`;

/** How long its light takes to get here, so how old the view is. */
export function lightTime(km: number) {
  const s = km / 299792.458;
  if (s < 90) return `${s.toFixed(1)} seconds`;
  const m = Math.round(s / 60);
  return m < 90 ? `${m} minutes` : `${Math.floor(m / 60)} hours ${m % 60} minutes`;
}

export const kmFor = (c: CelestialCoordinates) => c.distanceKm ?? c.distanceAu * 149597870.7;

export const clock = (iso: string | null) =>
  iso ? new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : 'not today';

export interface NextTimes { rise: string | null; set: string | null }
/** The next rise and the next set after this moment. */
export function nextTimes(id: CelestialBodyId, location: GeodeticLocation, now: Date): NextTimes {
  const today = getClientCelestialEvents(id, location, now);
  const late = (iso: string | null) => !iso || new Date(iso) < now;
  if (!late(today.riseUtc) && !late(today.setUtc)) return { rise: today.riseUtc, set: today.setUtc };
  const next = getClientCelestialEvents(id, location, new Date(now.getTime() + 86400000));
  return { rise: late(today.riseUtc) ? next.riseUtc : today.riseUtc, set: late(today.setUtc) ? next.setUtc : today.setUtc };
}

export type Seeing = 'now' | 'help' | 'daylight' | 'down';
/** Whether a person standing outside could see it at this moment, in clear weather. */
export function seeing(id: CelestialBodyId, all: Record<CelestialBodyId, CelestialCoordinates>): Seeing {
  if (all[id].altitudeDeg <= 0) return 'down';
  if (id === 'Sun' || id === 'Moon') return 'now';
  const sun = all.Sun.altitudeDeg;
  const easy = id === 'Venus' || id === 'Jupiter';
  if (sun > (easy ? -3 : -7)) return 'daylight';
  return id === 'Uranus' || id === 'Neptune' ? 'help' : 'now';
}
