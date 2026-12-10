import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  type Invite,
  type InviteListResponse,
  type OkResponse,
  type RiotStatusResponse,
  createInviteRequestSchema,
} from '@tacticians-arena/contracts';
import { z } from 'zod';
import { parseBody } from '../common/zod';
import { Auth, type AuthContext, SessionGuard } from '../auth/session';
import { InvitesService } from '../auth/invites.service';
import { RIOT_CLIENT, type RiotClient } from '../riot/riot-client';
import { RiotVerificationService } from '../riot/riot-verification.service';
import { AdminGuard } from './admin.guard';

const userIdSchema = z.object({ userId: z.uuid() });
const idSchema = z.object({ id: z.uuid() });

@Controller('admin')
@UseGuards(SessionGuard, AdminGuard)
export class AdminController {
  constructor(
    @Inject(RiotVerificationService) private readonly riotChecks: RiotVerificationService,
    @Inject(InvitesService) private readonly invites: InvitesService,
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

  @Get('invites')
  async listInvites(): Promise<InviteListResponse> {
    return { invites: await this.invites.list() };
  }

  @Post('invites')
  createInvite(@Auth() auth: AuthContext, @Body() body: unknown): Promise<Invite> {
    return this.invites.create(auth.user, parseBody(createInviteRequestSchema, body));
  }

  @Post('invites/:id/revoke')
  @HttpCode(HttpStatus.OK)
  revokeInvite(@Auth() auth: AuthContext, @Param() params: unknown): Promise<Invite> {
    return this.invites.revoke(auth.user, parseBody(idSchema, params).id);
  }
}
