import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import {
  type CreateTournamentRequest,
  type RiotPlatform,
  type TournamentDetail,
  tournamentDetailSchema,
} from '@tacticians-arena/contracts';
import { RiotResultImporter } from '../src/tournaments/riot-import.service';
import { Client, seedUser, startApp, type Harness } from './harness';

const dbUrl = inject('testDatabaseUrl');

/**
 * A North America night: 32 NA1 players with NA tag lines, an NA1 event in
 * each format, and every lobby's result imported from Riot (NA1_ match ids,
 * served by the americas cluster).
 */
describe.skipIf(!dbUrl)('NA1 events (database)', () => {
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

  async function ok(res: Promise<{ status: number; body: any }>) {
    const r = await res;
    expect(r.status, JSON.stringify(r.body)).toBeLessThan(300);
    return r.body;
  }

  async function view(c: Client, id: string): Promise<TournamentDetail> {
    return tournamentDetailSchema.parse((await ok(c.call('GET', `/tournaments/${id}`))) as unknown);
  }

  async function event(a: Client, platform: RiotPlatform, config = top4) {
    const { id } = await ok(
      a.call('POST', '/tournaments', {
        name: `${platform} Night`,
        platform,
        // 8 pm Eastern.
        startsAt: '2026-12-13T01:00:00.000Z',
        maxPlayers: 64,
        config,
      }),
    );
    await ok(a.call('POST', `/tournaments/${id}/publish`));
    return id as string;
  }

  /** A signed-in player with a confirmed Riot ID on the given server. */
  async function player(name: string, tagLine: string, platform: RiotPlatform) {
    const u = await seedUser(h.prisma, name);
    const c = new Client(h.baseUrl).useSession(u.token);
    await ok(c.call('PUT', '/me/riot-account', { gameName: name, tagLine, platform }));
    h.riot.addPlayer(name, tagLine, `puuid-${name}`, platform, 0);
    await h.prisma.riotAccount.update({
      where: { userId: u.id },
      data: { verifiedAt: new Date(), verificationMethod: 'ADMIN', puuid: `puuid-${name}` },
    });
    return c;
  }

  async function admin() {
    const u = await seedUser(h.prisma, 'Host', ['PLAYER', 'ADMIN']);
    return new Client(h.baseUrl).useSession(u.token);
  }

  for (const [label, config] of [
    ['Top 4 cut', top4],
    ['points', points],
  ] as const) {
    it(`runs a 32-player NA1 ${label} event on Riot imports alone`, async () => {
      const a = await admin();
      const id = await event(a, 'NA1', config);
      const tags = ['NA1', 'na1', '0001', 'USA', 'kiwi'];
      for (let i = 1; i <= 32; i++) {
        const c = await player(`Na${String(i).padStart(2, '0')}`, tags[i % tags.length]!, 'NA1');
        await ok(c.call('POST', `/tournaments/${id}/registration`));
      }
      await ok(a.call('POST', `/tournaments/${id}/start`));

      const importer = h.get<RiotResultImporter>(RiotResultImporter);
      let matchNo = 5_000_000_000;
      for (let round = 0; ; round++) {
        expect(round, 'event should finish').toBeLessThan(40);
        const t = await view(a, id);
        if (t.status === 'COMPLETED') break;
        for (const lobby of t.games.at(-1)!.lobbies) {
          const puuids = lobby.entrants.map(
            (e) => `puuid-${t.entrants.find((x) => x.id === e)!.username}`,
          );
          const order = [
            ...puuids.slice(round % puuids.length),
            ...puuids.slice(0, round % puuids.length),
          ];
          const fillers = Array.from({ length: 8 - order.length }, (_, i) => `filler-${i}`);
          h.riot.addMatch({
            matchId: `NA1_${(matchNo += 1)}`,
            startedAt: Date.now() + 60_000,
            gameType: 'standard',
            participants: [...order, ...fillers].map((puuid, i) => ({ puuid, placement: i + 1 })),
          });
        }
        await importer.sweep(0);
        const after = await view(a, id);
        const game = after.games.find((g) => g.sequence === t.games.at(-1)!.sequence)!;
        for (const lobby of game.lobbies) {
          expect(lobby.result?.source).toBe('RIOT_API');
          expect(lobby.result?.riotMatchId).toMatch(/^NA1_/);
        }
      }

      const done = await view(a, id);
      expect(done.status).toBe('COMPLETED');
      expect(done.standings).toHaveLength(32);
      expect(done.entrants.every((e) => e.riotVerified)).toBe(true);
    });
  }

  it('keeps NA1 and EUW1 players to their own server, with a clear reason', async () => {
    const a = await admin();
    const na = await event(a, 'NA1');
    const euw = await event(a, 'EUW1');
    const naPlayer = await player('Yankee', 'NA1', 'NA1');
    const euPlayer = await player('Euro', 'EUW', 'EUW1');

    const blocked = await naPlayer.call('POST', `/tournaments/${euw}/registration`);
    expect(blocked.status).toBe(409);
    expect(blocked.body.message).toBe('This tournament is played on EUW1; your Riot ID is on NA1.');
    expect((await view(euPlayer, na)).viewer.registerBlocker).toBe(
      'This tournament is played on NA1; your Riot ID is on EUW1.',
    );
    expect((await euPlayer.call('POST', `/tournaments/${na}/registration`)).status).toBe(409);
    await ok(naPlayer.call('POST', `/tournaments/${na}/registration`));
    // 8 pm Eastern, stored and served in UTC.
    expect((await view(naPlayer, na)).startsAt).toBe('2026-12-13T01:00:00.000Z');
  });

  it('keeps the time zone the start was entered in, Sofia by default', async () => {
    const a = await admin();
    const sofia = await event(a, 'EUW1');
    expect((await view(a, sofia)).timeZone).toBe('Europe/Sofia');
    const base = { name: 'NA Night', platform: 'NA1', maxPlayers: 64, config: top4 };
    const { id } = await ok(
      a.call('POST', '/tournaments', {
        ...base,
        startsAt: '2027-01-17T01:00:00.000Z',
        timeZone: 'America/New_York',
      }),
    );
    const t = await view(a, id);
    expect([t.startsAt, t.timeZone]).toEqual(['2027-01-17T01:00:00.000Z', 'America/New_York']);
    await ok(a.call('PATCH', `/tournaments/${id}`, { timeZone: 'Europe/Sofia' }));
    expect((await view(a, id)).timeZone).toBe('Europe/Sofia');
    const bad = await a.call('POST', '/tournaments', {
      ...base,
      startsAt: '2027-01-17T01:00:00.000Z',
      timeZone: 'Mars/Olympus',
    });
    expect(bad.status).toBe(400);
    expect(bad.body.fieldErrors.timeZone).toEqual(['Pick a time zone.']);
  });

  it('does not take an EUW match for an NA1 lobby', async () => {
    const a = await admin();
    const id = await event(a, 'NA1');
    for (let i = 1; i <= 8; i++) {
      const c = await player(`Na${i}`, 'NA1', 'NA1');
      await ok(c.call('POST', `/tournaments/${id}/registration`));
    }
    await ok(a.call('POST', `/tournaments/${id}/start`));
    const t = await view(a, id);
    const lobby = t.games[0]!.lobbies[0]!;
    h.riot.addMatch({
      matchId: 'EUW1_7000000001',
      startedAt: Date.now() + 60_000,
      gameType: 'standard',
      participants: lobby.entrants.map((e, i) => ({
        puuid: `puuid-${t.entrants.find((x) => x.id === e)!.username}`,
        placement: i + 1,
      })),
    });
    const res = await a.call('POST', `/tournaments/${id}/games/0/lobbies/0/import`);
    expect(res.body.imported).toBe(false);
  });
});
