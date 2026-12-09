import { describe, expect, it } from 'vitest';
import { EngineError } from '../errors.js';
import { makeEntrants, shuffledResult } from '../test-helpers.js';
import type { Entrant, Lobby, LobbyResult } from '../types.js';
import {
  LINEAR_POINTS,
  checkPointsTable,
  defaultPoints,
  pointsNext,
  pointsStandings,
  type CompletedGame,
  type PointsConfig,
} from './points.js';

function run(
  entrants: Entrant[],
  config: PointsConfig,
  play: (l: Lobby, n: number) => LobbyResult,
) {
  const games: CompletedGame[] = [];
  const steps = [];
  for (let guard = 0; guard < 50; guard++) {
    const step = pointsNext(entrants, games, config);
    if (step.kind === 'complete') return { games, steps, standings: step.standings };
    steps.push(step);
    games.push({
      stage: step.stage,
      game: step.game,
      lobbies: step.lobbies,
      results: step.lobbies.map((l) => play(l, games.length * 100 + l.index)),
    });
  }
  throw new Error('did not finish');
}

const ids = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
const eight: Entrant[] = ids.map((id, i) => ({ id, seed: i + 1 }));
const result = (order: string[]): LobbyResult => ({
  lobbyIndex: 0,
  placements: order.map((entrantId, i) => ({ entrantId, placement: i + 1 })),
});

describe('pointsNext', () => {
  it('scores placements and applies tiebreakers in order', () => {
    const config: PointsConfig = { pointsByPlacement: [...LINEAR_POINTS], stages: [{ games: 2 }] };
    const lobby = { index: 0, entrants: ids };
    const games: CompletedGame[] = [
      {
        stage: 0,
        game: 0,
        lobbies: [lobby],
        results: [result(['A', 'C', 'E', 'B', 'D', 'F', 'G', 'H'])],
      },
      {
        stage: 0,
        game: 1,
        lobbies: [lobby],
        results: [result(['F', 'G', 'D', 'B', 'H', 'E', 'C', 'A'])],
      },
    ];
    const step = pointsNext(eight, games, config);
    if (step.kind !== 'complete') throw new Error('expected completion');
    expect(step.standings.map((s) => [s.entrantId, s.points])).toEqual([
      ['F', 11],
      ['B', 10], // no first places either; two top fours beat D's one
      ['D', 10],
      ['A', 9], // a first place breaks the 9-point tie
      ['G', 9], // ties C on countback, wins on the most recent game (2nd vs 7th)
      ['C', 9], // a 2nd beats E's 3rd on countback
      ['E', 9],
      ['H', 5],
    ]);
    expect(step.standings.map((s) => s.rank)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  // Two lobbies of one or two entrants, so tied entrants can post identical placements.
  const splitGame = (stage: number, game: number, lobbies: string[][], placements: number[][]) => ({
    stage,
    game,
    lobbies: lobbies.map((entrants, index) => ({ index, entrants })),
    results: lobbies.map((entrants, index) => ({
      lobbyIndex: index,
      placements: entrants.map((entrantId, i) => ({
        entrantId,
        placement: placements[index]?.[i] as number,
      })),
    })),
  });

  it('shares the rank when entrants are tied on every tiebreaker', () => {
    // Ana and Ben play different lobbies and post identical results (1st, then 2nd);
    // so do Xia and Yan (2nd, then 1st).
    const four: Entrant[] = ['Ana', 'Ben', 'Xia', 'Yan'].map((id, i) => ({ id, seed: i + 1 }));
    const lobbies = [
      ['Ana', 'Xia'],
      ['Ben', 'Yan'],
    ];
    const games = [
      splitGame(0, 0, lobbies, [
        [1, 2],
        [1, 2],
      ]),
      splitGame(0, 1, lobbies, [
        [2, 1],
        [2, 1],
      ]),
    ];
    const config: PointsConfig = { pointsByPlacement: [...LINEAR_POINTS], stages: [{ games: 2 }] };

    const shared = pointsStandings(four, games, config);
    const rankOf = (id: string, list = shared) => list.find((s) => s.entrantId === id)?.rank;
    // All on 15 points; Xia and Yan win on the most recent game.
    expect([rankOf('Xia'), rankOf('Yan'), rankOf('Ana'), rankOf('Ben')]).toEqual([1, 1, 3, 3]);

    const random = { ...config, finalTiebreak: 'random' as const, seed: 5 };
    const drawn = pointsStandings(four, games, random);
    expect(drawn.map((s) => s.rank)).toEqual([1, 2, 3, 4]);
    expect(pointsStandings(four, games, random)).toEqual(drawn);
  });

  it('settles a tie on the cut line with the draw', () => {
    // s3 and s4 post identical results in different lobbies; only one can take the 3rd spot.
    const four = makeEntrants(4);
    const lobbies = [
      ['s1', 's3'],
      ['s2', 's4'],
    ];
    const results = [
      [1, 3],
      [2, 3],
    ];
    const games = [splitGame(0, 0, lobbies, results), splitGame(0, 1, lobbies, results)];
    const config: PointsConfig = {
      pointsByPlacement: [...LINEAR_POINTS],
      stages: [{ games: 2, advance: 3 }, { games: 1 }],
      seed: 9,
    };
    const step = pointsNext(four, games, config);
    if (step.kind !== 'game') throw new Error('expected the next stage');
    const advanced = step.lobbies.flatMap((l) => l.entrants);
    expect(advanced).toHaveLength(3);
    expect(advanced).toEqual(expect.arrayContaining(['s1', 's2']));
    expect(advanced.filter((id) => id === 's3' || id === 's4')).toHaveLength(1);
    expect(pointsNext(four, games, config)).toEqual(step);
  });

  it('skips filler players when scoring placements', () => {
    // Six tournament players and two fillers; a filler wins and another takes 8th.
    const six = makeEntrants(6);
    const lobby = { index: 0, entrants: six.map((e) => e.id) };
    const results = [
      {
        lobbyIndex: 0,
        placements: [2, 3, 4, 5, 6, 7].map((placement, i) => ({
          entrantId: `s${i + 1}`,
          placement,
        })),
      },
    ];
    const standings = pointsStandings(six, [{ stage: 0, game: 0, lobbies: [lobby], results }], {
      pointsByPlacement: [...LINEAR_POINTS],
      stages: [{ games: 1 }],
    });
    // In-game 2nd to 7th count as 1st to 6th.
    expect(standings.map((s) => [s.entrantId, s.points, s.stats.placements[0]])).toEqual([
      ['s1', 8, 1],
      ['s2', 7, 2],
      ['s3', 6, 3],
      ['s4', 5, 4],
      ['s5', 4, 5],
      ['s6', 3, 6],
    ]);
  });

  it('scores a no-show as last place in the game', () => {
    const lobby = { index: 0, entrants: ids };
    const placements = ids.slice(0, 7).map((entrantId, i) => ({ entrantId, placement: i + 1 }));
    const results = [
      { lobbyIndex: 0, placements: [...placements, { entrantId: 'H', noShow: true }] },
    ];
    const config: PointsConfig = { pointsByPlacement: [...LINEAR_POINTS], stages: [{ games: 2 }] };
    const live = pointsStandings(eight, [{ stage: 0, game: 0, lobbies: [lobby], results }], config);
    expect(live.at(-1)).toMatchObject({ entrantId: 'H', points: 1 });
    expect(live.at(-1)?.stats.placements).toEqual([8]);
  });

  it('runs a 64-entrant event through cuts to a final lobby', () => {
    const config: PointsConfig = {
      pointsByPlacement: [...LINEAR_POINTS],
      stages: [
        { games: 2, advance: 32 },
        { games: 2, advance: 16, carryOverPoints: false },
        { games: 2, advance: 8 },
        { games: 3 },
      ],
      seed: 11,
    };
    const { games, steps, standings } = run(makeEntrants(64), config, shuffledResult);

    expect(games).toHaveLength(9);
    expect(steps.map((s) => s.lobbies.length)).toEqual([8, 8, 4, 4, 2, 2, 1, 1, 1]);
    expect(steps.map((s) => s.isFinal)).toEqual([
      false,
      false,
      false,
      false,
      false,
      false,
      true,
      true,
      true,
    ]);
    expect(standings).toHaveLength(64);
    // Ranks never go backwards; only full ties share a rank.
    standings.forEach((s, i) => {
      expect(s.rank).toBeLessThanOrEqual(i + 1);
      if (i > 0) expect(s.rank).toBeGreaterThanOrEqual(standings[i - 1]?.rank as number);
    });
    const count = (stage: number | undefined) =>
      standings.filter((s) => s.eliminatedAfter === stage).length;
    expect([count(undefined), count(2), count(1), count(0)]).toEqual([8, 8, 16, 32]);
    // Finalists are ordered by points.
    const finalPoints = standings.slice(0, 8).map((s) => s.points as number);
    expect([...finalPoints].sort((a, b) => b - a)).toEqual(finalPoints);
    // Same inputs, same outcome.
    expect(run(makeEntrants(64), config, shuffledResult).standings).toEqual(standings);
  });

  it('resets points for a stage without carry-over', () => {
    const config: PointsConfig = {
      pointsByPlacement: [...LINEAR_POINTS],
      stages: [
        { games: 1, advance: 8 },
        { games: 1, carryOverPoints: false },
      ],
    };
    const { standings } = run(makeEntrants(16), config, shuffledResult);
    for (const s of standings.slice(0, 8)) {
      expect(s.points).toBe(LINEAR_POINTS[(s.stats.placements.at(-1) as number) - 1]);
    }
  });

  it('keeps lobbies with reseed none and re-deals them with snake', () => {
    const base = { pointsByPlacement: [...LINEAR_POINTS], seed: 3 };
    const kept = run(
      makeEntrants(16),
      { ...base, stages: [{ games: 2, reseed: 'none' }] },
      shuffledResult,
    );
    expect(kept.steps[1]?.lobbies).toEqual(kept.steps[0]?.lobbies);
    const dealt = run(
      makeEntrants(16),
      { ...base, stages: [{ games: 2, reseed: 'snake' }] },
      shuffledResult,
    );
    expect(dealt.steps[1]?.lobbies).not.toEqual(dealt.steps[0]?.lobbies);
  });

  it('gives live standings mid-event', () => {
    const config: PointsConfig = { pointsByPlacement: [...LINEAR_POINTS], stages: [{ games: 3 }] };
    const first = pointsNext(eight, [], config);
    if (first.kind !== 'game') throw new Error('expected a game');
    const games = [{ stage: 0, game: 0, lobbies: first.lobbies, results: [result(ids)] }];
    const live = pointsStandings(eight, games, config);
    expect(live[0]).toMatchObject({ entrantId: 'A', points: 8, rank: 1 });
  });

  it('defaults to 8 points for first down to 1 for eighth', () => {
    expect(defaultPoints()).toEqual([8, 7, 6, 5, 4, 3, 2, 1]);
    const first = pointsNext(eight, [], { stages: [{ games: 1 }] });
    if (first.kind !== 'game') throw new Error('expected a game');
    const games = [{ stage: 0, game: 0, lobbies: first.lobbies, results: [result(ids)] }];
    const standings = pointsStandings(eight, games, { stages: [{ games: 1 }] });
    expect(standings.map((s) => s.points)).toEqual([8, 7, 6, 5, 4, 3, 2, 1]);
  });

  it('never lets a lower placement earn more than the one above it', () => {
    expect(checkPointsTable([10, 8, 6, 4, 4, 2, 0, 0])).toEqual([]);
    expect(checkPointsTable([8, 7, 6, 5, 4, 5, 2, 1])).toEqual([
      '6th place (5) cannot get more points than 5th place (4).',
    ]);
    expect(checkPointsTable([1, 2, 3, 4, 5, 6, 7, 8])).toHaveLength(7);
    expect(checkPointsTable([8, 7, 6])).toEqual([
      'Points must list a number for each of the 8 placements.',
    ]);
    expect(() =>
      pointsNext(eight, [], {
        pointsByPlacement: [8, 7, 6, 5, 4, 5, 2, 1],
        stages: [{ games: 1 }],
      }),
    ).toThrow(/6th place \(5\) cannot get more points than 5th place \(4\)/);
  });

  it('rejects invalid configurations and out-of-order games', () => {
    const ok = { pointsByPlacement: [...LINEAR_POINTS] };
    expect(() =>
      pointsNext(eight, [], { ...ok, pointsByPlacement: [3, 2, 1], stages: [{ games: 1 }] }),
    ).toThrow(EngineError);
    expect(() => pointsNext(eight, [], { ...ok, stages: [] })).toThrow(EngineError);
    expect(() =>
      pointsNext(eight, [], { ...ok, stages: [{ games: 1, advance: 8 }, { games: 1 }] }),
    ).toThrow(/only 8/);
    expect(() => pointsNext(eight, [], { ...ok, stages: [{ games: 1, advance: 4 }] })).toThrow(
      /last stage/,
    );
    expect(() =>
      pointsNext(eight, [], { ...ok, stages: [{ games: 1 }], initialAssignment: 'random' }),
    ).toThrow(/seed/);
    expect(() =>
      pointsNext(eight, [], { ...ok, stages: [{ games: 1 }], tiebreakers: ['coin_flip' as never] }),
    ).toThrow(/Unknown tiebreaker/);
    const lobby = { index: 0, entrants: ids };
    expect(() =>
      pointsNext(eight, [{ stage: 0, game: 1, lobbies: [lobby], results: [result(ids)] }], {
        ...ok,
        stages: [{ games: 2 }],
      }),
    ).toThrow(/Expected Stage 1, game 1/);
  });
});
