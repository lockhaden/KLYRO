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

@Controller('me')
@UseGuards(SessionGuard)
export class MeController {
  constructor(
    @Inject(MeService) private readonly me: MeService,
    @Inject(SessionService) private readonly sessions: SessionService,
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

  /** Anyone can host tournaments once their email is verified. */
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
