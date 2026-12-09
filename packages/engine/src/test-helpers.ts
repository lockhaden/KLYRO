import { createRng, shuffle } from './rng.js';
import type { Entrant, Lobby, LobbyResult } from './types.js';

/** Entrants s1..sN with seeds 1..N. */
export function makeEntrants(n: number): Entrant[] {
  return Array.from({ length: n }, (_, i) => ({ id: `s${i + 1}`, seed: i + 1 }));
}

export function seedOf(id: string): number {
  return Number(id.slice(1));
}

/** Result where the better seed always places higher; fillers take no listed seats. */
export function seedOrderResult(lobby: Lobby): LobbyResult {
  const ordered = [...lobby.entrants].sort((a, b) => seedOf(a) - seedOf(b));
  return {
    lobbyIndex: lobby.index,
    placements: ordered.map((entrantId, i) => ({ entrantId, placement: i + 1 })),
  };
}

/** Result with placements shuffled by a seed: varied but reproducible outcomes. */
export function shuffledResult(lobby: Lobby, seed: number): LobbyResult {
  const ordered = shuffle(lobby.entrants, createRng(seed));
  return {
    lobbyIndex: lobby.index,
    placements: ordered.map((entrantId, i) => ({ entrantId, placement: i + 1 })),
  };
}
