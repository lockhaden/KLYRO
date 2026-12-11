import { timingSafeEqual } from 'node:crypto';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Logger,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  type GoogleSignInError,
  type OkResponse,
  type PendingGoogleSignup,
  googleSignupRequestSchema,
} from '@tacticians-arena/contracts';
import type { CookieOptions, Request, Response } from 'express';
import { APP_CONFIG, type AppConfig } from '../config';
import { apiError } from '../common/errors';
import { parseBody } from '../common/zod';
import { GOOGLE_CLIENT, type GoogleClient, authorizationUrl, readIdToken } from './google';
import { GoogleAuthService, PENDING_SIGNUP_TTL_MS } from './google-auth.service';
import { SessionService } from './session';
import { newToken } from './tokens';

/** Holds state, nonce and PKCE verifier between leaving for Google and coming back. */
export const GOOGLE_FLOW_COOKIE = 'ta_google_flow';
/** Holds the pending sign-up token while the player picks a username. */
export const GOOGLE_SIGNUP_COOKIE = 'ta_google_signup';
const FLOW_TTL_MS = 10 * 60 * 1000;
const MINUTE = 60_000;

interface Flow {
  state: string;
  nonce: string;
  verifier: string;
  invite?: string;
}

function readFlow(raw: unknown): Flow | null {
  if (typeof raw !== 'string') return null;
  try {
    const flow = JSON.parse(raw) as Partial<Flow>;
    if (
      typeof flow.state !== 'string' ||
      typeof flow.nonce !== 'string' ||
      typeof flow.verifier !== 'string'
    ) {
      return null;
    }
    return {
      state: flow.state,
      nonce: flow.nonce,
      verifier: flow.verifier,
      invite: typeof flow.invite === 'string' ? flow.invite : undefined,
    };
  } catch {
    return null;
  }
}

function sameString(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * "Continue with Google". The browser reaches these through the web app's
 * /api/v1 proxy, so cookies stay first-party and the redirect URI registered
 * with Google is WEB_BASE_URL/api/v1/auth/google/callback.
 */
@Controller('auth/google')
export class GoogleAuthController {
  private readonly logger = new Logger('GoogleSignIn');

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(GOOGLE_CLIENT) private readonly google: GoogleClient,
    @Inject(GoogleAuthService) private readonly service: GoogleAuthService,
    @Inject(SessionService) private readonly sessions: SessionService,
  ) {}

  /** Sends the browser to Google. ?invite= is carried through to the sign-up form. */
  @Get('start')
  @Throttle({ default: { limit: 20, ttl: 10 * MINUTE } })
  start(@Query('invite') invite: unknown, @Res() res: Response): void {
    const google = this.config.google;
    if (!google) return this.toLogin(res, 'google_off');
    const flow: Flow = {
      state: newToken(),
      nonce: newToken(),
      verifier: newToken(),
      ...(typeof invite === 'string' && invite.length <= 64 && { invite }),
    };
    res.cookie(GOOGLE_FLOW_COOKIE, JSON.stringify(flow), {
      ...this.cookieOptions(),
      maxAge: FLOW_TTL_MS,
    });
    res.redirect(
      HttpStatus.FOUND,
      authorizationUrl({
        clientId: google.clientId,
        redirectUri: this.redirectUri(),
        state: flow.state,
        nonce: flow.nonce,
        codeVerifier: flow.verifier,
      }),
    );
  }

  /** Google sends the browser back here with a code, or an error if the player said no. */
  @Get('callback')
  @Throttle({ default: { limit: 20, ttl: 10 * MINUTE } })
  async callback(
    @Query() query: Record<string, unknown>,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const google = this.config.google;
    if (!google) return this.toLogin(res, 'google_off');
    const flow = readFlow(req.cookies?.[GOOGLE_FLOW_COOKIE]);
    res.clearCookie(GOOGLE_FLOW_COOKIE, this.cookieOptions());
    // The state must match the cookie set by /start in this browser, so
    // nobody can finish a sign-in that someone else started.
    if (!flow || typeof query.state !== 'string' || !sameString(query.state, flow.state)) {
      return this.toLogin(res, 'google_failed');
    }
    if (typeof query.code !== 'string') return this.toLogin(res, 'google_cancelled');

    let outcome;
    try {
      const idToken = await this.google.exchangeCode({
        code: query.code,
        codeVerifier: flow.verifier,
        redirectUri: this.redirectUri(),
      });
      const profile = readIdToken(idToken, { clientId: google.clientId, nonce: flow.nonce });
      outcome = await this.service.signIn(profile);
    } catch (error) {
      this.logger.warn(`Google sign-in failed: ${String(error)}`);
      return this.toLogin(res, 'google_failed');
    }

    if (outcome.kind === 'refused') return this.toLogin(res, outcome.error);
    if (outcome.kind === 'needs_username') {
      res.cookie(GOOGLE_SIGNUP_COOKIE, outcome.token, {
        ...this.cookieOptions(),
        maxAge: PENDING_SIGNUP_TTL_MS,
      });
      const invite = flow.invite ? `?invite=${encodeURIComponent(flow.invite)}` : '';
      return res.redirect(HttpStatus.FOUND, `${this.config.webBaseUrl}/signup/google${invite}`);
    }
    await this.sessions.start(res, outcome.user.id, req.headers['user-agent']);
    res.redirect(HttpStatus.FOUND, `${this.config.webBaseUrl}/profile`);
  }

  /** The Google sign-up waiting for a username in this browser. */
  @Get('pending')
  async pending(@Req() req: Request): Promise<PendingGoogleSignup> {
    const pending = await this.service.pending(req.cookies?.[GOOGLE_SIGNUP_COOKIE]);
    if (!pending) {
      throw apiError(
        HttpStatus.NOT_FOUND,
        'google_signup_expired',
        'Your Google sign-up timed out. Continue with Google again.',
      );
    }
    return pending;
  }

  /** Picks the username (and invite code) and creates the account. */
  @Post('complete')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 10 * MINUTE } })
  async complete(
    @Body() body: unknown,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<OkResponse> {
    const user = await this.service.complete(
      req.cookies?.[GOOGLE_SIGNUP_COOKIE],
      parseBody(googleSignupRequestSchema, body),
    );
    res.clearCookie(GOOGLE_SIGNUP_COOKIE, this.cookieOptions());
    await this.sessions.start(res, user.id, req.headers['user-agent']);
    return { ok: true };
  }

  private redirectUri(): string {
    return `${this.config.webBaseUrl}/api/v1/auth/google/callback`;
  }

  private toLogin(res: Response, error: GoogleSignInError): void {
    res.redirect(HttpStatus.FOUND, `${this.config.webBaseUrl}/login?error=${error}`);
  }

  private cookieOptions(): CookieOptions {
    return { httpOnly: true, sameSite: 'lax', secure: this.config.cookieSecure, path: '/' };
  }
}
