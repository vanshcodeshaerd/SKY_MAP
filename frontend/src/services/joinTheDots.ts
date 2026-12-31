/** Rules for joining the dots, kept apart from drawing so they can be tested. */
export type Edge = [number, number];
export interface Puzzle { edges: Edge[]; done: boolean[]; current: number | null }
export type Result = 'start' | 'joined' | 'moved' | 'same' | 'finished';

export const newPuzzle = (edges: Edge[]): Puzzle => ({ edges, done: edges.map(() => false), current: null });
export const isFinished = (p: Puzzle) => p.done.every(Boolean);
const open = (p: Puzzle, star: number) => p.edges.some((e, i) => !p.done[i] && e.includes(star));

/** Stars worth choosing next: neighbours of the current star, or any star with a line left. */
export function nextStars(p: Puzzle): number[] {
  const left = p.edges.filter((_, i) => !p.done[i]);
  if (p.current !== null) {
    const near = left.filter((e) => e.includes(p.current!)).map((e) => (e[0] === p.current ? e[1] : e[0]));
    if (near.length) return near;
  }
  return [...new Set(left.flat())];
}

export function choose(p: Puzzle, star: number): Result {
  if (p.current === star) return 'same';
  const from = p.current;
  p.current = star;
  if (from === null) return 'start';
  const i = p.edges.findIndex((e, k) => !p.done[k] && e.includes(from) && e.includes(star));
  if (i < 0) return 'moved';
  p.done[i] = true;
  return isFinished(p) ? 'finished' : 'joined';
}

/** Draws one correct line for a child who is stuck. */
export function help(p: Puzzle): Result {
  if (p.current === null || !open(p, p.current)) p.current = p.edges[p.done.indexOf(false)][0];
  return choose(p, nextStars(p)[0]);
}
