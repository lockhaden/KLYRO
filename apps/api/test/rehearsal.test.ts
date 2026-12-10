import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import {
  type CreateTournamentRequest,
  type PlacementInput,
  type TournamentDetail,
  auditLogResponseSchema,
  tournamentDetailSchema,
  utcToZonedTime,
} from '@tacticians-arena/contracts';
import { BETA_SEED_PASSWORD, seedBeta } from '../src/seed/beta-seed';
import { Client, seedUser, startApp, type Harness } from './harness';

const dbUrl = inject('testDatabaseUrl');

/**
 * Beta rehearsal: whole events run through the API the way an event night
 * goes. Players sign up, register and check in; every lobby of every round
 * is entered by hand, with a filler seat and a no-show; the event runs to the
 * end and the standings are checked for completeness and consistency.
 */
describe.skipIf(!dbUrl)('event rehearsal (database)', () => {
  let h: Harness;
  beforeAll(async () => {
    h = await startApp(dbUrl!);
  });
  afterAll(async () => {
    await h?.close();
  });
  beforeEach(async () => {
    await h.reset();
  });

  const top4: CreateTournamentRequest['config'] = { format: 'TOP4_CUT', assignment: 'snake' };
  const points: CreateTournamentRequest['config'] = {
    format: 'POINTS',
    pointsByPlacement: [8, 7, 6, 5, 4, 3, 2, 1],
    stages: [
      { games: 3, advance: 16, carryOverPoints: true, reseed: 'snake' },
      { games: 2, carryOverPoints: true, reseed: 'snake' },
    ],
    initialAssignment: 'snake',
    finalTiebreak: 'shared',
  };

  /** Confirmed players with Riot IDs, made straight in the database. */
  async function players(count: number): Promise<Client[]> {
    const out: Client[] = [];
    for (let i = 1; i <= count; i++) {
      const name = `Beta${String(i).padStart(2, '0')}`;
      const u = await seedUser(h.prisma, name);
      await h.prisma.riotAccount.create({
        data: {
          userId: u.id,
          gameName: name,
          tagLine: 'EUW',
          riotIdNormalized: `${name.toLowerCase()}#euw`,
          platform: 'EUW1',
          verifiedAt: new Date(),
          verificationMethod: 'ADMIN',
        },
      });
      out.push(new Client(h.baseUrl).useSession(u.token));
    }
    return out;
  }

  async function view(c: Client, id: string): Promise<TournamentDetail> {
    const res = await c.call('GET', `/tournaments/${id}`);
    expect(res.status).toBe(200);
    return tournamentDetailSchema.parse(res.body);
  }

  async function ok(res: Promise<{ status: number; body: any }>) {
    const r = await res;
    expect(r.status, JSON.stringify(r.body)).toBeLessThan(300);
    return r.body;
  }

  /**
   * Placements for one lobby: players rotated so different people win each
   * game. In the very first lobby the last player is a no-show and a filler
   * takes 3rd. Lobbies short of 8 players leave seats to fillers too.
   */
  function placementsFor(entrants: string[], sequence: number, lobbyIndex: number) {
    const shift = (sequence * 3 + lobbyIndex) % entrants.length;
    const order = [...entrants.slice(shift), ...entrants.slice(0, shift)];
    const out: PlacementInput[] = [];
    let seats = [1, 2, 3, 4, 5, 6, 7, 8];
    if (sequence === 0 && lobbyIndex === 0) {
      out.push({ entrantId: order.pop()!, noShow: true });
      seats = seats.filter((s) => s !== 3);
    }
    // Fillers take every other free seat from 2nd down, so players place around them.
    const fillers = new Set(
      seats.filter((_, i) => i % 2 === 1).slice(0, seats.length - order.length),
    );
    const places = seats.filter((s) => !fillers.has(s));
    order.forEach((entrantId, i) => out.push({ entrantId, placement: places[i]! }));
    return out;
  }

  async function rehearse(
    config: CreateTournamentRequest['config'],
    registered: number,
    checkingIn: number,
  ) {
    const adminUser = await seedUser(h.prisma, 'Host', ['PLAYER', 'ADMIN']);
    const a = new Client(h.baseUrl).useSession(adminUser.token);
    const { id } = await ok(
      a.call('POST', '/tournaments', {
        name: `Rehearsal ${config.format} ${registered}`,
        platform: 'EUW1',
        startsAt: '2026-12-12T18:00:00.000Z',
        maxPlayers: 64,
        config,
      }),
    );
    await ok(a.call('POST', `/tournaments/${id}/publish`));
    const field = await players(registered);
    for (const p of field) await ok(p.call('POST', `/tournaments/${id}/registration`));
    await ok(a.call('POST', `/tournaments/${id}/open-check-in`));
    for (const p of field.slice(0, checkingIn))
      await ok(p.call('POST', `/tournaments/${id}/check-in`));
    await ok(a.call('POST', `/tournaments/${id}/start`));

    let lobbiesEntered = 0;
    for (let round = 0; ; round++) {
      expect(round, 'event should finish').toBeLessThan(40);
      const t = await view(a, id);
      if (t.status === 'COMPLETED') break;
      expect(t.status).toBe('LIVE');
      const game = t.games.at(-1)!;
      for (const lobby of game.lobbies) {
        expect(lobby.result).toBeNull();
        await ok(
          a.call('PUT', `/tournaments/${id}/games/${game.sequence}/lobbies/${lobby.index}/result`, {
            placements: placementsFor(lobby.entrants, game.sequence, lobby.index),
          }),
        );
        lobbiesEntered += 1;
      }
    }

    const t = await view(a, id);
    checkConsistent(t, checkingIn);
    const log = auditLogResponseSchema.parse(
      (await a.call('GET', `/tournaments/${id}/audit-log`)).body,
    );
    const actions = log.entries.map((e) => e.action);
    expect(actions.filter((x) => x === 'result.entered')).toHaveLength(lobbiesEntered);
    expect(actions.filter((x) => x === 'tournament.completed')).toHaveLength(1);
    return t;
  }

  /** Standings cover every player once, in rank order, and agree with the games. */
  function checkConsistent(t: TournamentDetail, playing: number) {
    expect(t.status).toBe('COMPLETED');
    expect(t.completedAt).not.toBeNull();
    const players = t.entrants.filter((e) => e.playing);
    expect(players).toHaveLength(playing);
    expect(t.entrants.filter((e) => !e.playing).every((e) => !e.checkedIn)).toBe(true);

    expect(t.standings).toHaveLength(playing);
    expect(new Set(t.standings.map((s) => s.entrantId))).toEqual(new Set(players.map((p) => p.id)));
    expect(t.standings[0]!.rank).toBe(1);
    t.standings.forEach((s, i) => {
      expect(s.rank).toBeGreaterThanOrEqual(1);
      expect(s.rank).toBeLessThanOrEqual(i + 1);
      if (i > 0) expect(s.rank).toBeGreaterThanOrEqual(t.standings[i - 1]!.rank);
      expect(s.placements).toHaveLength(s.games);
    });

    // Every game is complete, and each player's game count matches the lobbies they sat in.
    const sat = new Map<string, number[]>();
    for (const g of t.games) {
      expect(g.complete).toBe(true);
      for (const l of g.lobbies) {
        expect(l.result).not.toBeNull();
        expect(Object.keys(l.result!.counted).sort()).toEqual([...l.entrants].sort());
        for (const e of l.entrants) sat.set(e, [...(sat.get(e) ?? []), l.result!.counted[e]!]);
      }
    }
    for (const s of t.standings) {
      // Standings show placements as counted in the lobbies, game by game.
      expect(s.placements).toEqual(sat.get(s.entrantId));
      expect(s.firstPlaces).toBe(s.placements.filter((p) => p === 1).length);
      expect(s.topFours).toBe(s.placements.filter((p) => p <= 4).length);
      if (t.config.format === 'POINTS') {
        // Every stage carries points over, so points are the sum over all games.
        const table = t.config.pointsByPlacement;
        expect(s.points).toBe(s.placements.reduce((sum, p) => sum + table[p - 1]!, 0));
      }
    }

    const final = t.games.at(-1)!;
    if (t.config.format === 'TOP4_CUT') {
      // The final lobby decides the top 8: its winner is the champion.
      expect(final.isFinal).toBe(true);
      expect(final.lobbies).toHaveLength(1);
      const counted = final.lobbies[0]!.result!.counted;
      const champion = Object.entries(counted).find(([, place]) => place === 1)![0];
      expect(t.standings[0]!.entrantId).toBe(champion);
      expect(
        t.standings
          .slice(0, 8)
          .map((s) => s.entrantId)
          .sort(),
      ).toEqual([...final.lobbies[0]!.entrants].sort());
    } else {
      // Points carry over: more points never ranks lower among those who reached the same stage.
      for (let i = 1; i < t.standings.length; i++) {
        const [above, below] = [t.standings[i - 1]!, t.standings[i]!];
        if (above.eliminatedAfter === below.eliminatedAfter) {
          expect(above.points!).toBeGreaterThanOrEqual(below.points!);
        }
      }
    }
  }

  it('runs a 64-player Top 4 cut to the end', async () => {
    const t = await rehearse(top4, 64, 64);
    expect(t.games[0]!.lobbies).toHaveLength(8);
  });

  it('runs a 64-player Points event with a cut to the end', async () => {
    const t = await rehearse(points, 64, 64);
    expect(t.games).toHaveLength(5);
    expect(t.games[3]!.lobbies).toHaveLength(2);
  });

  it('runs a 37-player Top 4 cut, with one registered player missing check-in', async () => {
    await rehearse(top4, 38, 37);
  });

  it('runs a 37-player Points event with a cut', async () => {
    await rehearse(points, 38, 37);
  });
});

describe.skipIf(!dbUrl)('pnpm seed:beta (database)', () => {
  let h: Harness;
  beforeAll(async () => {
    h = await startApp(dbUrl!);
    await h.reset();
  });
  afterAll(async () => {
    await h?.close();
  });

  it('creates signed-in-able players and an event they can check in to, once', async () => {
    const first = await seedBeta(h.prisma, 12);
    const again = await seedBeta(h.prisma, 12);
    expect(again.tournamentId).toBe(first.tournamentId);
    expect(await h.prisma.user.count()).toBe(13);

    const c = new Client(h.baseUrl);
    const login = await c.call('POST', '/auth/login', {
      email: 'beta01@beta.test',
      password: BETA_SEED_PASSWORD,
    });
    expect(login.status).toBe(200);
    const t = tournamentDetailSchema.parse(
      (await c.call('GET', `/tournaments/${first.tournamentId}`)).body,
    );
    expect(t.status).toBe('REGISTRATION');
    expect(utcToZonedTime(t.startsAt, 'Europe/Sofia').slice(11)).toBe('19:00');
    expect(t.entrants).toHaveLength(12);
    expect(t.entrants.every((e) => e.riotVerified)).toBe(true);
    expect(t.viewer.registration).not.toBeNull();
  });
});
