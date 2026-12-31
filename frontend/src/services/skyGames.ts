/** Small saved facts for the two AR games. Kept on this device only. */
import { localDateKey } from './dailyChallenge';
import type { Level } from '../data/worlds';
import type { CelestialBodyId, CelestialCoordinates } from '../types/astronomy';

const PICTURES_KEY = 'skygazer_star_pictures';
const HUNT_KEY = 'skygazer_planet_hunt';

function read<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? '') as T;
  } catch {
    return fallback;
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private browsing: the game still works, it just forgets */
  }
}

export const joinedPictures = () => read<string[]>(PICTURES_KEY, []);
/** Returns true the first time a picture is finished. */
export function savePicture(id: string): boolean {
  const all = joinedPictures();
  if (all.includes(id)) return false;
  write(PICTURES_KEY, [...all, id]);
  return true;
}

/** Returns true the first time a world is found on a given day. */
export function saveHuntFind(id: CelestialBodyId, now: Date): boolean {
  const day = localDateKey(now);
  const saved = read<{ day: string; ids: string[] }>(HUNT_KEY, { day, ids: [] });
  const ids = saved.day === day ? saved.ids : [];
  if (ids.includes(id)) return false;
  write(HUNT_KEY, { day, ids: [...ids, id] });
  return true;
}

export const HUNT_CLUES: Partial<Record<CelestialBodyId, string>> = {
  Moon: 'I always show you the same face. My dark patches are lava that cooled long ago.',
  Mercury: 'I am the smallest planet, and my year is only 88 days long.',
  Venus: 'I am the hottest planet, even though I am not the closest to the Sun.',
  Mars: 'I am cold and rusty. I have the tallest volcano we know of, and rovers have driven across me.',
  Jupiter: 'I am the biggest planet. My red spot is a storm wider than Earth.',
  Saturn: 'My rings are mostly pieces of ice. Some are as small as dust and some are as big as houses.',
  Uranus: 'I am tipped over, so I roll around the Sun on my side.',
  Neptune: 'I am the farthest planet. One of my years lasts about 165 of yours.',
};

/**
 * Worlds that can be hunted now: comfortably above the horizon and well away from the Sun.
 * The Sun itself is never a target, because nobody should go looking for it.
 */
export function huntTargets(positions: Record<CelestialBodyId, CelestialCoordinates>): CelestialBodyId[] {
  const sun = positions.Sun;
  const rad = Math.PI / 180;
  const gap = (a: CelestialCoordinates) => {
    const c = Math.sin(a.altitudeDeg * rad) * Math.sin(sun.altitudeDeg * rad)
      + Math.cos(a.altitudeDeg * rad) * Math.cos(sun.altitudeDeg * rad) * Math.cos((a.azimuthDeg - sun.azimuthDeg) * rad);
    return Math.acos(Math.min(1, Math.max(-1, c))) / rad;
  };
  return (Object.keys(HUNT_CLUES) as CelestialBodyId[]).filter((id) => positions[id]?.altitudeDeg > 8 && gap(positions[id]) > 20);
}

const QUIZ_KEY = 'skygazer_planet_quizzes';
/** Returns true the first time a world's quiz is finished. */
export function saveQuiz(id: string): boolean {
  const all = read<string[]>(QUIZ_KEY, []);
  if (all.includes(id)) return false;
  write(QUIZ_KEY, [...all, id]);
  return true;
}

const LEVEL_KEY = 'skygazer_reading_level';
export function readingLevel(): Level {
  const saved = read<string>(LEVEL_KEY, 'explorer');
  return saved === 'starter' || saved === 'expert' ? saved : 'explorer';
}
export const saveReadingLevel = (level: Level) => write(LEVEL_KEY, level);
export const finishedQuizzes = () => read<string[]>(QUIZ_KEY, []);
