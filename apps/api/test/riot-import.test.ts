import { afterAll, beforeAll, beforeEach, describe, expect, inject, it, vi } from 'vitest';
import { type TournamentDetail, tournamentDetailSchema } from '@tacticians-arena/contracts';
import type { PrismaClient } from '@tacticians-arena/db';
import { PRISMA } from '../src/prisma/prisma.module';
import { RiotResultImporter } from '../src/tournaments/riot-import.service';
import { Client, seedUser, startApp, type Harness } from './harness';

const dbUrl = inject('testDatabaseUrl');

describe.skipIf(!dbUrl)('importing lobby results from Riot (database)', () => {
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

  /** An admin, and a started 12-player Top 4 cut whose players all exist at Riot. */
  async function liveEvent() {
    const adminUser = await seedUser(h.prisma, 'Admin', ['PLAYER', 'ADMIN']);
    const a = new Client(h.baseUrl).useSession(adminUser.token);
    const res = await a.call('POST', '/tournaments', {
      name: 'Riot Cup',
      platform: 'EUW1',
      startsAt: '2026-12-12T18:00:00.000Z',
      maxPlayers: 64,
      config: { format: 'TOP4_CUT', assignment: 'snake' },
    });
    const id: string = res.body.id;
    await a.call('POST', `/tournaments/${id}/publish`);
    for (let i = 1; i <= 12; i++) {
      const name = `Riot${i}`;
      const u = await seedUser(h.prisma, name, ['PLAYER']);
      const c = new Client(h.baseUrl).useSession(u.token);
      await c.call('PUT', '/me/riot-account', { gameName: name, tagLine: 'EUW', platform: 'EUW1' });
      await h.prisma.riotAccount.update({
        where: { userId: u.id },
        data: { verifiedAt: new Date(), verificationMethod: 'ADMIN', puuid: `puuid-${name}` },
      });
      h.riot.addPlayer(name, 'EUW', `puuid-${name}`, 'EUW1', 0);
      expect((await c.call('POST', `/tournaments/${id}/registration`)).status).toBe(200);
    }
    expect((await a.call('POST', `/tournaments/${id}/start`)).status).toBe(200);
    return { a, id };
  }

  /** Fills the open seats with filler players taking the placements left. */
  function full(participants: Array<{ puuid: string; placement: number }>) {
    const taken = new Set(participants.map((p) => p.placement));
    const rest = [1, 2, 3, 4, 5, 6, 7, 8].filter((n) => !taken.has(n));
    return [...participants, ...rest.map((placement, i) => ({ puuid: `filler-${i}`, placement }))];
  }

  async function view(c: Client, id: string): Promise<TournamentDetail> {
    return tournamentDetailSchema.parse((await c.call('GET', `/tournaments/${id}`)).body);
  }

  /** Riot puuids of a lobby's players, in lobby order. */
  function puuidsOf(t: TournamentDetail, entrants: string[]) {
    return entrants.map((e) => `puuid-${t.entrants.find((x) => x.id === e)!.username}`);
  }

  it('imports placements from the lobby’s Riot match, skipping fillers and marking no-shows', async () => {
    const { a, id } = await liveEvent();
    let t = await view(a, id);
    expect(t.riotImport).toBe(true);
    // Each lobby is hosted by its best-seeded player.
    for (const l of t.games[0]!.lobbies) {
      const seeds = l.entrants.map((e) => t.entrants.find((x) => x.id === e)!.seed);
      const leader = t.entrants.find((x) => x.id === l.leaderId)!;
      expect(leader.seed).toBe(Math.min(...seeds));
    }
    const lobby = t.games[0]!.lobbies[0]!;
    const puuids = puuidsOf(t, lobby.entrants);
    const absent = puuids.at(-1)!;
    const played = puuids.slice(0, -1);
    // An older game with the same players must not be picked.
    h.riot.addMatch({
      matchId: 'EUW1_old',
      startedAt: Date.now() - 3 * 3600_000,
      gameType: 'standard',
      participants: full(played.map((puuid, i) => ({ puuid, placement: i + 1 }))),
    });
    // The lobby's game: played in reverse order, plus a filler who took 1st.
    h.riot.addMatch({
      matchId: 'EUW1_lobby',
      startedAt: Date.now() + 60_000,
      gameType: 'standard',
      participants: full([
        { puuid: 'puuid-filler', placement: 1 },
        ...played.map((puuid, i) => ({ puuid, placement: played.length + 1 - i })),
      ]),
    });

    const path = `/tournaments/${id}/games/0/lobbies/0/import`;
    const res = await a.call('POST', path);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ imported: true, matchId: 'EUW1_lobby' });

    t = await view(a, id);
    const result = t.games[0]!.lobbies[0]!.result!;
    expect(result.source).toBe('RIOT_API');
    expect(result.riotMatchId).toBe('EUW1_lobby');
    const absentEntrant = lobby.entrants.at(-1)!;
    expect(result.placements.find((p) => p.entrantId === absentEntrant)?.noShow).toBe(true);
    // Last player in lobby order took 2nd behind the filler: counted 1st.
    expect(result.counted[lobby.entrants.at(-2)!]).toBe(1);
    expect(result.counted[absentEntrant]).toBe(lobby.entrants.length);

    const stored = await h.prisma.riotTftMatch.findUnique({ where: { matchId: 'EUW1_lobby' } });
    expect(stored).not.toBeNull();
    const log = await a.call('GET', `/tournaments/${id}/audit-log`);
    expect(log.body.entries.map((e: { action: string }) => e.action)).toContain('result.imported');
  });

  it('waits until the game is over for everyone, not just the players knocked out first', async () => {
    const { a, id } = await liveEvent();
    const t = await view(a, id);
    const lobby = t.games[0]!.lobbies[0]!;
    const puuids = puuidsOf(t, lobby.entrants);
    const final = full(puuids.map((puuid, i) => ({ puuid, placement: i + 1 })));
    // Only the bottom three are placed so far; the rest are still playing.
    h.riot.addMatch({
      matchId: 'EUW1_running',
      startedAt: Date.now() + 60_000,
      gameType: 'standard',
      participants: final.map((p) => (p.placement >= 6 ? p : { ...p, placement: 0 })),
    });
    const path = `/tournaments/${id}/games/0/lobbies/0/import`;
    let res = await a.call('POST', path);
    expect(res.body.imported).toBe(false);
    expect(res.body.message).toMatch(/still being played/);
    expect((await view(a, id)).games[0]!.lobbies[0]!.result).toBeNull();

    h.riot.addMatch({
      matchId: 'EUW1_running',
      startedAt: Date.now() + 60_000,
      gameType: 'standard',
      participants: final,
    });
    res = await a.call('POST', path);
    expect(res.body).toMatchObject({ imported: true, matchId: 'EUW1_running' });
    const result = (await view(a, id)).games[0]!.lobbies[0]!.result!;
    expect(result.counted[lobby.entrants[0]!]).toBe(1);
  });

  it('says so when Riot has no match yet, and leaves the lobby open', async () => {
    const { a, id } = await liveEvent();
    const res = await a.call('POST', `/tournaments/${id}/games/0/lobbies/0/import`);
    expect(res.status).toBe(200);
    expect(res.body.imported).toBe(false);
    expect((await view(a, id)).games[0]!.lobbies[0]!.result).toBeNull();
  });

  it('checks live lobbies automatically and never replaces results typed in by hand', async () => {
    const { a, id } = await liveEvent();
    const t = await view(a, id);
    const [first, second] = t.games[0]!.lobbies;
    // Lobby 1 is entered by hand first; Riot reports something different.
    await a.call('PUT', `/tournaments/${id}/games/0/lobbies/0/result`, {
      placements: first!.entrants.map((entrantId, i) => ({ entrantId, placement: i + 1 })),
    });
    for (const [n, lobby] of [first!, second!].entries()) {
      const puuids = puuidsOf(t, lobby.entrants);
      h.riot.addMatch({
        matchId: `EUW1_auto${n}`,
        startedAt: Date.now() + 60_000,
        gameType: 'standard',
        participants: full(puuids.map((puuid, i) => ({ puuid, placement: puuids.length - i }))),
      });
    }

    await h.get<RiotResultImporter>(RiotResultImporter).sweep(0);

    const after = (await view(a, id)).games[0]!;
    expect(after.lobbies[0]!.result!.source).toBe('MANUAL');
    expect(after.lobbies[0]!.result!.counted[first!.entrants[0]!]).toBe(1);
    expect(after.lobbies[1]!.result!.source).toBe('RIOT_API');
    expect(after.lobbies[1]!.result!.counted[second!.entrants.at(-1)!]).toBe(1);
    // Both lobbies are in, so the next game was formed.
    expect((await view(a, id)).games).toHaveLength(2);
  });

  it('skips the database while nothing is live, until an event starts', async () => {
    const importer = h.get<RiotResultImporter>(RiotResultImporter);
    const findMany = vi.spyOn(h.get<PrismaClient>(PRISMA).tournament, 'findMany');
    try {
      await importer.sweep(0);
      await importer.sweep(0);
      expect(findMany).toHaveBeenCalledTimes(1);
      await liveEvent();
      await importer.sweep(0);
      expect(findMany).toHaveBeenCalledTimes(2);
      expect(h.riot.calls).toBeGreaterThan(0);
    } finally {
      findMany.mockRestore();
    }
  });

  it('pauses automatic checks while Riot rejects the key, and tells admins', async () => {
    const { a, id } = await liveEvent();
    h.riot.status = { state: 'rejected', at: Date.parse('2026-12-12T18:30:00Z') };
    const status = await a.call('GET', '/admin/riot-status');
    expect(status.body).toEqual({
      configured: true,
      state: 'rejected',
      at: '2026-12-12T18:30:00.000Z',
    });

    await h.get<RiotResultImporter>(RiotResultImporter).sweep(0);
    expect(h.riot.calls).toBe(0);

    h.riot.status = { state: 'ok', at: Date.now() };
    await h.get<RiotResultImporter>(RiotResultImporter).sweep(0);
    expect(h.riot.calls).toBeGreaterThan(0);
    expect((await view(a, id)).games).toHaveLength(1); // Nothing found, nothing changed.

    const player = await seedUser(h.prisma, 'Nosy');
    const c = new Client(h.baseUrl).useSession(player.token);
    expect((await c.call('GET', '/admin/riot-status')).status).toBe(403);
  });

  it('falls back to manual entry without a Riot API key', async () => {
    const { a, id } = await liveEvent();
    h.riot.enabled = false;
    expect((await view(a, id)).riotImport).toBe(false);
    const res = await a.call('POST', `/tournaments/${id}/games/0/lobbies/0/import`);
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('riot_import_off');
  });
});
