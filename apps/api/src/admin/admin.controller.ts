import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { type OkResponse, type RiotStatusResponse } from '@tacticians-arena/contracts';
import { z } from 'zod';
import { parseBody } from '../common/zod';
import { SessionGuard } from '../auth/session';
import { RIOT_CLIENT, type RiotClient } from '../riot/riot-client';
import { RiotVerificationService } from '../riot/riot-verification.service';
import { AdminGuard } from './admin.guard';

const userIdSchema = z.object({ userId: z.uuid() });

@Controller('admin')
@UseGuards(SessionGuard, AdminGuard)
export class AdminController {
  constructor(
    @Inject(RiotVerificationService) private readonly riotChecks: RiotVerificationService,
    @Inject(RIOT_CLIENT) private readonly riot: RiotClient,
  ) {}

  /** Whether the Riot key works, for the warning on /organize. */
  @Get('riot-status')
  riotStatus(): RiotStatusResponse {
    const { state, at } = this.riot.keyStatus();
    return {
      configured: this.riot.enabled,
      state,
      at: at === null ? null : new Date(at).toISOString(),
    };
  }

  /** Manual Riot ID confirmation, for when the icon check can't be used. */
  @Post('users/:userId/riot-account/verify')
  @HttpCode(HttpStatus.OK)
  async verifyRiotAccount(@Param() params: unknown): Promise<OkResponse> {
    await this.riotChecks.adminConfirm(parseBody(userIdSchema, params).userId);
    return { ok: true };
  }
}
