import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Patch,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  type AuditLogResponse,
  type ImportResultResponse,
  type ManageResponse,
  type OkResponse,
  type TournamentDetail,
  type TournamentListResponse,
  createTournamentRequestSchema,
  lobbyResultRequestSchema,
  updateTournamentRequestSchema,
} from '@tacticians-arena/contracts';
import type { Request } from 'express';
import { z } from 'zod';
import { parseBody } from '../common/zod';
import { Auth, type AuthContext, SessionGuard, SessionService } from '../auth/session';
import { AdminGuard } from '../admin/admin.guard';
import { RiotResultImporter } from './riot-import.service';
import { TournamentsService } from './tournaments.service';

const ok: OkResponse = { ok: true };
const resultParams = z.object({
  id: z.string(),
  sequence: z.coerce.number().int().min(0),
  lobbyIndex: z.coerce.number().int().min(0),
});
const registrationParams = z.object({ id: z.string(), registrationId: z.uuid() });
const checkInBody = z.object({ checkedIn: z.boolean() });

/**
 * TFT tournaments. Anyone can read published tournaments; signed-in players
 * register and check in; admins create and run events (self-serve organizers
 * are paused for now).
 */
@Controller('tournaments')
export class TournamentsController {
  constructor(
    @Inject(TournamentsService) private readonly tournaments: TournamentsService,
    @Inject(SessionService) private readonly sessions: SessionService,
    @Inject(RiotResultImporter) private readonly importer: RiotResultImporter,
  ) {}

  private async viewer(req: Request) {
    return (await this.sessions.resolve(req))?.user ?? null;
  }

  @Get()
  async list(@Req() req: Request): Promise<TournamentListResponse> {
    return this.tournaments.list(await this.viewer(req));
  }

  /** Organizer overview. Declared before :id so 'manage' is not read as an id. */
  @Get('manage')
  @UseGuards(SessionGuard, AdminGuard)
  manage(@Auth() auth: AuthContext): Promise<ManageResponse> {
    return this.tournaments.manage(auth.user);
  }

  @Get(':id')
  async detail(@Req() req: Request, @Param('id') id: string): Promise<TournamentDetail> {
    const detail = await this.tournaments.detail(id, await this.viewer(req));
    return { ...detail, riotImport: this.importer.enabled };
  }

  // Players ------------------------------------------------------------------

  @Post(':id/registration')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SessionGuard)
  async register(@Auth() auth: AuthContext, @Param('id') id: string): Promise<OkResponse> {
    await this.tournaments.register(auth.user, id);
    return ok;
  }

  @Delete(':id/registration')
  @UseGuards(SessionGuard)
  async withdraw(@Auth() auth: AuthContext, @Param('id') id: string): Promise<OkResponse> {
    await this.tournaments.withdraw(auth.user, id);
    return ok;
  }

  @Post(':id/check-in')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SessionGuard)
  async checkIn(@Auth() auth: AuthContext, @Param('id') id: string): Promise<OkResponse> {
    await this.tournaments.checkIn(auth.user, id);
    return ok;
  }

  // Admins -------------------------------------------------------------------

  @Post()
  @UseGuards(SessionGuard, AdminGuard)
  create(@Auth() auth: AuthContext, @Body() body: unknown): Promise<{ id: string }> {
    return this.tournaments.create(auth.user, parseBody(createTournamentRequestSchema, body));
  }

  @Patch(':id')
  @UseGuards(SessionGuard, AdminGuard)
  async update(
    @Auth() auth: AuthContext,
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<OkResponse> {
    await this.tournaments.update(auth.user, id, parseBody(updateTournamentRequestSchema, body));
    return ok;
  }

  @Post(':id/publish')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SessionGuard, AdminGuard)
  async publish(@Auth() auth: AuthContext, @Param('id') id: string): Promise<OkResponse> {
    await this.tournaments.publish(auth.user, id);
    return ok;
  }

  @Post(':id/open-check-in')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SessionGuard, AdminGuard)
  async openCheckIn(@Auth() auth: AuthContext, @Param('id') id: string): Promise<OkResponse> {
    await this.tournaments.openCheckIn(auth.user, id);
    return ok;
  }

  @Post(':id/start')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SessionGuard, AdminGuard)
  async start(@Auth() auth: AuthContext, @Param('id') id: string): Promise<OkResponse> {
    await this.tournaments.start(auth.user, id);
    return ok;
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SessionGuard, AdminGuard)
  async cancel(@Auth() auth: AuthContext, @Param('id') id: string): Promise<OkResponse> {
    await this.tournaments.cancel(auth.user, id);
    return ok;
  }

  @Delete(':id/registrations/:registrationId')
  @UseGuards(SessionGuard, AdminGuard)
  async removeRegistration(
    @Auth() auth: AuthContext,
    @Param() params: unknown,
  ): Promise<OkResponse> {
    const { id, registrationId } = parseBody(registrationParams, params);
    await this.tournaments.removeRegistration(auth.user, id, registrationId);
    return ok;
  }

  @Put(':id/registrations/:registrationId/check-in')
  @UseGuards(SessionGuard, AdminGuard)
  async setCheckIn(
    @Auth() auth: AuthContext,
    @Param() params: unknown,
    @Body() body: unknown,
  ): Promise<OkResponse> {
    const { id, registrationId } = parseBody(registrationParams, params);
    const { checkedIn } = parseBody(checkInBody, body);
    await this.tournaments.setCheckIn(auth.user, id, registrationId, checkedIn);
    return ok;
  }

  /** Looks for the lobby's game in Riot match history and saves its placements. */
  @Post(':id/games/:sequence/lobbies/:lobbyIndex/import')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SessionGuard, AdminGuard)
  async importResult(
    @Auth() auth: AuthContext,
    @Param() params: unknown,
  ): Promise<ImportResultResponse> {
    const { id, sequence, lobbyIndex } = parseBody(resultParams, params);
    return this.importer.importLobby(auth.user, id, sequence, lobbyIndex);
  }

  @Put(':id/games/:sequence/lobbies/:lobbyIndex/result')
  @UseGuards(SessionGuard, AdminGuard)
  async submitResult(
    @Auth() auth: AuthContext,
    @Param() params: unknown,
    @Body() body: unknown,
  ): Promise<OkResponse> {
    const { id, sequence, lobbyIndex } = parseBody(resultParams, params);
    await this.tournaments.submitResult(
      auth.user,
      id,
      sequence,
      lobbyIndex,
      parseBody(lobbyResultRequestSchema, body),
    );
    return ok;
  }

  @Get(':id/audit-log')
  @UseGuards(SessionGuard, AdminGuard)
  auditLog(@Auth() auth: AuthContext, @Param('id') id: string): Promise<AuditLogResponse> {
    return this.tournaments.auditLog(id, auth.user);
  }
}
