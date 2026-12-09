/**
 * Tacticians Arena competition engine.
 *
 * Pure, deterministic TypeScript: no database, network or clock access.
 * Formats, pairing, scoring, tiebreakers and standings live here so they can be
 * tested with golden fixtures (real event data in, expected standings out).
 *
 * See docs/architecture.md for the planned model (Competition, Stage, Entrant, Match, Game).
 */

/** Bumped whenever scoring or standings logic changes; stored with every standings snapshot. */
export const ENGINE_VERSION = '0.0.0';

/** Games Tacticians Arena supports through game adapters. */
export const SUPPORTED_GAMES = ['lol', 'tft'] as const;
export type GameId = (typeof SUPPORTED_GAMES)[number];

export function isSupportedGame(value: string): value is GameId {
  return (SUPPORTED_GAMES as readonly string[]).includes(value);
}
