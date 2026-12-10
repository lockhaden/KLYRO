import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { tournamentDetailSchema } from '@tacticians-arena/contracts';
import { createPrismaClient } from '@tacticians-arena/db';
import { hashToken, newToken } from '../src/auth/tokens';
import { RiotResultImporter } from '../src/tournaments/riot-import.service';
import { seedBeta } from '../src/seed/beta-seed';
import { TournamentsService } from '../src/tournaments/tournaments.service';
import { Client, startApp, type Harness } from './harness';
import { FakeRiotClient } from './fake-riot';

const dbUrl = inject('testDatabaseUrl');
const RUNS = Number(process.env.PERF_RUNS ?? 50);

/**
 * Timing of the main endpoints on a live 64-player event, for
 * docs/performance.md. Run with: PERF=1 pnpm --filter @tacticians-arena/api
 * exec vitest run test/perf.test.ts
 * Reports p50/p95 per request and the SQL queries each one makes (N+1 queries
 * show up there). The baseline row is GET /health, which does no work: on
 * Windows every request costs about one 15.6 ms timer tick on top.
 */
describe.skipIf(!dbUrl || process.env.PERF !== '1')('performance (database)', () => {
  let h: Harness;
  let admin: Client;
  let player: Client;
  let id: string;
  const rows: string[] = [];
  let queries = 0;
  let startRow = '';
  const log: string[] = [];

  beforeAll(async () => {
    h = await startApp(
      dbUrl!,
      {},
      new FakeRiotClient(),
      createPrismaClient(dbUrl!, {
        onQuery: (e) => {
          queries += 1;
          if (process.env.PERF_LOG) log.push(e.query.slice(0, 160));
        },
      }),
    );
    await h.reset();
    const seeded = await seedBeta(h.prisma, 64);
    id = seeded.tournamentId;
    const session = async (email: string) => {
      const user = await h.prisma.user.findUniqueOrThrow({ where: { email } });
      const token = newToken();
      await h.prisma.session.create({
        data: {
          userId: user.id,
          tokenHash: hashToken(token),
          expiresAt: new Date(Date.now() + 3_600_000),
        },
      });
      return new Client(h.baseUrl).useSession(token);
    };
    admin = await session('betaadmin@beta.test');
    player = await session('beta01@beta.test');
    // Live, with round 1 entered and half of round 2.
    await admin.call('POST', `/tournaments/${id}/open-check-in`);
    await h.prisma.tournamentRegistration.updateMany({
      where: { tournamentId: id },
      data: { checkedInAt: new Date() },
    });
    const q = queries;
    const started = performance.now();
    expect((await admin.call('POST', `/tournaments/${id}/start`)).status).toBe(200);
    startRow = `| POST start (64 players, once) | ${(performance.now() - started).toFixed(1)} | – | ${queries - q} |`;
    for (const round of [0, 1]) {
      const t = tournamentDetailSchema.parse((await admin.call('GET', `/tournaments/${id}`)).body);
      const game = t.games[round]!;
      const lobbies = round === 0 ? game.lobbies : game.lobbies.slice(0, 2);
      for (const l of lobbies) {
        await admin.call('PUT', `/tournaments/${id}/games/${round}/lobbies/${l.index}/result`, {
          placements: l.entrants.map((entrantId, i) => ({ entrantId, placement: i + 1 })),
        });
      }
    }
  });

  afterAll(async () => {
    console.log(
      ['', '| Request | p50 ms | p95 ms | SQL queries |', '|---|---|---|---|', ...rows].join('\n'),
    );
    await h?.close();
  });

  async function measure(name: string, run: () => Promise<{ status: number }>) {
    await run(); // warm-up
    if (process.env.PERF_LOG) {
      log.length = 0;
      await run();
      console.log('## ' + name + '\n' + log.join('\n'));
    }
    const before = queries;
    const times: number[] = [];
    for (let i = 0; i < RUNS; i++) {
      const start = performance.now();
      const res = await run();
      times.push(performance.now() - start);
      expect(res.status).toBeLessThan(300);
    }
    const perRequest = ((queries - before) / RUNS).toFixed(1);
    times.sort((a, b) => a - b);
    const pct = (p: number) =>
      times[Math.min(times.length - 1, Math.floor(times.length * p))]!.toFixed(1);
    rows.push(`| ${name} | ${pct(0.5)} | ${pct(0.95)} | ${perRequest} |`);
  }

  it('times the main endpoints', async () => {
    rows.push(startRow);
    const anon = new Client(h.baseUrl);
    await measure('GET /health (baseline, no work)', () => anon.call('GET', '/health'));
    await measure('GET /me (session lookup)', () => player.call('GET', '/me'));
    await measure('GET /tournaments (list)', () => anon.call('GET', '/tournaments'));
    await measure('GET /tournaments/:id (visitor)', () => anon.call('GET', `/tournaments/${id}`));
    await measure('GET /tournaments/:id (player)', () => player.call('GET', `/tournaments/${id}`));
    // In-process, without HTTP: the real cost of building the tournament page (queries + standings).
    const service = h.get<TournamentsService>(TournamentsService);
    await measure('TournamentsService.detail() in-process', async () => {
      await service.detail(id, null);
      return { status: 200 };
    });
    await measure('GET /tournaments/manage (Organize)', () =>
      admin.call('GET', '/tournaments/manage'),
    );
    const t = tournamentDetailSchema.parse((await admin.call('GET', `/tournaments/${id}`)).body);
    const lobby = t.games[1]!.lobbies[0]!;
    let flip = false;
    await measure('PUT lobby result (correction)', () => {
      flip = !flip;
      const order = flip ? [...lobby.entrants].reverse() : lobby.entrants;
      return admin.call('PUT', `/tournaments/${id}/games/1/lobbies/0/result`, {
        placements: order.map((entrantId, i) => ({ entrantId, placement: i + 1 })),
      });
    });
  });

  it('counts Riot calls and database work of import sweeps', async () => {
    const importer = h.get<RiotResultImporter>(RiotResultImporter);
    // Nothing live: what an idle sweep costs.
    await h.prisma.tournament.update({ where: { id }, data: { status: 'COMPLETED' } });
    let q = queries;
    log.length = 0;
    for (let i = 0; i < 10; i++) await importer.sweep(0);
    if (process.env.PERF_LOG) console.log('## idle sweep\n' + log.slice(0, 4).join('\n'));
    rows.push(`| Import sweep, nothing live | – | – | ${((queries - q) / 10).toFixed(1)} |`);
    await h.prisma.tournament.update({ where: { id }, data: { status: 'LIVE' } });
    h.get<TournamentsService>(TournamentsService).startedCount += 1; // As start() would.

    // Two lobbies waiting, Riot has no game yet for either: repeated sweeps.
    for (const r of await h.prisma.tournamentRegistration.findMany({
      where: { tournamentId: id },
    })) {
      h.riot.addPlayer(r.riotGameName, r.riotTagLine, `puuid-${r.riotGameName}`, 'EUW1', 0);
    }
    h.riot.calls = 0;
    q = queries;
    for (let i = 0; i < 5; i++) await importer.sweep(0);
    rows.push(
      `| Import sweep, 2 lobbies waiting (Riot calls/sweep: ${(h.riot.calls / 5).toFixed(1)} match + ${(h.riot.accountCalls / 5).toFixed(1)} account) | – | – | ${((queries - q) / 5).toFixed(1)} |`,
    );
  });
});
