import type { EntrantId, EntrantStats } from './types.js';

export function emptyStats(): EntrantStats {
  return { games: 0, firstPlaces: 0, topFours: 0, placements: [] };
}

/** Adds one game's placement to an entrant's stats (mutates and returns them). */
export function addPlacement(stats: EntrantStats, placement: number): EntrantStats {
  stats.games += 1;
  stats.placements.push(placement);
  if (placement === 1) stats.firstPlaces += 1;
  if (placement <= 4) stats.topFours += 1;
  return stats;
}

export function cloneStats(stats: EntrantStats): EntrantStats {
  return { ...stats, placements: [...stats.placements] };
}

export type StatsMap = Map<EntrantId, EntrantStats>;
