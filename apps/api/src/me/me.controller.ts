import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Patch,
  Post,
  Put,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  type MeResponse,
  type OkResponse,
  deleteAccountRequestSchema,
  riotAccountRequestSchema,
  updateProfileRequestSchema,
} from '@tacticians-arena/contracts';
import type { Response } from 'express';
import { parseBody } from '../common/zod';
import { Auth, type AuthContext, SessionGuard, SessionService } from '../auth/session';
import { MeService } from './me.service';
import { RiotVerificationService } from '../riot/riot-verification.service';
import { Throttle } from '@nestjs/throttler';

@Controller('me')
@UseGuards(SessionGuard)
export class MeController {
  constructor(
    @Inject(MeService) private readonly me: MeService,
    @Inject(SessionService) private readonly sessions: SessionService,
    @Inject(RiotVerificationService) private readonly riotChecks: RiotVerificationService,
  ) {}

  @Get()
  get(@Auth() auth: AuthContext): Promise<MeResponse> {
    return this.me.view(auth.user.id);
  }

  @Patch()
  update(@Auth() auth: AuthContext, @Body() body: unknown): Promise<MeResponse> {
    return this.me.updateProfile(auth.user.id, parseBody(updateProfileRequestSchema, body));
  }

  @Put('riot-account')
  setRiotAccount(@Auth() auth: AuthContext, @Body() body: unknown): Promise<MeResponse> {
    return this.me.setRiotAccount(auth.user.id, parseBody(riotAccountRequestSchema, body));
  }

  @Delete('riot-account')
  removeRiotAccount(@Auth() auth: AuthContext): Promise<MeResponse> {
    return this.me.removeRiotAccount(auth.user.id);
  }

  /** Starts the icon check: the response's riotAccount.pendingCheck names the icon. */
  @Post('riot-account/check')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 10 * 60_000 } })
  async startRiotCheck(@Auth() auth: AuthContext): Promise<MeResponse> {
    await this.riotChecks.startIconCheck(auth.user.id);
    return this.me.view(auth.user.id);
  }

  /** Reads the player's icon from Riot and confirms the Riot ID if it matches. */
  @Post('riot-account/check/confirm')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 20, ttl: 10 * 60_000 } })
  async finishRiotCheck(@Auth() auth: AuthContext): Promise<MeResponse> {
    await this.riotChecks.finishIconCheck(auth.user.id);
    return this.me.view(auth.user.id);
  }

  /** Paused: only admins host tournaments for now (see MeService.becomeOrganizer). */
  @Post('organizer')
  @HttpCode(HttpStatus.OK)
  becomeOrganizer(@Auth() auth: AuthContext): Promise<MeResponse> {
    return this.me.becomeOrganizer(auth.user);
  }

  /** Deletes the account and everything tied to it, as the privacy policy promises. */
  @Delete()
  async deleteAccount(
    @Auth() auth: AuthContext,
    @Body() body: unknown,
    @Res({ passthrough: true }) res: Response,
  ): Promise<OkResponse> {
    await this.me.deleteAccount(auth.user, parseBody(deleteAccountRequestSchema, body));
    this.sessions.clearCookie(res);
    return { ok: true };
  }
}
