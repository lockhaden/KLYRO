import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  type AdminUserListResponse,
  type Invite,
  type InviteListResponse,
  type OkResponse,
  type RiotStatusResponse,
  adminUserSearchSchema,
  createInviteRequestSchema,
} from '@tacticians-arena/contracts';
import type { PrismaClient } from '@tacticians-arena/db';
import { PRISMA } from '../prisma/prisma.module';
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
    @Inject(PRISMA) private readonly prisma: PrismaClient,
  ) {}

  /** Finds accounts by part of a username or email, e.g. to confirm a Riot ID by hand. */
  @Get('users')
  async searchUsers(@Query() query: unknown): Promise<AdminUserListResponse> {
    const q = parseBody(adminUserSearchSchema, query).q.toLowerCase();
    const users = await this.prisma.user.findMany({
      where: { OR: [{ usernameNormalized: { contains: q } }, { email: { contains: q } }] },
      include: { riotAccount: true },
      orderBy: { usernameNormalized: 'asc' },
      take: 20,
    });
    return {
      users: users.map((u) => ({
        id: u.id,
        username: u.username,
        email: u.email,
        riotAccount: u.riotAccount && {
          riotId: `${u.riotAccount.gameName}#${u.riotAccount.tagLine}`,
          platform: u.riotAccount.platform,
          verified: u.riotAccount.verifiedAt !== null,
          verificationMethod: u.riotAccount.verificationMethod,
        },
      })),
    };
  }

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
  async verifyRiotAccount(
    @Auth() auth: AuthContext,
    @Param() params: unknown,
  ): Promise<OkResponse> {
    await this.riotChecks.adminConfirm(auth.user, parseBody(userIdSchema, params).userId);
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
