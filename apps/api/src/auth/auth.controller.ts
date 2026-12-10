import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  type OkResponse,
  changePasswordRequestSchema,
  forgotPasswordRequestSchema,
  loginRequestSchema,
  registerRequestSchema,
  resetPasswordRequestSchema,
  verifyEmailRequestSchema,
} from '@tacticians-arena/contracts';
import type { PrismaClient } from '@tacticians-arena/db';
import type { Request, Response } from 'express';
import { apiError } from '../common/errors';
import { parseBody } from '../common/zod';
import { PRISMA } from '../prisma/prisma.module';
import { AuthService } from './auth.service';
import { Auth, type AuthContext, SessionGuard, SessionService } from './session';

const OK: OkResponse = { ok: true };
const MINUTE = 60_000;

@Controller('auth')
export class AuthController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(SessionService) private readonly sessions: SessionService,
    @Inject(PRISMA) private readonly prisma: PrismaClient,
  ) {}

  /** 202: the account may or may not be new; the client tells the user to check their email. */
  @Post('register')
  @HttpCode(HttpStatus.ACCEPTED)
  @Throttle({ default: { limit: 5, ttl: 10 * MINUTE } })
  async register(@Body() body: unknown): Promise<OkResponse> {
    await this.auth.register(parseBody(registerRequestSchema, body));
    return OK;
  }

  /** Unverified accounts get 403 email_not_verified and a new link instead of a session. */
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 5 * MINUTE }, account: { limit: 10, ttl: 15 * MINUTE } })
  async login(
    @Body() body: unknown,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<OkResponse> {
    const input = parseBody(loginRequestSchema, body);
    const user = await this.auth.checkCredentials(input.email, input.password);
    if (!user) {
      throw apiError(
        HttpStatus.UNAUTHORIZED,
        'invalid_credentials',
        'That email and password do not match an account.',
      );
    }
    if (!user.emailVerifiedAt) {
      await this.auth.remindToVerify(user);
      throw apiError(
        HttpStatus.FORBIDDEN,
        'email_not_verified',
        `Confirm your email before you sign in. We sent a link to ${user.email}. Open it, then sign in again.`,
      );
    }
    await this.sessions.start(res, user.id, req.headers['user-agent']);
    return OK;
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SessionGuard)
  async logout(
    @Auth() auth: AuthContext,
    @Res({ passthrough: true }) res: Response,
  ): Promise<OkResponse> {
    await this.prisma.session.deleteMany({ where: { id: auth.session.id } });
    this.sessions.clearCookie(res);
    return OK;
  }

  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 20, ttl: 10 * MINUTE } })
  async verifyEmail(@Body() body: unknown): Promise<OkResponse> {
    await this.auth.verifyEmail(parseBody(verifyEmailRequestSchema, body).token);
    return OK;
  }

  @Post('resend-verification')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SessionGuard)
  @Throttle({ default: { limit: 3, ttl: 10 * MINUTE } })
  async resendVerification(@Auth() auth: AuthContext): Promise<OkResponse> {
    await this.auth.resendVerification(auth.user);
    return OK;
  }

  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 3, ttl: 10 * MINUTE }, account: { limit: 3, ttl: 60 * MINUTE } })
  async forgotPassword(@Body() body: unknown): Promise<OkResponse> {
    await this.auth.forgotPassword(parseBody(forgotPasswordRequestSchema, body).email);
    return OK;
  }

  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 10 * MINUTE } })
  async resetPassword(@Body() body: unknown): Promise<OkResponse> {
    await this.auth.resetPassword(parseBody(resetPasswordRequestSchema, body));
    return OK;
  }

  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SessionGuard)
  @Throttle({ default: { limit: 10, ttl: 10 * MINUTE } })
  async changePassword(@Auth() auth: AuthContext, @Body() body: unknown): Promise<OkResponse> {
    await this.auth.changePassword(
      auth.user,
      auth.session.id,
      parseBody(changePasswordRequestSchema, body),
    );
    return OK;
  }
}
