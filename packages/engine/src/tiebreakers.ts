import type { EntrantStats } from './types.js';

/**
 * Tiebreakers for the points format, applied in the organizer's order after
 * total points. The entrant's seed is always the final tiebreaker.
 *
 * - `top_fours`: more top-four finishes wins.
 * - `first_places`: more first places wins.
 * - `placement_countback`: more 1sts wins, then more 2nds, and so on.
 * - `last_game`: better placement in the most recent game wins.
 */
export const TIEBREAKERS = [
  'top_fours',
  'first_places',
  'placement_countback',
  'last_game',
] as const;
export type Tiebreaker = (typeof TIEBREAKERS)[number];

export const DEFAULT_TIEBREAKERS: readonly Tiebreaker[] = [
  'top_fours',
  'first_places',
  'placement_countback',
  'last_game',
];

/** Negative when `a` ranks ahead of `b`, positive when behind, 0 when tied on this rule. */
export function compareByTiebreaker(
  rule: Tiebreaker,
  a: EntrantStats,
  b: EntrantStats,
  lobbySize: number,
): number {
  switch (rule) {
    case 'top_fours':
      return b.topFours - a.topFours;
    case 'first_places':
      return b.firstPlaces - a.firstPlaces;
    case 'placement_countback':
      for (let p = 1; p <= lobbySize; p++) {
        const diff = count(b.placements, p) - count(a.placements, p);
        if (diff !== 0) return diff;
      }
      return 0;
    case 'last_game': {
      const la = a.placements.at(-1);
      const lb = b.placements.at(-1);
      if (la === undefined || lb === undefined) return 0;
      return la - lb;
    }
  }
}

function count(values: readonly number[], target: number): number {
  let n = 0;
  for (const v of values) if (v === target) n++;
  return n;
}
