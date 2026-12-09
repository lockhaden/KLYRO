import { EngineError } from '../errors.js';
import { splitIntoLobbies, TFT_LOBBY_SIZE } from '../lobbies.js';
import { effectivePlacements, pairResults } from '../results.js';
import { createRng, deriveSeed, shuffle } from '../rng.js';
import { addPlacement, cloneStats, emptyStats } from '../stats.js';
import {
  compareByTiebreaker,
  DEFAULT_TIEBREAKERS,
  TIEBREAKERS,
  type Tiebreaker,
} from '../tiebreakers.js';
import type {
  Entrant,
  EntrantId,
  EntrantStats,
  Lobby,
  LobbyAssignment,
  LobbyResult,
  Standing,
} from '../types.js';
import {
  assertEntrants,
  assertLobbiesHold,
  bySeed,
  compareIds,
  competitionRanks,
} from './shared.js';

/**
 * One stage of a points competition: a number of games, then (except on the
 * last stage) a cut to the best `advance` entrants.
 */
export interface PointsStage {
  /** Games played in this stage. */
  games: number;
  /** Entrants kept after this stage. Required on every stage except the last. */
  advance?: number;
  /**
   * Whether points from earlier stages count in this stage. Default true.
   * When false, the stage starts from zero and tiebreakers use only its games.
   */
  carryOverPoints?: boolean;
  /**
   * How lobbies change between games of this stage. Default `snake`
   * (re-dealt by current standings). `none` keeps the same lobbies.
   */
  reseed?: 'none' | LobbyAssignment;
}

export interface PointsConfig {
  /**
   * Points for each placement; index 0 is first place. Length must equal the
   * lobby size, and no placement may earn more than the one above it.
   * Default: 8 for first down to 1 for eighth.
   */
  pointsByPlacement?: number[];
  stages: PointsStage[];
  /** Applied in order after total points. Default: first places, top fours, countback, recent games. */
  tiebreakers?: Tiebreaker[];
  /**
   * What happens when entrants are still tied after every tiebreaker.
   * `shared` (default): they share the rank. `random`: a seeded random draw orders them.
   * At a cut line only some can advance, so a tie there is always settled by the draw.
   */
  finalTiebreak?: 'shared' | 'random';
  /** Seats per lobby. Default 8. */
  lobbySize?: number;
  /** How the first game's lobbies are formed. Default `snake` by seed. */
  initialAssignment?: LobbyAssignment;
  /** Required whenever a random assignment or reseed is used. Also seeds the tiebreak draw (default 0). */
  seed?: number;
}

/** A game that has been played, with its verified results. */
export interface CompletedGame {
  /** 0-based stage index. */
  stage: number;
  /** 0-based game index within the stage. */
  game: number;
  lobbies: Lobby[];
  results: LobbyResult[];
}

export type PointsStep =
  | { kind: 'game'; stage: number; game: number; isFinal: boolean; lobbies: Lobby[] }
  | { kind: 'complete'; standings: Standing[] };

/** A common default: 8 points for first down to 1 for eighth. */
export const LINEAR_POINTS: readonly number[] = [8, 7, 6, 5, 4, 3, 2, 1];

/** Default points table: lobby size for first, down to 1 for last (8, 7, ..., 1 in TFT). */
export function defaultPoints(lobbySize: number = TFT_LOBBY_SIZE): number[] {
  return Array.from({ length: lobbySize }, (_, i) => lobbySize - i);
}

const ORDINALS = ['1st', '2nd', '3rd'];
const ordinal = (n: number) => ORDINALS[n - 1] ?? `${n}th`;

/**
 * Checks an organizer's points table: one number per placement, and no
 * placement earning more than the one above it (equal is allowed). Returns the
 * problems found, worded for organizers; an empty list means it is valid.
 */
export function checkPointsTable(
  points: readonly number[],
  lobbySize: number = TFT_LOBBY_SIZE,
): string[] {
  if (points.length !== lobbySize) {
    return [`Points must list a number for each of the ${lobbySize} placements.`];
  }
  const problems: string[] = [];
  points.forEach((p, i) => {
    if (!Number.isFinite(p)) problems.push(`${ordinal(i + 1)} place needs a number of points.`);
  });
  if (problems.length > 0) return problems;
  for (let i = 1; i < points.length; i++) {
    const above = points[i - 1] as number;
    const here = points[i] as number;
    if (here > above) {
      problems.push(
        `${ordinal(i + 1)} place (${here}) cannot get more points than ${ordinal(i)} place (${above}).`,
      );
    }
  }
  return problems;
}

interface Row {
  id: EntrantId;
  /** Position in the seeded random draw; settles ties left after every tiebreaker. */
  draw: number;
  /** Points and stats in the current ranking scope (stage or carried over). */
  points: number;
  scoped: EntrantStats;
}

interface State {
  stage: number;
  game: number;
  /** Entrants still playing, in their current standings order. */
  remaining: EntrantId[];
  lastLobbies: Lobby[] | undefined;
  /** Eliminated entrants per stage, best first, with their scoped points. */
  eliminated: Row[][];
  totalStats: Map<EntrantId, EntrantStats>;
  totalPoints: Map<EntrantId, number>;
  stagePoints: Map<EntrantId, number>;
  stageStats: Map<EntrantId, EntrantStats>;
  done: boolean;
}

function validate(
  config: PointsConfig,
  entrantCount: number,
): Required<Omit<PointsConfig, 'seed'>> {
  const lobbySize = config.lobbySize ?? TFT_LOBBY_SIZE;
  const { stages } = config;
  const pointsByPlacement = config.pointsByPlacement ?? defaultPoints(lobbySize);
  const pointProblems = checkPointsTable(pointsByPlacement, lobbySize);
  if (pointProblems.length > 0) throw new EngineError(pointProblems.join(' '));
  if (stages.length === 0) throw new EngineError('A points competition needs at least one stage.');
  let field = entrantCount;
  stages.forEach((s, i) => {
    const last = i === stages.length - 1;
    if (!Number.isInteger(s.games) || s.games < 1) {
      throw new EngineError(`Stage ${i + 1} must have at least one game.`);
    }
    if (last && s.advance !== undefined) {
      throw new EngineError('The last stage has no cut; remove its advance count.');
    }
    if (!last) {
      if (s.advance === undefined || !Number.isInteger(s.advance) || s.advance < 2) {
        throw new EngineError(`Stage ${i + 1} needs a cut of at least 2 entrants.`);
      }
      if (s.advance >= field) {
        throw new EngineError(
          `Stage ${i + 1} cuts to ${s.advance}, but only ${field} entrants play it.`,
        );
      }
      field = s.advance;
    }
    if (
      (s.reseed === 'random' || (i === 0 && config.initialAssignment === 'random')) &&
      config.seed === undefined
    ) {
      throw new EngineError('Random lobby assignment needs a seed.');
    }
  });
  const tiebreakers = config.tiebreakers ?? [...DEFAULT_TIEBREAKERS];
  for (const t of tiebreakers) {
    if (!TIEBREAKERS.includes(t)) throw new EngineError(`Unknown tiebreaker: ${t}.`);
  }
  return {
    pointsByPlacement,
    stages,
    tiebreakers,
    lobbySize,
    initialAssignment: config.initialAssignment ?? 'snake',
    finalTiebreak: config.finalTiebreak ?? 'shared',
  };
}

/**
 * Replays the games played so far and returns what happens next: the lobbies
 * of the next game, or the final standings once the last game is in.
 */
export function pointsNext(
  entrants: readonly Entrant[],
  games: readonly CompletedGame[],
  config: PointsConfig,
): PointsStep {
  const { state, cfg, seeds } = replay(entrants, games, config);
  if (state.done) return { kind: 'complete', standings: standings(state, cfg, seeds) };

  const stage = cfg.stages[state.stage] as PointsStage;
  const isFinal = state.stage === cfg.stages.length - 1 && state.remaining.length <= cfg.lobbySize;
  let method: LobbyAssignment | 'none';
  if (state.game === 0) method = state.stage === 0 ? cfg.initialAssignment : 'snake';
  else method = stage.reseed ?? 'snake';

  const lobbies =
    method === 'none' && state.lastLobbies
      ? state.lastLobbies.map((l) => ({ index: l.index, entrants: [...l.entrants] }))
      : splitIntoLobbies(state.remaining, {
          method: method === 'none' ? 'snake' : method,
          lobbySize: cfg.lobbySize,
          ...(config.seed === undefined
            ? {}
            : { seed: deriveSeed(config.seed, state.stage, state.game) }),
        });
  return { kind: 'game', stage: state.stage, game: state.game, isFinal, lobbies };
}

/** Current standings, live during the competition or final once it is complete. */
export function pointsStandings(
  entrants: readonly Entrant[],
  games: readonly CompletedGame[],
  config: PointsConfig,
): Standing[] {
  const { state, cfg, seeds } = replay(entrants, games, config);
  return standings(state, cfg, seeds);
}

function replay(
  entrants: readonly Entrant[],
  games: readonly CompletedGame[],
  config: PointsConfig,
) {
  assertEntrants(entrants);
  const cfg = validate(config, entrants.length);
  const seeds = drawOrder(entrants, config.seed ?? 0);
  const state: State = {
    stage: 0,
    game: 0,
    remaining: bySeed(entrants).map((e) => e.id),
    lastLobbies: undefined,
    eliminated: [],
    totalStats: new Map(entrants.map((e) => [e.id, emptyStats()])),
    totalPoints: new Map(entrants.map((e) => [e.id, 0])),
    stagePoints: new Map(entrants.map((e) => [e.id, 0])),
    stageStats: new Map(entrants.map((e) => [e.id, emptyStats()])),
    done: false,
  };

  for (const played of games) {
    if (state.done) throw new EngineError('A game was recorded after the competition ended.');
    const where = `Stage ${state.stage + 1}, game ${state.game + 1}`;
    if (played.stage !== state.stage || played.game !== state.game) {
      throw new EngineError(
        `Expected ${where}, got stage ${played.stage + 1}, game ${played.game + 1}.`,
      );
    }
    assertLobbiesHold(played.lobbies, state.remaining, where);
    for (const { result } of pairResults(played.lobbies, played.results, cfg.lobbySize)) {
      for (const { entrantId, placement } of effectivePlacements(result)) {
        const pts = cfg.pointsByPlacement[placement - 1] as number;
        addPlacement(state.totalStats.get(entrantId) as EntrantStats, placement);
        addPlacement(state.stageStats.get(entrantId) as EntrantStats, placement);
        state.totalPoints.set(entrantId, (state.totalPoints.get(entrantId) as number) + pts);
        state.stagePoints.set(entrantId, (state.stagePoints.get(entrantId) as number) + pts);
      }
    }
    state.lastLobbies = played.lobbies;
    state.remaining = rank(state, cfg, seeds).map((r) => r.id);
    state.game += 1;

    const stage = cfg.stages[state.stage] as PointsStage;
    if (state.game < stage.games) continue;

    // Stage finished.
    if (state.stage === cfg.stages.length - 1) {
      state.done = true;
      continue;
    }
    const ordered = rank(state, cfg, seeds);
    const cut = stage.advance as number;
    state.eliminated[state.stage] = ordered
      .slice(cut)
      .map((r) => ({ ...r, scoped: cloneStats(r.scoped) }));
    state.remaining = ordered.slice(0, cut).map((r) => r.id);
    state.stage += 1;
    state.game = 0;
    state.lastLobbies = undefined;
    for (const id of state.remaining) {
      state.stagePoints.set(id, 0);
      state.stageStats.set(id, emptyStats());
    }
  }
  return { state, cfg, seeds };
}

/** Remaining entrants in standings order for the current stage's scope. */
function rank(
  state: State,
  cfg: ReturnType<typeof validate>,
  seeds: Map<EntrantId, number>,
): Row[] {
  const carry = (cfg.stages[state.stage] as PointsStage).carryOverPoints ?? true;
  const rows: Row[] = state.remaining.map((id) => ({
    id,
    draw: seeds.get(id) as number,
    points: (carry ? state.totalPoints : state.stagePoints).get(id) as number,
    scoped: (carry ? state.totalStats : state.stageStats).get(id) as EntrantStats,
  }));
  return rows.sort((a, b) => compareRows(a, b, cfg) || a.draw - b.draw || compareIds(a.id, b.id));
}

/** Points, then the organizer's tiebreakers. 0 means tied on everything. */
function compareRows(a: Row, b: Row, cfg: ReturnType<typeof validate>): number {
  if (a.points !== b.points) return b.points - a.points;
  for (const rule of cfg.tiebreakers) {
    const d = compareByTiebreaker(rule, a.scoped, b.scoped, cfg.lobbySize);
    if (d !== 0) return d;
  }
  return 0;
}

/** Each entrant's position in one seeded random draw, independent of registration order. */
function drawOrder(entrants: readonly Entrant[], seed: number): Map<EntrantId, number> {
  const ids = entrants.map((e) => e.id).sort(compareIds);
  return new Map(shuffle(ids, createRng(deriveSeed(seed, 0x7ab1e))).map((id, i) => [id, i]));
}

function standings(
  state: State,
  cfg: ReturnType<typeof validate>,
  seeds: Map<EntrantId, number>,
): Standing[] {
  // Group -1 is everyone still playing (or the finalists); then each stage's eliminations, latest first.
  const rows: Array<{ row: Row; group: number }> = rank(state, cfg, seeds).map((row) => ({
    row,
    group: -1,
  }));
  for (let s = state.eliminated.length - 1; s >= 0; s--) {
    for (const row of state.eliminated[s] ?? []) rows.push({ row, group: s });
  }
  const ranks =
    cfg.finalTiebreak === 'shared'
      ? competitionRanks(
          rows,
          (a, b) => a.group === b.group && compareRows(a.row, b.row, cfg) === 0,
        )
      : rows.map((_, i) => i + 1);
  return rows.map(({ row, group }, i) => ({
    entrantId: row.id,
    rank: ranks[i] as number,
    points: row.points,
    ...(group === -1 ? {} : { eliminatedAfter: group }),
    stats: state.totalStats.get(row.id) as EntrantStats,
  }));
}
