import { describe, expect, it } from 'vitest';
import { EngineError } from '../errors.js';
import { makeEntrants, seedOf, seedOrderResult } from '../test-helpers.js';
import type { Entrant, Lobby } from '../types.js';
import {
  planTop4Cut,
  top4CutNext,
  top4CutStandings,
  type CompletedRound,
  type Top4CutConfig,
} from './top4-cut.js';

/** Plays every round with `play` until the competition completes. */
function run(entrants: Entrant[], config: Top4CutConfig = {}, play = seedOrderResult) {
  const rounds: CompletedRound[] = [];
  for (let guard = 0; guard < 20; guard++) {
    const step = top4CutNext(entrants, rounds, config);
    if (step.kind === 'complete') return { rounds, standings: step.standings };
    rounds.push({ lobbies: step.lobbies, results: step.lobbies.map((l) => play(l)) });
  }
  throw new Error('did not finish');
}

describe('planTop4Cut', () => {
  it('previews the field size of every round', () => {
    expect(planTop4Cut(64)).toEqual([64, 32, 16, 8]);
    expect(planTop4Cut(100)).toEqual([100, 52, 28, 16, 8]);
    expect(planTop4Cut(20)).toEqual([20, 12, 8]);
    expect(planTop4Cut(9)).toEqual([9, 8]);
    expect(planTop4Cut(8)).toEqual([8]);
  });

  it('rejects configurations that cannot work', () => {
    expect(() => planTop4Cut(64, { advancePerLobby: 8 })).toThrow(EngineError);
    expect(() => planTop4Cut(64, { finalSize: 9 })).toThrow(EngineError);
    expect(() => planTop4Cut(1)).toThrow(EngineError);
  });
});

describe('top4CutNext', () => {
  it('runs 64 entrants down to a final lobby of 8', () => {
    const { rounds, standings } = run(makeEntrants(64));

    expect(rounds.map((r) => r.lobbies.length)).toEqual([8, 4, 2, 1]);
    expect(standings).toHaveLength(64);
    // Finalists rank 1 to 8 by their final placement.
    expect(standings.slice(0, 8).map((s) => [s.entrantId, s.rank])).toEqual(
      Array.from({ length: 8 }, (_, i) => [`s${i + 1}`, i + 1]),
    );
    expect(standings.slice(0, 8).every((s) => s.eliminatedAfter === undefined)).toBe(true);
    // Everyone knocked out in the same round shares one band: 9-16, 17-32, 33-64.
    const band = (from: number, to: number) =>
      standings.filter((s) => s.rank === from && s.rankTo === to);
    expect(band(9, 16)).toHaveLength(8);
    expect(band(17, 32)).toHaveLength(16);
    expect(band(33, 64)).toHaveLength(32);
    expect(standings.slice(0, 8).every((s) => s.rankTo === undefined)).toBe(true);
    expect(standings.find((s) => s.entrantId === 's9')).toMatchObject({
      rank: 9,
      rankTo: 16,
      eliminatedAfter: 2,
    });
    // Earlier eliminations always rank lower.
    const after = standings.map((s) => s.eliminatedAfter ?? 99);
    expect([...after].sort((a, b) => b - a)).toEqual(after);
  });

  it('marks only the last round as the final', () => {
    const entrants = makeEntrants(16);
    const first = top4CutNext(entrants, []);
    expect(first).toMatchObject({ kind: 'round', round: 0, isFinal: false });
    const { rounds } = run(entrants);
    const last = top4CutNext(entrants, rounds.slice(0, 1));
    expect(last).toMatchObject({ kind: 'round', round: 1, isFinal: true });
  });

  it('advances the best registered entrants when fillers take seats', () => {
    // 20 entrants: lobbies of 7, 7 and 6, the rest of each lobby is fillers.
    const entrants = makeEntrants(20);
    const step = top4CutNext(entrants, []);
    if (step.kind !== 'round') throw new Error('expected a round');
    const results = step.lobbies.map((lobby) => {
      const ordered = [...lobby.entrants].sort((a, b) => seedOf(a) - seedOf(b));
      // Fillers take the top placements; registered entrants finish below them.
      const fillers = 8 - lobby.entrants.length;
      return {
        lobbyIndex: lobby.index,
        placements: ordered.map((entrantId, i) => ({ entrantId, placement: i + 1 + fillers })),
      };
    });
    const next = top4CutNext(entrants, [{ lobbies: step.lobbies, results }]);
    if (next.kind !== 'round') throw new Error('expected a round');
    const advanced = next.lobbies.flatMap((l) => l.entrants).map(seedOf);
    // The four best registered entrants of each lobby go through: seeds 1 to 12.
    expect(advanced.sort((a, b) => a - b)).toEqual(Array.from({ length: 12 }, (_, i) => i + 1));
  });

  it('never advances a no-show', () => {
    // 10 players: lobbies of 5. In lobby 1, two players do not show up and only 3 play.
    const entrants = makeEntrants(10);
    const step = top4CutNext(entrants, []);
    if (step.kind !== 'round') throw new Error('expected a round');
    const [first, second] = step.lobbies as [Lobby, Lobby];
    const noShows = first.entrants.slice(3);
    const results = [
      {
        lobbyIndex: 0,
        placements: [
          ...first.entrants.slice(0, 3).map((entrantId, i) => ({ entrantId, placement: i + 1 })),
          ...noShows.map((entrantId) => ({ entrantId, noShow: true })),
        ],
      },
      seedOrderResult(second),
    ];
    const next = top4CutNext(entrants, [{ lobbies: step.lobbies, results }]);
    if (next.kind !== 'round') throw new Error('expected a round');
    const advanced = next.lobbies.flatMap((l) => l.entrants);
    expect(advanced).toHaveLength(7);
    for (const id of noShows) expect(advanced).not.toContain(id);
  });

  it('is reproducible with random lobbies', () => {
    const config: Top4CutConfig = { assignment: 'random', seed: 7 };
    const a = run(makeEntrants(40), config);
    const b = run(makeEntrants(40), config);
    expect(a).toEqual(b);
    expect(a.standings[0]?.entrantId).toBe('s1');
  });

  it('rejects lobbies that do not match the remaining field', () => {
    const entrants = makeEntrants(16);
    const step = top4CutNext(entrants, []);
    if (step.kind !== 'round') throw new Error('expected a round');
    const broken = step.lobbies.map((l) => ({ ...l, entrants: l.entrants.slice(1) }));
    expect(() =>
      top4CutNext(entrants, [{ lobbies: broken, results: broken.map(seedOrderResult) }]),
    ).toThrow(EngineError);
  });

  it('rejects rounds played after the final', () => {
    const entrants = makeEntrants(8);
    const { rounds } = run(entrants);
    expect(() => top4CutNext(entrants, [...rounds, rounds[0] as CompletedRound])).toThrow(
      /after the final/,
    );
  });

  it('requires a seed for random lobbies', () => {
    expect(() => top4CutNext(makeEntrants(16), [], { assignment: 'random' })).toThrow(EngineError);
  });
});

describe('top4CutStandings', () => {
  it('ranks everyone still in as one band before any game', () => {
    const standings = top4CutStandings(makeEntrants(16), []);
    expect(standings).toHaveLength(16);
    expect(standings.every((s) => s.rank === 1 && s.rankTo === 16)).toBe(true);
    expect(standings.every((s) => s.eliminatedAfter === undefined)).toBe(true);
  });

  it('puts the eliminated below everyone still in while the competition runs', () => {
    const entrants = makeEntrants(16);
    const first = top4CutNext(entrants, []);
    if (first.kind !== 'round') throw new Error('expected a round');
    const rounds: CompletedRound[] = [
      { lobbies: first.lobbies, results: first.lobbies.map((l) => seedOrderResult(l)) },
    ];
    const standings = top4CutStandings(entrants, rounds);
    const stillIn = standings.filter((s) => s.eliminatedAfter === undefined);
    expect(stillIn).toHaveLength(8);
    expect(stillIn.every((s) => s.rank === 1 && s.rankTo === 8)).toBe(true);
    const out = standings.filter((s) => s.eliminatedAfter === 0);
    expect(out).toHaveLength(8);
    expect(out.every((s) => s.rank === 9 && s.rankTo === 16)).toBe(true);
    expect(standings.slice(0, 8)).toEqual(stillIn);
    expect(stillIn.every((s) => s.stats.games === 1)).toBe(true);
  });

  it('matches the final standings once the competition is complete', () => {
    const entrants = makeEntrants(20);
    const { rounds, standings } = run(entrants);
    expect(top4CutStandings(entrants, rounds)).toEqual(standings);
  });
});
