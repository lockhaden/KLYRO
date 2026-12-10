import {
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import {
  type ImportResultResponse,
  type RiotPlatform,
  TFT_LOBBY_SEATS,
} from '@tacticians-arena/contracts';
import type { Prisma, PrismaClient, User } from '@tacticians-arena/db';
import type { Lobby, Placement } from '@tacticians-arena/engine';
import { APP_CONFIG, type AppConfig } from '../config';
import { apiError } from '../common/errors';
import { PRISMA } from '../prisma/prisma.module';
import {
  RIOT_CLIENT,
  type RiotClient,
  RiotUnavailableError,
  type TftMatchSummary,
} from '../riot/riot-client';
import { TournamentsService } from './tournaments.service';

/** Players whose match lists are read to find the lobby's game. */
const PLAYERS_TO_ASK = 3;
/** Matches that started this long before the lobbies were formed still count (clock skew). */
const START_SLACK_MS = 5 * 60_000;
/** Automatic checks skip games younger than this: a TFT game takes longer. */
export const AUTO_IMPORT_MIN_AGE_MS = 10 * 60_000;

/**
 * Imports lobby placements from tft-match-v1 (behind RIOT_RESULT_IMPORT).
 *
 * For a lobby, it reads the recent match IDs of a few of its players, takes
 * the matches several of them share, and picks the first one that most of the
 * lobby's players played in. Participants who are not in the lobby are filler
 * players and are skipped; lobby players missing from the match are no-shows.
 * Raw match payloads are stored in riot_tft_matches, apart from results.
 *
 * Community events are played as Normal games: the lobby leader invites the
 * other players and queues, so the game is in every player's match history
 * and its record lists all eight placements. Manual entry always works, and
 * an automatic import never replaces a result that is already in.
 */
@Injectable()
export class RiotResultImporter implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('RiotResultImport');
  private timer: NodeJS.Timeout | undefined;
  private sweeping = false;
  /** TournamentsService.startedCount when a sweep last found nothing live. */
  private idleAt: number | null = null;

  constructor(
    @Inject(PRISMA) private readonly prisma: PrismaClient,
    @Inject(RIOT_CLIENT) private readonly riot: RiotClient,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(TournamentsService) private readonly tournaments: TournamentsService,
  ) {}

  get enabled(): boolean {
    return this.riot.enabled && this.config.riotResultImport;
  }

  onModuleInit(): void {
    if (!this.enabled || this.config.resultImportIntervalMs <= 0) return;
    this.logger.log(
      `Checking live lobbies with Riot every ${Math.round(this.config.resultImportIntervalMs / 1000)} s`,
    );
    this.timer = setInterval(() => void this.sweep(), this.config.resultImportIntervalMs);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /**
   * Tries every lobby still waiting for results in live tournaments. Stops
   * while Riot rejects the key: a new key needs a restart, and a working
   * "Fetch from Riot" click clears the state.
   */
  async sweep(minAgeMs = AUTO_IMPORT_MIN_AGE_MS): Promise<void> {
    if (!this.enabled || this.sweeping || this.riot.keyStatus().state === 'rejected') return;
    // Nothing was live last time and no event started since: no query, so a
    // database that scales to zero can sleep. Only start() makes an event live.
    // shortcut: assumes one API process; with several, drop this check.
    if (this.idleAt === this.tournaments.startedCount) return;
    this.sweeping = true;
    try {
      const startedCount = this.tournaments.startedCount;
      const live = await this.prisma.tournament.findMany({
        where: { status: 'LIVE' },
        include: { games: { orderBy: { sequence: 'desc' }, take: 1, include: { results: true } } },
      });
      this.idleAt = live.length === 0 ? startedCount : null;
      for (const t of live) {
        const game = t.games[0];
        if (!game || Date.now() - game.createdAt.getTime() < minAgeMs) continue;
        for (const lobby of game.lobbies as unknown as Lobby[]) {
          if (game.results.some((r) => r.lobbyIndex === lobby.index)) continue;
          try {
            await this.importLobby(null, t.id, game.sequence, lobby.index);
          } catch (error) {
            if (error instanceof RiotUnavailableError) return; // Try again next time.
            this.logger.warn(
              `Import failed for ${t.id} lobby ${lobby.index + 1}: ${String(error)}`,
            );
          }
        }
      }
    } finally {
      this.sweeping = false;
    }
  }

  /**
   * Looks for the lobby's game at Riot and saves its placements. `actor` is
   * the admin who asked, or null for the automatic check, which never
   * replaces an existing result.
   */
  async importLobby(
    actor: User | null,
    tournamentId: string,
    sequence: number,
    lobbyIndex: number,
  ): Promise<ImportResultResponse> {
    if (!this.enabled) {
      throw apiError(
        HttpStatus.CONFLICT,
        'riot_import_off',
        'Importing from Riot needs a Riot API key (RIOT_API_KEY). Enter the placements by hand.',
      );
    }
    const t = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
      include: { registrations: true, games: { where: { sequence } } },
    });
    const game = t?.games[0];
    const lobby = (game?.lobbies as unknown as Lobby[] | undefined)?.find(
      (l) => l.index === lobbyIndex,
    );
    if (!t || !game || !lobby) {
      throw apiError(HttpStatus.NOT_FOUND, 'not_found', 'Lobby not found.');
    }
    const platform = t.platform as RiotPlatform;
    const players = lobby.entrants
      .map((id) => t.registrations.find((r) => r.id === id))
      .filter((r) => r !== undefined);
    const puuids = await this.puuidsFor(players, platform);
    const known = players.filter((p) => puuids.has(p.id));
    if (known.length < 2) {
      return notFound('Riot does not recognise enough of this lobby’s Riot IDs to find the game.');
    }

    const since = game.createdAt.getTime() - START_SLACK_MS;
    const seen = new Map<string, number>();
    for (const p of known.slice(0, PLAYERS_TO_ASK)) {
      for (const id of await this.riot.tftMatchIds(puuids.get(p.id) as string, platform, since)) {
        seen.set(id, (seen.get(id) ?? 0) + 1);
      }
    }
    const asked = Math.min(PLAYERS_TO_ASK, known.length);
    // Shared by at least two of the players asked (or the only player's own games).
    const candidates = [...seen.entries()]
      .filter(([, n]) => n >= Math.min(2, asked))
      .map(([id]) => id);

    const lobbyPuuids = new Map(known.map((p) => [puuids.get(p.id) as string, p.id]));
    const needed = Math.max(2, Math.ceil(known.length / 2));
    let match: TftMatchSummary | null = null;
    let unfinished = false;
    for (const id of candidates) {
      const m = await this.match(id, platform);
      if (!m || m.startedAt < since) continue;
      // A player knocked out early can see the game in their history before
      // it ends. Only a record with every placement from 1st to 8th is final.
      if (!isFinished(m)) {
        unfinished = true;
        continue;
      }
      const overlap = m.participants.filter((p) => lobbyPuuids.has(p.puuid)).length;
      // Earliest qualifying game: a later one may be the same players' next game.
      if (overlap >= needed && (!match || m.startedAt < match.startedAt)) match = m;
    }
    if (!match) {
      if (unfinished) {
        return notFound(
          'The lobby’s game is still being played: Riot does not have every placement yet. Try again when it ends.',
        );
      }
      return notFound(
        'No finished Riot match with this lobby’s players yet. Riot can take a few minutes after the game ends.',
      );
    }

    const placements: Placement[] = lobby.entrants.map((entrantId) => {
      const puuid = puuids.get(entrantId);
      const played = puuid && match.participants.find((p) => p.puuid === puuid);
      return played ? { entrantId, placement: played.placement } : { entrantId, noShow: true };
    });
    const outcome = await this.tournaments.submitResult(
      actor,
      tournamentId,
      sequence,
      lobbyIndex,
      { placements },
      { source: 'RIOT_API', matchId: match.matchId, onlyIfEmpty: actor === null },
    );
    return {
      imported: outcome === 'saved',
      matchId: match.matchId,
      message:
        outcome === 'kept'
          ? `Found Riot match ${match.matchId}, but results were already entered, so nothing changed.`
          : outcome === 'unchanged'
            ? `Riot match ${match.matchId} agrees with the results already entered.`
            : `Imported placements from Riot match ${match.matchId}.`,
    };
  }

  /** PUUIDs by registration id, looking up and remembering any not known yet. */
  private async puuidsFor(
    players: Prisma.TournamentRegistrationGetPayload<object>[],
    platform: RiotPlatform,
  ): Promise<Map<string, string>> {
    const out = new Map<string, string>();
    for (const p of players) {
      if (p.riotPuuid) {
        out.set(p.id, p.riotPuuid);
        continue;
      }
      if (p.userId === null) continue; // Deleted account: no Riot ID left to look up.
      const account = await this.riot.accountByRiotId(p.riotGameName, p.riotTagLine, platform);
      if (!account) continue;
      await this.prisma.tournamentRegistration.update({
        where: { id: p.id },
        data: { riotPuuid: account.puuid },
      });
      out.set(p.id, account.puuid);
    }
    return out;
  }

  /** A match from our raw store, or from Riot (then stored). */
  private async match(matchId: string, platform: RiotPlatform): Promise<TftMatchSummary | null> {
    const stored = await this.prisma.riotTftMatch.findUnique({ where: { matchId } });
    if (stored) return summarize(stored.payload);
    const fetched = await this.riot.tftMatch(matchId, platform);
    if (!fetched) return null;
    // Keep only final records, so an unfinished one is fetched again later.
    if (!isFinished(fetched.summary)) return fetched.summary;
    await this.prisma.riotTftMatch.upsert({
      where: { matchId },
      create: {
        matchId,
        platform,
        playedAt: new Date(fetched.summary.startedAt),
        payload: { summary: fetched.summary, raw: fetched.raw } as unknown as Prisma.InputJsonValue,
      },
      update: {},
    });
    return fetched.summary;
  }
}

/** Every seat placed, 1st to 8th, once each: the game is over. */
export function isFinished(m: TftMatchSummary): boolean {
  const places = m.participants.map((p) => p.placement).sort((a, b) => a - b);
  return places.length === TFT_LOBBY_SEATS && places.every((p, i) => p === i + 1);
}

function summarize(payload: unknown): TftMatchSummary {
  return (payload as { summary: TftMatchSummary }).summary;
}

function notFound(message: string): ImportResultResponse {
  return { imported: false, matchId: null, message };
}
