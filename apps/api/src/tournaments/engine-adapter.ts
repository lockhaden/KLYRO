import type { TournamentConfig } from '@tacticians-arena/contracts';
import {
  type CompletedGame,
  type CompletedRound,
  type Entrant,
  type Lobby,
  type LobbyResult,
  type Placement,
  type PointsConfig,
  type Standing,
  type Top4CutConfig,
  pointsNext,
  pointsStandings,
  top4CutNext,
  top4CutStandings,
} from '@tacticians-arena/engine';

/** A stored game with whatever lobby results are in so far. */
export interface StoredGame {
  sequence: number;
  stage: number;
  gameInStage: number;
  lobbies: Lobby[];
  results: Array<{ lobbyIndex: number; placements: Placement[] }>;
}

/** What to play next, in the shape the database stores. */
export type NextStep =
  | { kind: 'game'; stage: number; gameInStage: number; isFinal: boolean; lobbies: Lobby[] }
  | { kind: 'complete' };

export function isComplete(game: StoredGame): boolean {
  return game.lobbies.every((l) => game.results.some((r) => r.lobbyIndex === l.index));
}

function lobbyResults(game: StoredGame): LobbyResult[] {
  return game.results.map((r) => ({ lobbyIndex: r.lobbyIndex, placements: r.placements }));
}

function top4Config(
  config: TournamentConfig & { format: 'TOP4_CUT' },
  seed: number,
): Top4CutConfig {
  return { assignment: config.assignment, seed };
}

function pointsConfig(config: TournamentConfig & { format: 'POINTS' }, seed: number): PointsConfig {
  return {
    pointsByPlacement: config.pointsByPlacement,
    stages: config.stages.map((s) => ({
      games: s.games,
      ...(s.advance === undefined ? {} : { advance: s.advance }),
      carryOverPoints: s.carryOverPoints,
      reseed: s.reseed,
    })),
    initialAssignment: config.initialAssignment,
    finalTiebreak: config.finalTiebreak,
    seed,
  };
}

/**
 * Bridges stored tournaments and the pure engine: replays every completed
 * game and asks the format what comes next or what the standings are.
 * Games still waiting for lobby results are left out of the replay.
 */
export class TournamentEngine {
  constructor(
    private readonly config: TournamentConfig,
    private readonly seed: number,
    private readonly entrants: Entrant[],
    games: StoredGame[],
  ) {
    this.completed = games.filter(isComplete).sort((a, b) => a.sequence - b.sequence);
  }

  private readonly completed: StoredGame[];

  next(): NextStep {
    if (this.config.format === 'TOP4_CUT') {
      const rounds: CompletedRound[] = this.completed.map((g) => ({
        lobbies: g.lobbies,
        results: lobbyResults(g),
      }));
      const step = top4CutNext(this.entrants, rounds, top4Config(this.config, this.seed));
      if (step.kind === 'complete') return { kind: 'complete' };
      return {
        kind: 'game',
        stage: 0,
        gameInStage: step.round,
        isFinal: step.isFinal,
        lobbies: step.lobbies,
      };
    }
    const step = pointsNext(
      this.entrants,
      this.pointsGames(),
      pointsConfig(this.config, this.seed),
    );
    if (step.kind === 'complete') return { kind: 'complete' };
    return {
      kind: 'game',
      stage: step.stage,
      gameInStage: step.game,
      isFinal: step.isFinal,
      lobbies: step.lobbies,
    };
  }

  standings(): Standing[] {
    if (this.config.format === 'TOP4_CUT') {
      return top4CutStandings(
        this.entrants,
        this.completed.map((g) => ({ lobbies: g.lobbies, results: lobbyResults(g) })),
        top4Config(this.config, this.seed),
      );
    }
    return pointsStandings(this.entrants, this.pointsGames(), pointsConfig(this.config, this.seed));
  }

  private pointsGames(): CompletedGame[] {
    return this.completed.map((g) => ({
      stage: g.stage,
      game: g.gameInStage,
      lobbies: g.lobbies,
      results: lobbyResults(g),
    }));
  }
}
