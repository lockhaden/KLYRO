import { z } from 'zod';
import { riotPlatformSchema } from './accounts.js';
import { DEFAULT_POINTS_TABLE, TFT_LOBBY_SEATS } from './constants.js';
import { isTimeZone } from './time.js';

export { DEFAULT_POINTS_TABLE, TFT_LOBBY_SEATS } from './constants.js';

export const TOURNAMENT_FORMATS = ['TOP4_CUT', 'POINTS'] as const;
export const tournamentFormatSchema = z.enum(TOURNAMENT_FORMATS);
export type TournamentFormat = z.infer<typeof tournamentFormatSchema>;

/**
 * DRAFT: only admins see it. REGISTRATION: players sign up. CHECK_IN: signed-up
 * players confirm they will play. LIVE: games are being played. COMPLETED and
 * CANCELLED are final.
 */
export const TOURNAMENT_STATUSES = [
  'DRAFT',
  'REGISTRATION',
  'CHECK_IN',
  'LIVE',
  'COMPLETED',
  'CANCELLED',
] as const;
export const tournamentStatusSchema = z.enum(TOURNAMENT_STATUSES);
export type TournamentStatus = z.infer<typeof tournamentStatusSchema>;

export const lobbyAssignmentSchema = z.enum(['snake', 'random']);
export type LobbyAssignment = z.infer<typeof lobbyAssignmentSchema>;

/** Top 4 cut: the top 4 of every lobby advance until a final lobby of 8. */
export const top4CutConfigSchema = z.object({
  format: z.literal('TOP4_CUT'),
  /** How lobbies are formed each round before the final. */
  assignment: lobbyAssignmentSchema.default('snake'),
});
export type Top4CutTournamentConfig = z.infer<typeof top4CutConfigSchema>;

export const pointsStageSchema = z.object({
  games: z.number().int().min(1, 'A stage needs at least one game.').max(20),
  /** Players kept after the stage. Every stage but the last has one. */
  advance: z.number().int().min(2, 'Keep at least 2 players.').optional(),
  carryOverPoints: z.boolean().default(true),
  reseed: z.enum(['none', 'snake', 'random']).default('snake'),
});
export type PointsStageConfig = z.infer<typeof pointsStageSchema>;

export const pointsConfigSchema = z
  .object({
    format: z.literal('POINTS'),
    pointsByPlacement: z
      .array(z.number().int().min(0).max(1000))
      .length(TFT_LOBBY_SEATS, `List points for all ${TFT_LOBBY_SEATS} placements.`),
    stages: z.array(pointsStageSchema).min(1).max(10),
    initialAssignment: lobbyAssignmentSchema.default('snake'),
    /** Ties left after every tiebreaker: share the rank, or a seeded draw. */
    finalTiebreak: z.enum(['shared', 'random']).default('shared'),
  })
  .superRefine((config, ctx) => {
    config.pointsByPlacement.forEach((points, i) => {
      const above = config.pointsByPlacement[i - 1];
      if (above !== undefined && points > above) {
        ctx.addIssue({
          code: 'custom',
          path: ['pointsByPlacement', i],
          message: `Place ${i + 1} cannot earn more than place ${i}.`,
        });
      }
    });
    let previous = Infinity;
    config.stages.forEach((stage, i) => {
      const last = i === config.stages.length - 1;
      if (last && stage.advance !== undefined) {
        ctx.addIssue({
          code: 'custom',
          path: ['stages', i, 'advance'],
          message: 'The last stage has no cut.',
        });
      }
      if (!last) {
        if (stage.advance === undefined) {
          ctx.addIssue({
            code: 'custom',
            path: ['stages', i, 'advance'],
            message: 'Say how many players go through to the next stage.',
          });
        } else if (stage.advance >= previous) {
          ctx.addIssue({
            code: 'custom',
            path: ['stages', i, 'advance'],
            message: 'Each cut must keep fewer players than the one before.',
          });
        } else previous = stage.advance;
      }
    });
  });
export type PointsTournamentConfig = z.infer<typeof pointsConfigSchema>;

export const tournamentConfigSchema = z.discriminatedUnion('format', [
  top4CutConfigSchema,
  pointsConfigSchema,
]);
export type TournamentConfig = z.infer<typeof tournamentConfigSchema>;

export const createTournamentRequestSchema = z.object({
  name: z.string().trim().min(3, 'Names are 3 to 80 characters.').max(80),
  /** Optional. Left out on an edit, it stays as it is. */
  description: z.string().trim().max(2000).nullable().optional(),
  platform: riotPlatformSchema,
  startsAt: z.iso.datetime({ offset: true, message: 'Pick a start date and time.' }),
  /**
   * The zone the start time was entered in (an IANA name such as
   * "Europe/Sofia"), so the edit form can show it the same way. Europe/Sofia
   * when left out. startsAt itself is always an exact instant.
   */
  timeZone: z.string().trim().max(64).refine(isTimeZone, 'Pick a time zone.').optional(),
  maxPlayers: z
    .number({ message: 'Enter a number of players.' })
    .int()
    .min(2, 'At least 2 players.')
    .max(512, 'At most 512 players.'),
  config: tournamentConfigSchema,
  /** Only players with a confirmed Riot ID can register. On unless set to false. */
  requireConfirmedRiotId: z.boolean().optional(),
});
export type CreateTournamentRequest = z.infer<typeof createTournamentRequestSchema>;

/** Format and config can change only until the first game is played. */
export const updateTournamentRequestSchema = createTournamentRequestSchema.partial();
export type UpdateTournamentRequest = z.infer<typeof updateTournamentRequestSchema>;

/** One registered entrant's outcome in a lobby: an in-game placement or a no-show. */
export const placementSchema = z
  .object({
    entrantId: z.string(),
    placement: z.number().int().min(1).max(TFT_LOBBY_SEATS).optional(),
    noShow: z.boolean().optional(),
  })
  .refine((p) => p.noShow === true || p.placement !== undefined, {
    message: 'Pick a placement or mark a no-show.',
  });
export type PlacementInput = z.infer<typeof placementSchema>;

export const lobbyResultRequestSchema = z.object({
  placements: z.array(placementSchema).min(1).max(TFT_LOBBY_SEATS),
});
export type LobbyResultRequest = z.infer<typeof lobbyResultRequestSchema>;

export const tournamentSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  game: z.string(),
  format: tournamentFormatSchema,
  status: tournamentStatusSchema,
  platform: riotPlatformSchema,
  startsAt: z.string(),
  /** The organizer's time zone for the start, e.g. "Europe/Sofia". */
  timeZone: z.string(),
  maxPlayers: z.number(),
  registeredCount: z.number(),
  checkedInCount: z.number(),
});
export type TournamentSummary = z.infer<typeof tournamentSummarySchema>;

export const tournamentListResponseSchema = z.object({
  tournaments: z.array(tournamentSummarySchema),
});
export type TournamentListResponse = z.infer<typeof tournamentListResponseSchema>;

export const tournamentEntrantSchema = z.object({
  /** Registration id; also the entrant id in lobbies, results and standings. */
  id: z.string(),
  username: z.string(),
  riotId: z.string(),
  riotVerified: z.boolean(),
  seed: z.number(),
  checkedIn: z.boolean(),
  /** True for players in the event once it has started. */
  playing: z.boolean(),
});
export type TournamentEntrant = z.infer<typeof tournamentEntrantSchema>;

export const lobbyViewSchema = z.object({
  index: z.number(),
  entrants: z.array(z.string()),
  /**
   * The player who creates the Normal game lobby and invites the others: the
   * best-seeded player in the lobby.
   */
  leaderId: z.string(),
  result: z
    .object({
      placements: z.array(
        z.object({
          entrantId: z.string(),
          placement: z.number().optional(),
          noShow: z.boolean().optional(),
        }),
      ),
      /** Placement among tournament players (fillers skipped, no-shows last), by entrant. */
      counted: z.record(z.string(), z.number()),
      enteredAt: z.string(),
      /** MANUAL when typed in by an admin, RIOT_API when imported from a Riot match. */
      source: z.enum(['MANUAL', 'RIOT_API']),
      riotMatchId: z.string().nullable(),
    })
    .nullable(),
});
export type LobbyView = z.infer<typeof lobbyViewSchema>;

export const tournamentGameViewSchema = z.object({
  sequence: z.number(),
  stage: z.number(),
  gameInStage: z.number(),
  isFinal: z.boolean(),
  complete: z.boolean(),
  /** Results can still be corrected: no later game has been formed from them. */
  editable: z.boolean(),
  lobbies: z.array(lobbyViewSchema),
});
export type TournamentGameView = z.infer<typeof tournamentGameViewSchema>;

/** Competition points and placements for this event. Never a skill rating. */
export const standingViewSchema = z.object({
  entrantId: z.string(),
  rank: z.number(),
  rankTo: z.number().optional(),
  points: z.number().optional(),
  eliminatedAfter: z.number().optional(),
  games: z.number(),
  firstPlaces: z.number(),
  topFours: z.number(),
  placements: z.array(z.number()),
});
export type StandingView = z.infer<typeof standingViewSchema>;

export const tournamentDetailSchema = tournamentSummarySchema.extend({
  description: z.string().nullable(),
  requireConfirmedRiotId: z.boolean(),
  config: tournamentConfigSchema,
  publishedAt: z.string().nullable(),
  startedAt: z.string().nullable(),
  completedAt: z.string().nullable(),
  entrants: z.array(tournamentEntrantSchema),
  games: z.array(tournamentGameViewSchema),
  standings: z.array(standingViewSchema),
  /** Problem that keeps the event from starting with its current players, if any. */
  startProblem: z.string().nullable(),
  /** Lobby results can be imported from Riot match history (needs a Riot API key). */
  riotImport: z.boolean(),
  viewer: z.object({
    signedIn: z.boolean(),
    canManage: z.boolean(),
    registration: z.object({ id: z.string(), checkedIn: z.boolean() }).nullable(),
    /** Why the viewer cannot register right now, worded for players; null when they can. */
    registerBlocker: z.string().nullable(),
  }),
});
export type TournamentDetail = z.infer<typeof tournamentDetailSchema>;

export const importResultResponseSchema = z.object({
  imported: z.boolean(),
  matchId: z.string().nullable(),
  /** What happened, worded for the admin. */
  message: z.string(),
});
export type ImportResultResponse = z.infer<typeof importResultResponseSchema>;

export const auditLogEntrySchema = z.object({
  id: z.string(),
  action: z.string(),
  actor: z.string().nullable(),
  data: z.unknown(),
  createdAt: z.string(),
});
export const auditLogResponseSchema = z.object({ entries: z.array(auditLogEntrySchema) });
export type AuditLogResponse = z.infer<typeof auditLogResponseSchema>;

/**
 * What an organizer should do next with an event. `results` means lobbies of
 * the current game are waiting for placements.
 */
export const NEXT_ACTIONS = ['publish', 'open_check_in', 'start', 'results', 'none'] as const;
export const nextActionSchema = z.enum(NEXT_ACTIONS);
export type NextAction = z.infer<typeof nextActionSchema>;

export const managedTournamentSchema = tournamentSummarySchema.extend({
  /** The game being played now (LIVE), with how many lobbies have reported. */
  currentGame: z
    .object({
      sequence: z.number(),
      stage: z.number(),
      gameInStage: z.number(),
      isFinal: z.boolean(),
      lobbiesReported: z.number(),
      lobbiesTotal: z.number(),
    })
    .nullable(),
  gamesPlayed: z.number(),
  nextAction: nextActionSchema,
  /** Why the event cannot start with its current players, if anything stops it. */
  startProblem: z.string().nullable(),
});
export type ManagedTournament = z.infer<typeof managedTournamentSchema>;

/** Response of GET /v1/tournaments/manage: every event the viewer runs. */
export const manageResponseSchema = z.object({
  tournaments: z.array(managedTournamentSchema),
});
export type ManageResponse = z.infer<typeof manageResponseSchema>;
