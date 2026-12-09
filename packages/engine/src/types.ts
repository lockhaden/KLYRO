/** Identifier of whatever competes: a player now, a duo or team later. */
export type EntrantId = string;

/**
 * A registered entrant. `seed` orders entrants before any game is played
 * (1 = top seed). Organizers set it, or it defaults to registration order.
 * It is also the last-resort tiebreaker, so every ranking is deterministic.
 */
export interface Entrant {
  id: EntrantId;
  seed: number;
}

/** One lobby of one game. Fewer entrants than seats means filler players take the rest. */
export interface Lobby {
  index: number;
  entrants: EntrantId[];
}

/** In-game placement of one registered entrant (1 = first). Filler seats are never listed. */
export interface Placement {
  entrantId: EntrantId;
  placement: number;
}

/** Verified result of one game in one lobby. */
export interface LobbyResult {
  lobbyIndex: number;
  placements: Placement[];
}

/** How entrants are spread over lobbies. */
export type LobbyAssignment = 'snake' | 'random';

/** Per-entrant game statistics within a scope (a stage, or the whole competition). */
export interface EntrantStats {
  games: number;
  firstPlaces: number;
  topFours: number;
  /** Placements in game order. */
  placements: number[];
}

export interface Standing {
  entrantId: EntrantId;
  /** 1-based. Entrants that cannot be separated share a rank (1, 2, 2, 4). */
  rank: number;
  /**
   * Last place of a shared band, when the rank is shared. In Top 4 cut every
   * entrant knocked out in the same round shares one band: rank 9, rankTo 16
   * reads as "9th-16th".
   */
  rankTo?: number;
  /** Competition points (points format only). Never a skill rating. */
  points?: number;
  /**
   * Round (Top 4 cut) or stage (points format) after which the entrant was
   * eliminated, 0-based. Absent for entrants who played the final lobby.
   */
  eliminatedAfter?: number;
  stats: EntrantStats;
}
