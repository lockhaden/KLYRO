import type { EntrantStats } from './types.js';

/**
 * Tiebreakers for the points format, applied in the organizer's order after
 * total points. If entrants are still tied after all of them, the competition's
 * final tiebreak decides (a shared rank or a seeded random draw).
 *
 * - `first_places`: more first places wins.
 * - `top_fours`: more top-four finishes wins.
 * - `placement_countback`: more 1sts wins, then more 2nds, and so on.
 * - `recent_games`: better placement in the most recent game wins; if equal,
 *   the game before it, working backwards.
 */
export const TIEBREAKERS = [
  'first_places',
  'top_fours',
  'placement_countback',
  'recent_games',
] as const;
export type Tiebreaker = (typeof TIEBREAKERS)[number];

/** Tacticians Arena default order (decided 9 Dec 2026). */
export const DEFAULT_TIEBREAKERS: readonly Tiebreaker[] = [
  'first_places',
  'top_fours',
  'placement_countback',
  'recent_games',
];

/** Negative when `a` ranks ahead of `b`, positive when behind, 0 when tied on this rule. */
export function compareByTiebreaker(
  rule: Tiebreaker,
  a: EntrantStats,
  b: EntrantStats,
  lobbySize: number,
): number {
  switch (rule) {
    case 'first_places':
      return b.firstPlaces - a.firstPlaces;
    case 'top_fours':
      return b.topFours - a.topFours;
    case 'placement_countback':
      for (let p = 1; p <= lobbySize; p++) {
        const diff = count(b.placements, p) - count(a.placements, p);
        if (diff !== 0) return diff;
      }
      return 0;
    case 'recent_games': {
      const n = Math.min(a.placements.length, b.placements.length);
      for (let k = 1; k <= n; k++) {
        const diff = (a.placements.at(-k) as number) - (b.placements.at(-k) as number);
        if (diff !== 0) return diff;
      }
      return 0;
    }
  }
}

function count(values: readonly number[], target: number): number {
  let n = 0;
  for (const v of values) if (v === target) n++;
  return n;
}
