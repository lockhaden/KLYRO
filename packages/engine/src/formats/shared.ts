import { EngineError } from '../errors.js';
import type { Entrant, EntrantId, Lobby } from '../types.js';

/** Entrants best seed first; ties on seed fall back to id so order is always stable. */
export function bySeed(entrants: readonly Entrant[]): Entrant[] {
  return [...entrants].sort((a, b) => a.seed - b.seed || compareIds(a.id, b.id));
}

export function compareIds(a: EntrantId, b: EntrantId): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function assertEntrants(entrants: readonly Entrant[]): void {
  if (entrants.length < 2) throw new EngineError('A competition needs at least 2 entrants.');
  const ids = new Set(entrants.map((e) => e.id));
  if (ids.size !== entrants.length)
    throw new EngineError('An entrant is registered more than once.');
  for (const e of entrants) {
    if (!Number.isFinite(e.seed)) throw new EngineError(`${e.id} has an invalid seed.`);
  }
}

/** Throws unless the lobbies hold exactly the expected entrants, each once. */
export function assertLobbiesHold(
  lobbies: readonly Lobby[],
  expected: readonly EntrantId[],
  where: string,
): void {
  const seated = lobbies.flatMap((l) => l.entrants);
  const want = new Set(expected);
  if (seated.length !== want.size || new Set(seated).size !== seated.length) {
    throw new EngineError(`${where}: lobbies must seat each remaining entrant exactly once.`);
  }
  for (const id of seated) {
    if (!want.has(id)) throw new EngineError(`${where}: ${id} is not a remaining entrant.`);
  }
}

/** Competition ranking (1, 2, 2, 4) over an ordered list, given which neighbours are tied. */
export function competitionRanks<T>(
  ordered: readonly T[],
  tied: (a: T, b: T) => boolean,
): number[] {
  const ranks: number[] = [];
  ordered.forEach((item, i) => {
    const prev = ordered[i - 1];
    ranks.push(i > 0 && prev !== undefined && tied(prev, item) ? (ranks[i - 1] as number) : i + 1);
  });
  return ranks;
}
