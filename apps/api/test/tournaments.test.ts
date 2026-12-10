import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import {
  type CreateTournamentRequest,
  type TournamentDetail,
  tournamentDetailSchema,
  manageResponseSchema,
  tournamentListResponseSchema,
} from '@tacticians-arena/contracts';
import { Client, seedUser, startApp, type Harness } from './harness';

const dbUrl = inject('testDatabaseUrl');

describe.skipIf(!dbUrl)('tournaments (database)', () => {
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

  let counter = 0;

  /** A verified, signed-in player with a confirmed Riot ID on EUW1 (or an unconfirmed one, or none). */
  async function player(
    name = `Player${++counter}`,
    opts: { riot?: boolean; confirmed?: boolean; platform?: string; admin?: boolean } = {},
  ) {
    const user = await seedUser(h.prisma, name, opts.admin ? ['PLAYER', 'ADMIN'] : ['PLAYER']);
    const c = new Client(h.baseUrl).useSession(user.token);
    if (opts.riot !== false) {
      const res = await c.call('PUT', '/me/riot-account', {
        gameName: name,
        tagLine: 'EUW',
        platform: opts.platform ?? 'EUW1',
      });
      expect(res.status).toBe(200);
      if (opts.confirmed !== false) await confirmRiotId(user.id);
    }
    return { c, id: user.id, name };
  }

  async function confirmRiotId(userId: string) {
    await h.prisma.riotAccount.update({
      where: { userId },
      data: { verifiedAt: new Date(), verificationMethod: 'ADMIN' },
    });
  }

  const admin = () => player('Admin', { admin: true });

  const top4: CreateTournamentRequest = {
    name: 'Friday Cup',
    description: 'Weekly event',
    platform: 'EUW1',
    startsAt: '2026-12-12T18:00:00.000Z',
    maxPlayers: 64,
    config: { format: 'TOP4_CUT', assignment: 'snake' },
  };

  async function create(a: Client, body: unknown = top4): Promise<string> {
    const res = await a.call('POST', '/tournaments', body);
    expect(res.status).toBe(201);
    return res.body.id;
  }

  async function view(c: Client, id: string): Promise<TournamentDetail> {
    const res = await c.call('GET', `/tournaments/${id}`);
    expect(res.status).toBe(200);
    return tournamentDetailSchema.parse(res.body);
  }

  /** Enters every lobby of the latest game with entrants placed in lobby order. */
  async function playLatest(a: Client, id: string) {
    const t = await view(a, id);
    const game = t.games.at(-1)!;
    for (const lobby of game.lobbies) {
      const res = await a.call(
        'PUT',
        `/tournaments/${id}/games/${game.sequence}/lobbies/${lobby.index}/result`,
        { placements: lobby.entrants.map((entrantId, i) => ({ entrantId, placement: i + 1 })) },
      );
      expect(res.status).toBe(200);
    }
  }

  it('lets only admins create tournaments, and hides drafts from players', async () => {
    const { c: a } = await admin();
    const { c: p } = await player();
    expect((await p.call('POST', '/tournaments', top4)).status).toBe(403);
    expect((await new Client(h.baseUrl).call('POST', '/tournaments', top4)).status).toBe(401);

    const id = await create(a);
    expect((await p.call('GET', `/tournaments/${id}`)).status).toBe(404);
    const list = tournamentListResponseSchema.parse((await p.call('GET', '/tournaments')).body);
    expect(list.tournaments).toHaveLength(0);

    expect((await a.call('POST', `/tournaments/${id}/publish`)).status).toBe(200);
    const anon = await view(new Client(h.baseUrl), id);
    expect(anon).toMatchObject({ status: 'REGISTRATION', name: 'Friday Cup' });
    expect(anon.viewer).toMatchObject({ signedIn: false, canManage: false });
    expect(anon.viewer.registerBlocker).toBe('Sign in to register.');
  });

  it('keeps fields an edit leaves out', async () => {
    const { c: a } = await admin();
    const id = await create(a);
    expect((await a.call('PATCH', `/tournaments/${id}`, { name: 'Renamed Cup' })).status).toBe(200);
    const t = await view(a, id);
    expect(t).toMatchObject({ name: 'Renamed Cup', description: 'Weekly event', maxPlayers: 64 });
  });

  it('shows a Riot ID as confirmed once the player confirms it after registering', async () => {
    const { c: a } = await admin();
    const id = await create(a, { ...top4, requireConfirmedRiotId: false });
    await a.call('POST', `/tournaments/${id}/publish`);
    const p = await player('Later', { confirmed: false });
    await p.c.call('POST', `/tournaments/${id}/registration`);
    expect((await view(a, id)).entrants[0]!.riotVerified).toBe(false);
    await confirmRiotId(p.id);
    expect((await view(a, id)).entrants[0]!.riotVerified).toBe(true);
  });

  it('does not log a result saved again unchanged', async () => {
    const { c: a } = await admin();
    const id = await create(a);
    await a.call('POST', `/tournaments/${id}/publish`);
    for (let i = 0; i < 12; i++) {
      const p = await player(`Same${i + 1}`);
      await p.c.call('POST', `/tournaments/${id}/registration`);
    }
    await a.call('POST', `/tournaments/${id}/start`);
    const lobby = (await view(a, id)).games[0]!.lobbies[0]!;
    const body = {
      placements: lobby.entrants.map((entrantId, i) => ({ entrantId, placement: i + 1 })),
    };
    const path = `/tournaments/${id}/games/0/lobbies/0/result`;
    expect((await a.call('PUT', path, body)).status).toBe(200);
    expect((await a.call('PUT', path, body)).status).toBe(200);
    const log = await a.call('GET', `/tournaments/${id}/audit-log`);
    const actions = log.body.entries.map((e: { action: string }) => e.action);
    expect(actions.filter((x: string) => x.startsWith('result.'))).toEqual(['result.entered']);
  });

  it('validates the points table and stages', async () => {
    const { c: a } = await admin();
    const res = await a.call('POST', '/tournaments', {
      ...top4,
      config: {
        format: 'POINTS',
        pointsByPlacement: [8, 7, 9, 5, 4, 3, 2, 1],
        stages: [{ games: 2 }, { games: 1, advance: 8 }],
      },
    });
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.fieldErrors)).toEqual(
      expect.arrayContaining([
        'config.pointsByPlacement.2',
        'config.stages.0.advance',
        'config.stages.1.advance',
      ]),
    );
  });

  it('registers players who have a Riot ID on the right server', async () => {
    const { c: a } = await admin();
    const id = await create(a, { ...top4, maxPlayers: 2 });
    await a.call('POST', `/tournaments/${id}/publish`);

    const { c: noRiot } = await player('NoRiot', { riot: false });
    let res = await noRiot.call('POST', `/tournaments/${id}/registration`);
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/Riot ID/);

    const { c: na } = await player('Yankee', { platform: 'NA1' });
    expect((await na.call('POST', `/tournaments/${id}/registration`)).status).toBe(409);

    // Events require a confirmed Riot ID unless the admin turns that off.
    const { c: unconfirmed } = await player('Unsure', { confirmed: false });
    res = await unconfirmed.call('POST', `/tournaments/${id}/registration`);
    expect(res.status).toBe(409);
    expect(res.body.message).toBe('Confirm your Riot ID on your profile to register.');
    expect((await view(a, id)).requireConfirmedRiotId).toBe(true);

    const { c: one } = await player('One');
    const { c: two } = await player('Two');
    const { c: three } = await player('Three');
    expect((await one.call('POST', `/tournaments/${id}/registration`)).status).toBe(200);
    // Registering twice is harmless.
    expect((await one.call('POST', `/tournaments/${id}/registration`)).status).toBe(200);
    expect((await two.call('POST', `/tournaments/${id}/registration`)).status).toBe(200);
    res = await three.call('POST', `/tournaments/${id}/registration`);
    expect(res.status).toBe(409);
    expect(res.body.message).toBe('The tournament is full.');

    const t = await view(one, id);
    expect(t.entrants.map((e) => [e.username, e.riotId, e.seed])).toEqual([
      ['One', 'One#EUW', 1],
      ['Two', 'Two#EUW', 2],
    ]);
    expect(t.viewer.registration).toMatchObject({ checkedIn: false });

    expect((await two.call('DELETE', `/tournaments/${id}/registration`)).status).toBe(200);
    expect((await three.call('POST', `/tournaments/${id}/registration`)).status).toBe(200);

    // With the requirement off, an unconfirmed Riot ID can register.
    expect(
      (
        await a.call('PATCH', `/tournaments/${id}`, {
          requireConfirmedRiotId: false,
          maxPlayers: 3,
        })
      ).status,
    ).toBe(200);
    expect((await unconfirmed.call('POST', `/tournaments/${id}/registration`)).status).toBe(200);
    expect((await view(a, id)).requireConfirmedRiotId).toBe(false);
  });

  it('runs a Top 4 cut from check-in to final standings, with an audit trail', async () => {
    const { c: a } = await admin();
    const id = await create(a);
    await a.call('POST', `/tournaments/${id}/publish`);
    const players = [];
    for (let i = 0; i < 12; i++) {
      const p = await player(`Cut${i + 1}`);
      expect((await p.c.call('POST', `/tournaments/${id}/registration`)).status).toBe(200);
      players.push(p);
    }
    // Check-in before it opens is refused.
    expect((await players[0]!.c.call('POST', `/tournaments/${id}/check-in`)).status).toBe(409);
    expect((await a.call('POST', `/tournaments/${id}/open-check-in`)).status).toBe(200);
    // Ten players check in; the last two do not and will not play.
    for (const p of players.slice(0, 10)) {
      expect((await p.c.call('POST', `/tournaments/${id}/check-in`)).status).toBe(200);
    }
    expect((await players[0]!.c.call('POST', `/tournaments/${id}/start`)).status).toBe(403);
    expect((await a.call('POST', `/tournaments/${id}/start`)).status).toBe(200);

    let t = await view(a, id);
    expect(t.status).toBe('LIVE');
    expect(t.entrants.filter((e) => e.playing)).toHaveLength(10);
    expect(t.games).toHaveLength(1);
    expect(t.games[0]!.lobbies.map((l) => l.entrants.length)).toEqual([5, 5]);
    // Everyone still in shares the top band.
    expect(t.standings.every((s) => s.rank === 1 && s.rankTo === 10)).toBe(true);

    // A late withdrawal is refused once live.
    expect((await players[0]!.c.call('DELETE', `/tournaments/${id}/registration`)).status).toBe(
      409,
    );

    // A broken result is refused with usernames in the message.
    const lobby = t.games[0]!.lobbies[0]!;
    const bad = await a.call('PUT', `/tournaments/${id}/games/0/lobbies/0/result`, {
      placements: lobby.entrants.map((entrantId) => ({ entrantId, placement: 1 })),
    });
    expect(bad.status).toBe(400);
    expect(bad.body.message).toMatch(/Placement 1 is used more than once/);

    // Round 1: a filler wins lobby 0 (gap at 1), and one player is a no-show.
    const [first, ...rest] = lobby.entrants;
    const res = await a.call('PUT', `/tournaments/${id}/games/0/lobbies/0/result`, {
      placements: [
        { entrantId: first, noShow: true },
        ...rest.map((entrantId, i) => ({ entrantId, placement: i + 2 })),
      ],
    });
    expect(res.status).toBe(200);
    t = await view(a, id);
    expect(t.games).toHaveLength(1);
    expect(t.games[0]!.lobbies[0]!.result!.counted[first!]).toBe(5);
    expect(t.games[0]!.lobbies[0]!.result!.counted[rest[0]!]).toBe(1);

    // Correcting the same lobby is allowed and audited.
    await a.call('PUT', `/tournaments/${id}/games/0/lobbies/0/result`, {
      placements: [
        { entrantId: first, noShow: true },
        ...rest.map((entrantId, i) => ({ entrantId, placement: i + 1 })),
      ],
    });
    const second = t.games[0]!.lobbies[1]!;
    await a.call('PUT', `/tournaments/${id}/games/0/lobbies/1/result`, {
      placements: second.entrants.map((entrantId, i) => ({ entrantId, placement: i + 1 })),
    });

    t = await view(a, id);
    expect(t.games).toHaveLength(2);
    expect(t.games[1]!.isFinal).toBe(true);
    expect(t.games[1]!.lobbies[0]!.entrants).toHaveLength(8);
    expect(t.games[1]!.lobbies[0]!.entrants).not.toContain(first);
    // Round 1 is locked now that the final was formed from it.
    expect(t.games[0]!.editable).toBe(false);
    const locked = await a.call('PUT', `/tournaments/${id}/games/0/lobbies/0/result`, {
      placements: lobby.entrants.map((entrantId, i) => ({ entrantId, placement: i + 1 })),
    });
    expect(locked.status).toBe(409);

    await playLatest(a, id);
    t = await view(a, id);
    expect(t.status).toBe('COMPLETED');
    expect(t.standings.slice(0, 8).map((s) => s.rank)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(t.standings.slice(8).every((s) => s.rank === 9 && s.rankTo === 10)).toBe(true);

    const log = await a.call('GET', `/tournaments/${id}/audit-log`);
    const actions = log.body.entries.map((e: { action: string }) => e.action);
    expect(actions).toContain('result.corrected');
    expect(actions.filter((x: string) => x === 'result.entered')).toHaveLength(3);
    expect(actions).toContain('tournament.completed');
    const corrected = log.body.entries.find(
      (e: { action: string }) => e.action === 'result.corrected',
    );
    expect(corrected.actor).toBe('Admin');
    expect(corrected.data.before).toHaveLength(5);
  });

  it('runs a points tournament and keeps standings derived from results', async () => {
    const { c: a } = await admin();
    const id = await create(a, {
      ...top4,
      name: 'Points Night',
      config: {
        format: 'POINTS',
        pointsByPlacement: [8, 7, 6, 5, 4, 3, 2, 1],
        stages: [{ games: 2, advance: 8 }, { games: 1 }],
      },
    });
    await a.call('POST', `/tournaments/${id}/publish`);
    for (let i = 0; i < 16; i++) {
      const p = await player(`Pts${i + 1}`);
      await p.c.call('POST', `/tournaments/${id}/registration`);
    }
    // Start straight from registration: everyone registered plays.
    expect((await a.call('POST', `/tournaments/${id}/start`)).status).toBe(200);
    await playLatest(a, id);
    let t = await view(a, id);
    expect(t.games).toHaveLength(2);
    expect(t.standings[0]!.points).toBe(8);
    await playLatest(a, id);
    t = await view(a, id);
    expect(t.games).toHaveLength(3);
    expect(t.games[2]!.isFinal).toBe(true);
    expect(t.standings.filter((s) => s.eliminatedAfter === 0)).toHaveLength(8);
    await playLatest(a, id);
    t = await view(a, id);
    expect(t.status).toBe('COMPLETED');
    expect(t.standings).toHaveLength(16);
    expect(t.standings[0]!.games).toBe(3);
  });

  it('explains when the format does not fit the players', async () => {
    const { c: a } = await admin();
    const id = await create(a, {
      ...top4,
      config: {
        format: 'POINTS',
        pointsByPlacement: [8, 7, 6, 5, 4, 3, 2, 1],
        stages: [{ games: 1, advance: 8 }, { games: 1 }],
      },
    });
    await a.call('POST', `/tournaments/${id}/publish`);
    for (let i = 0; i < 4; i++) {
      const p = await player(`Few${i + 1}`);
      await p.c.call('POST', `/tournaments/${id}/registration`);
    }
    const t = await view(a, id);
    expect(t.startProblem).toMatch(/cuts to 8, but only 4 entrants/);
    const res = await a.call('POST', `/tournaments/${id}/start`);
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('format_problem');
  });

  it('keeps played results when a player deletes their account', async () => {
    const { c: a } = await admin();
    const id = await create(a);
    await a.call('POST', `/tournaments/${id}/publish`);
    const ps = [];
    for (let i = 0; i < 3; i++) {
      const p = await player(`Del${i + 1}`);
      await p.c.call('POST', `/tournaments/${id}/registration`);
      ps.push(p);
    }
    await a.call('POST', `/tournaments/${id}/start`);
    expect((await ps[0]!.c.call('DELETE', '/me', {})).status).toBe(200);
    const t = await view(a, id);
    expect(t.entrants.map((e) => e.username)).toContain('Deleted player');
    expect(t.entrants.map((e) => e.username)).not.toContain('Del1');
  });

  it('gives admins an overview with progress and the next step', async () => {
    const { c: a } = await admin();
    const { c: p } = await player();
    expect((await p.call('GET', '/tournaments/manage')).status).toBe(403);
    const draft = await create(a, { ...top4, name: 'Draft Cup' });
    const live = await create(a, { ...top4, name: 'Live Cup' });
    await a.call('POST', `/tournaments/${live}/publish`);
    for (let i = 0; i < 10; i++) {
      const q = await player(`Over${i + 1}`);
      await q.c.call('POST', `/tournaments/${live}/registration`);
    }
    await a.call('POST', `/tournaments/${live}/start`);
    const res = await a.call('GET', '/tournaments/manage');
    expect(res.status).toBe(200);
    const body = manageResponseSchema.parse(res.body);
    const byId = new Map(body.tournaments.map((t) => [t.id, t]));
    expect(byId.get(draft)).toMatchObject({ nextAction: 'publish', currentGame: null });
    expect(byId.get(live)).toMatchObject({
      nextAction: 'results',
      gamesPlayed: 0,
      currentGame: { sequence: 0, lobbiesReported: 0, lobbiesTotal: 2, isFinal: false },
    });
  });
});
