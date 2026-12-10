import { EngineError } from '../errors.js';
import { lobbySizes, splitIntoLobbies, TFT_LOBBY_SIZE } from '../lobbies.js';
import { effectivePlacements, pairResults } from '../results.js';
import { deriveSeed } from '../rng.js';
import { addPlacement, emptyStats } from '../stats.js';
import type {
  Entrant,
  EntrantId,
  EntrantStats,
  Lobby,
  LobbyAssignment,
  LobbyResult,
  Standing,
} from '../types.js';
import { assertEntrants, assertLobbiesHold, bySeed, competitionRanks } from './shared.js';

/**
 * Top 4 cut (direct elimination). Every round, remaining entrants are split
 * into lobbies and the best `advancePerLobby` of each lobby (by placement among
 * registered entrants; fillers do not count, no-shows never advance) go through. When `finalSize` or
 * fewer remain, they play one final lobby and its placements decide the winner.
 * Entrants knocked out in the same round share a placement band (9th-16th).
 */
export interface Top4CutConfig {
  /** Entrants that advance from each lobby. Default 4. */
  advancePerLobby?: number;
  /** The final lobby is played once this many or fewer remain. Default 8. */
  finalSize?: number;
  /** Seats per lobby. Default 8. */
  lobbySize?: number;
  /** How lobbies are formed each round. Default `snake`. */
  assignment?: LobbyAssignment;
  /** Required when `assignment` is `random`. */
  seed?: number;
}

/** A round that has been played, with its verified results. */
export interface CompletedRound {
  lobbies: Lobby[];
  results: LobbyResult[];
}

export type Top4CutStep =
  | { kind: 'round'; round: number; isFinal: boolean; lobbies: Lobby[] }
  | { kind: 'complete'; standings: Standing[] };

interface ResolvedConfig {
  advancePerLobby: number;
  finalSize: number;
  lobbySize: number;
  assignment: LobbyAssignment;
  seed: number | undefined;
}

function resolve(config: Top4CutConfig): ResolvedConfig {
  const lobbySize = config.lobbySize ?? TFT_LOBBY_SIZE;
  const advancePerLobby = config.advancePerLobby ?? 4;
  const finalSize = config.finalSize ?? lobbySize;
  if (!Number.isInteger(advancePerLobby) || advancePerLobby < 1 || advancePerLobby >= lobbySize) {
    throw new EngineError(`Entrants advancing per lobby must be 1 to ${lobbySize - 1}.`);
  }
  if (!Number.isInteger(finalSize) || finalSize < 2 || finalSize > lobbySize) {
    throw new EngineError(`Final lobby size must be 2 to ${lobbySize}.`);
  }
  const assignment = config.assignment ?? 'snake';
  if (assignment === 'random' && config.seed === undefined) {
    throw new EngineError('Random lobby assignment needs a seed.');
  }
  return { advancePerLobby, finalSize, lobbySize, assignment, seed: config.seed };
}

/**
 * Number of entrants at the start of each round, ending with the final lobby.
 * Lets organizers preview the bracket: 64 entrants gives [64, 32, 16, 8].
 */
export function planTop4Cut(entrantCount: number, config: Top4CutConfig = {}): number[] {
  const c = resolve(config);
  if (!Number.isInteger(entrantCount) || entrantCount < 2) {
    throw new EngineError('A competition needs at least 2 entrants.');
  }
  const plan = [entrantCount];
  let n = entrantCount;
  while (n > c.finalSize) {
    const next = lobbySizes(n, c.lobbySize).reduce(
      (sum, s) => sum + Math.min(s, c.advancePerLobby),
      0,
    );
    if (next >= n) throw new EngineError('This configuration never reduces the field.');
    plan.push(next);
    n = next;
  }
  return plan;
}

interface Elimination {
  round: number;
  placement: number;
}

/**
 * Replays the rounds played so far and returns what happens next: the lobbies
 * of the next round, or the final standings once the final lobby is in.
 */
export function top4CutNext(
  entrants: readonly Entrant[],
  rounds: readonly CompletedRound[],
  config: Top4CutConfig = {},
): Top4CutStep {
  const { c, stats, eliminated, remaining, finalOrder } = replay(entrants, rounds, config);
  if (finalOrder) {
    return { kind: 'complete', standings: buildStandings(finalOrder, eliminated, stats) };
  }

  const round = rounds.length;
  const isFinal = remaining.length <= c.finalSize;
  const lobbies = splitIntoLobbies(remaining, {
    method: isFinal ? 'snake' : c.assignment,
    lobbySize: c.lobbySize,
    ...(c.seed === undefined ? {} : { seed: deriveSeed(c.seed, round) }),
  });
  return { kind: 'round', round, isFinal, lobbies };
}

/**
 * Standings so far: final once the final lobby is in, otherwise live. While
 * the competition runs, everyone still in shares the top band (1st-16th with
 * 16 left, no `eliminatedAfter`), followed by the eliminated, each round's
 * eliminations sharing one band as in the final standings.
 */
export function top4CutStandings(
  entrants: readonly Entrant[],
  rounds: readonly CompletedRound[],
  config: Top4CutConfig = {},
): Standing[] {
  const { stats, eliminated, remaining, finalOrder } = replay(entrants, rounds, config);
  return buildStandings(finalOrder ?? remaining, eliminated, stats, finalOrder === undefined);
}

function replay(
  entrants: readonly Entrant[],
  rounds: readonly CompletedRound[],
  config: Top4CutConfig,
) {
  const c = resolve(config);
  assertEntrants(entrants);

  const stats = new Map<EntrantId, EntrantStats>(entrants.map((e) => [e.id, emptyStats()]));
  const eliminated = new Map<EntrantId, Elimination>();
  let remaining: EntrantId[] = bySeed(entrants).map((e) => e.id);
  let finalOrder: EntrantId[] | undefined;

  rounds.forEach((round, r) => {
    if (finalOrder) throw new EngineError(`Round ${r + 1} was played after the final.`);
    const where = `Round ${r + 1}`;
    assertLobbiesHold(round.lobbies, remaining, where);
    const isFinal = remaining.length <= c.finalSize;
    if (isFinal && round.lobbies.length !== 1) {
      throw new EngineError(`${where} is the final and must be a single lobby.`);
    }
    const priorOrder = new Map(remaining.map((id, i) => [id, i]));
    const advancing: Array<{ id: EntrantId; placement: number }> = [];

    for (const { result } of pairResults(round.lobbies, round.results, c.lobbySize)) {
      effectivePlacements(result).forEach(({ entrantId, placement, noShow }, i) => {
        addPlacement(stats.get(entrantId) as EntrantStats, placement);
        // No-shows never advance, even when a lobby has few players.
        if (isFinal || (i < c.advancePerLobby && !noShow)) {
          advancing.push({ id: entrantId, placement });
        } else eliminated.set(entrantId, { round: r, placement });
      });
    }

    advancing.sort(
      (a, b) =>
        a.placement - b.placement ||
        (priorOrder.get(a.id) as number) - (priorOrder.get(b.id) as number),
    );
    if (isFinal) {
      finalOrder = advancing.map((a) => a.id);
      return;
    }
    if (advancing.length >= remaining.length) {
      throw new EngineError(`${where} did not eliminate anyone; check the configuration.`);
    }
    remaining = advancing.map((a) => a.id);
  });

  return { c, stats, eliminated, remaining, finalOrder: finalOrder as EntrantId[] | undefined };
}

/**
 * Finalists (or, when `live`, everyone still in) first, then each round's
 * eliminations, latest round first.
 */
function buildStandings(
  topOrder: EntrantId[],
  eliminated: Map<EntrantId, Elimination>,
  stats: Map<EntrantId, EntrantStats>,
  live = false,
): Standing[] {
  // Finalists are already ordered by final placement; each gets a distinct rank.
  // Entrants still in a live competition share one band.
  const topRows = topOrder.map((id, i) => ({ id, round: Infinity, placement: i + 1 }));
  const outRows = [...eliminated.entries()]
    .map(([id, e]) => ({ id, round: e.round, placement: e.placement }))
    .sort((a, b) => b.round - a.round || a.placement - b.placement || (a.id < b.id ? -1 : 1));
  const rows = [...topRows, ...outRows];
  // Everyone knocked out in the same round shares one band (for example 9th-16th).
  const ranks = competitionRanks(
    rows,
    (a, b) => a.round === b.round && (a.round !== Infinity || live),
  );
  const bandEnd = new Map<number, number>();
  ranks.forEach((rank) => bandEnd.set(rank, (bandEnd.get(rank) ?? rank - 1) + 1));
  return rows.map((row, i) => {
    const rank = ranks[i] as number;
    const rankTo = bandEnd.get(rank) as number;
    return {
      entrantId: row.id,
      rank,
      ...(rankTo > rank ? { rankTo } : {}),
      ...(row.round === Infinity ? {} : { eliminatedAfter: row.round }),
      stats: stats.get(row.id) as EntrantStats,
    };
  });
}
