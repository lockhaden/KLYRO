import { EngineError } from './errors.js';
import { createRng, shuffle } from './rng.js';
import type { EntrantId, Lobby, LobbyAssignment } from './types.js';

/** Seats in a TFT lobby. */
export const TFT_LOBBY_SIZE = 8;

/**
 * Sizes of the fewest lobbies that hold `count` entrants, as even as possible
 * (sizes differ by at most one, larger lobbies first). Empty seats are for fillers.
 *
 * Example: 20 entrants in 8-seat lobbies gives [7, 7, 6].
 */
export function lobbySizes(count: number, lobbySize: number = TFT_LOBBY_SIZE): number[] {
  if (!Number.isInteger(count) || count < 1) {
    throw new EngineError('At least one entrant is needed to form a lobby.');
  }
  if (!Number.isInteger(lobbySize) || lobbySize < 2) {
    throw new EngineError('Lobby size must be a whole number of at least 2.');
  }
  const lobbies = Math.ceil(count / lobbySize);
  const base = Math.floor(count / lobbies);
  const larger = count % lobbies;
  return Array.from({ length: lobbies }, (_, i) => (i < larger ? base + 1 : base));
}

export interface SplitOptions {
  method: LobbyAssignment;
  lobbySize?: number;
  /** Required for `random`. */
  seed?: number;
}

/**
 * Splits entrants into lobbies.
 *
 * - `snake`: entrants must be given best first (by seed or current standing).
 *   They are dealt 1, 2, 3, 3, 2, 1, ... so every lobby gets a fair mix.
 * - `random`: a seeded shuffle, then lobbies are filled in order.
 */
export function splitIntoLobbies(entrants: readonly EntrantId[], options: SplitOptions): Lobby[] {
  const lobbySize = options.lobbySize ?? TFT_LOBBY_SIZE;
  if (new Set(entrants).size !== entrants.length) {
    throw new EngineError('An entrant appears more than once.');
  }
  const sizes = lobbySizes(entrants.length, lobbySize);
  const lobbies: Lobby[] = sizes.map((_, index) => ({ index, entrants: [] }));

  if (options.method === 'random') {
    if (options.seed === undefined) {
      throw new EngineError('Random lobby assignment needs a seed.');
    }
    const order = shuffle(entrants, createRng(options.seed));
    let cursor = 0;
    for (const lobby of lobbies) {
      const size = sizes[lobby.index] as number;
      lobby.entrants = order.slice(cursor, cursor + size);
      cursor += size;
    }
    return lobbies;
  }

  // Snake: walk lobbies forward then backward, skipping lobbies that are full.
  const k = lobbies.length;
  let pos = 0;
  let dir = 1;
  for (const entrant of entrants) {
    while ((lobbies[pos] as Lobby).entrants.length >= (sizes[pos] as number)) {
      [pos, dir] = step(pos, dir, k);
    }
    (lobbies[pos] as Lobby).entrants.push(entrant);
    [pos, dir] = step(pos, dir, k);
  }
  return lobbies;
}

function step(pos: number, dir: number, k: number): [number, number] {
  if (k === 1) return [0, dir];
  const next = pos + dir;
  if (next >= k) return [k - 1, -1];
  if (next < 0) return [0, 1];
  return [next, dir];
}
