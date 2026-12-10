/**
 * Tacticians Arena competition engine.
 *
 * Pure, deterministic TypeScript: no database, network or clock access, and
 * randomness only from an injected seed. Formats, lobby assignment, scoring,
 * tiebreakers and standings live here so they can be tested with fixtures
 * (results in, expected standings out). Standings are always recomputed from
 * verified results by replaying them.
 *
 * Points produced here are competition points, never a skill rating.
 */

/** Bumped whenever scoring or standings logic changes; stored with every standings snapshot. */
export const ENGINE_VERSION = '0.5.0';

/** Games Tacticians Arena supports through game adapters. */
export const SUPPORTED_GAMES = ['lol', 'tft'] as const;
export type GameId = (typeof SUPPORTED_GAMES)[number];

export function isSupportedGame(value: string): value is GameId {
  return (SUPPORTED_GAMES as readonly string[]).includes(value);
}

export * from './types.js';
export { EngineError } from './errors.js';
export { createRng, shuffle, deriveSeed } from './rng.js';
export { TFT_LOBBY_SIZE, lobbySizes, splitIntoLobbies, type SplitOptions } from './lobbies.js';
export { checkLobbyResult, assertLobbyResult, effectivePlacements } from './results.js';
export { TIEBREAKERS, DEFAULT_TIEBREAKERS, type Tiebreaker } from './tiebreakers.js';
export {
  planTop4Cut,
  top4CutNext,
  top4CutStandings,
  type Top4CutConfig,
  type CompletedRound,
  type Top4CutStep,
} from './formats/top4-cut.js';
export {
  pointsNext,
  pointsStandings,
  LINEAR_POINTS,
  defaultPoints,
  checkPointsTable,
  type PointsConfig,
  type PointsStage,
  type CompletedGame,
  type PointsStep,
} from './formats/points.js';
