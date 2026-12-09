import {
  createParamDecorator,
  type CanActivate,
  type ExecutionContext,
  HttpStatus,
  Inject,
  Injectable,
} from '@nestjs/common';
import type { PrismaClient, Session, User } from '@tacticians-arena/db';
import type { CookieOptions, Request, Response } from 'express';
import { APP_CONFIG, type AppConfig } from '../config';
import { apiError } from '../common/errors';
import { PRISMA } from '../prisma/prisma.module';
import {
  SESSION_COOKIE,
  SESSION_TOUCH_INTERVAL_MS,
  SESSION_TTL_MS,
  hashToken,
  newToken,
} from './tokens';

export interface AuthContext {
  user: User;
  session: Session;
}

type AuthedRequest = Request & { auth?: AuthContext };

@Injectable()
export class SessionService {
  constructor(
    @Inject(PRISMA) private readonly prisma: PrismaClient,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /** Creates a session and sets its cookie. A new token every login, so a planted cookie is useless. */
  async start(res: Response, userId: string, userAgent: string | undefined): Promise<void> {
    const token = newToken();
    await this.prisma.session.create({
      data: {
        userId,
        tokenHash: hashToken(token),
        userAgent: userAgent?.slice(0, 512),
        expiresAt: new Date(Date.now() + SESSION_TTL_MS),
      },
    });
    res.cookie(SESSION_COOKIE, token, { ...this.cookieOptions(), maxAge: SESSION_TTL_MS });
  }

  clearCookie(res: Response): void {
    res.clearCookie(SESSION_COOKIE, this.cookieOptions());
  }

  async resolve(req: Request): Promise<AuthContext | null> {
    const token: unknown = req.cookies?.[SESSION_COOKIE];
    if (typeof token !== 'string' || token.length === 0) return null;
    const session = await this.prisma.session.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { user: true },
    });
    if (!session) return null;
    const now = Date.now();
    if (session.expiresAt.getTime() <= now) {
      await this.prisma.session.deleteMany({ where: { id: session.id } });
      return null;
    }
    if (now - session.lastSeenAt.getTime() > SESSION_TOUCH_INTERVAL_MS) {
      await this.prisma.session.update({
        where: { id: session.id },
        data: { lastSeenAt: new Date(now) },
      });
    }
    const { user, ...rest } = session;
    return { user, session: rest };
  }

  private cookieOptions(): CookieOptions {
    return { httpOnly: true, sameSite: 'lax', secure: this.config.cookieSecure, path: '/' };
  }
}

/** Requires a signed-in user; puts it on the request for @Auth(). */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(@Inject(SessionService) private readonly sessions: SessionService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const auth = await this.sessions.resolve(req);
    if (!auth) throw apiError(HttpStatus.UNAUTHORIZED, 'not_signed_in', 'Sign in to continue.');
    req.auth = auth;
    return true;
  }
}

/** The signed-in user and session. Use with @UseGuards(SessionGuard). */
export const Auth = createParamDecorator((_data: unknown, context: ExecutionContext) => {
  const auth = context.switchToHttp().getRequest<AuthedRequest>().auth;
  if (!auth) throw new Error('@Auth() used without SessionGuard');
  return auth;
});
