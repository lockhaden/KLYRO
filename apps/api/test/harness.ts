import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { createPrismaClient, type PrismaClient } from '@tacticians-arena/db';
import { AppModule } from '../src/app.module';
import { loadConfig, type AppConfig } from '../src/config';
import { MAILER, type MemoryMailer } from '../src/mail/mailer';
import { configureApp } from '../src/setup';
import { RIOT_CLIENT, type RiotClient } from '../src/riot/riot-client';
import { PICK_INDEX } from '../src/riot/riot-verification.service';
import { FakeRiotClient } from './fake-riot';
import { SESSION_COOKIE, hashToken, newToken } from '../src/auth/tokens';
import { PRISMA } from '../src/prisma/prisma.module';
import { GOOGLE_CLIENT, type GoogleClient } from '../src/auth/google';

/**
 * A verified user with a live session, created straight in the database: much
 * faster than signing up when a test needs many players. Returns the session token.
 */
export async function seedUser(
  prisma: PrismaClient,
  username: string,
  roles: Array<'PLAYER' | 'ADMIN'> = ['PLAYER'],
): Promise<{ id: string; token: string }> {
  const user = await prisma.user.create({
    data: {
      email: `${username.toLowerCase()}@example.com`,
      username,
      usernameNormalized: username.toLowerCase(),
      termsAcceptedAt: new Date(),
      emailVerifiedAt: new Date(),
      roles,
    },
  });
  const token = newToken();
  await prisma.session.create({
    data: {
      userId: user.id,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + 3_600_000),
    },
  });
  return { id: user.id, token };
}

export const WEB = 'http://localhost:3000';

export interface Harness {
  baseUrl: string;
  prisma: PrismaClient;
  mail: MemoryMailer;
  riot: FakeRiotClient;
  /** A provider from the running app, such as a service to call directly. */
  get<T>(token: unknown): T;
  close(): Promise<void>;
  reset(): Promise<void>;
}

export async function startApp(
  databaseUrl: string,
  overrides: Partial<AppConfig> = {},
  riot: RiotClient = new FakeRiotClient(),
  /** The app's own database client, e.g. one that counts queries. */
  appPrisma?: PrismaClient,
  /** Stands in for Google's token endpoint. */
  google?: GoogleClient,
): Promise<Harness> {
  const config: AppConfig = {
    ...loadConfig({}),
    databaseUrl,
    webBaseUrl: WEB,
    webOrigins: [WEB],
    mail: { transport: 'memory', host: '', port: 0, from: 'test@example.com' },
    throttle: false,
    resultImportIntervalMs: 0,
    cleanupIntervalMs: 0,
    ...overrides,
  };
  let builder = Test.createTestingModule({ imports: [AppModule.with(config)] })
    .overrideProvider(RIOT_CLIENT)
    .useValue(riot)
    // Always the first allowed icon, so tests know which one is asked for.
    .overrideProvider(PICK_INDEX)
    .useValue(() => 0);
  if (google) builder = builder.overrideProvider(GOOGLE_CLIENT).useValue(google);
  if (appPrisma) builder = builder.overrideProvider(PRISMA).useValue(appPrisma);
  const moduleRef = await builder.compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
  configureApp(app, config);
  await app.listen(0, '127.0.0.1');
  const address = app.getHttpServer().address() as { port: number };
  const prisma = createPrismaClient(databaseUrl);
  const mail = app.get<MemoryMailer>(MAILER);
  return {
    baseUrl: `http://127.0.0.1:${address.port}/v1`,
    prisma,
    mail,
    riot: riot as FakeRiotClient,
    get: <T>(token: unknown) => app.get<T>(token as never),
    async close() {
      await prisma.$disconnect();
      await app.close();
    },
    async reset() {
      await prisma.$executeRawUnsafe(
        'TRUNCATE TABLE users, riot_tft_matches, pending_external_signups CASCADE',
      );
      mail.outbox.length = 0;
      if (riot instanceof FakeRiotClient) riot.clear();
    },
  };
}

/** A tiny browser: keeps cookies, sends our Origin, parses JSON. */
export class Client {
  private cookie: string | undefined;
  constructor(
    private readonly baseUrl: string,
    private readonly origin: string | null = WEB,
  ) {}

  get hasSession(): boolean {
    return this.cookie !== undefined;
  }

  /** Uses a session token minted directly in the database (see seedUser). */
  useSession(token: string): this {
    this.cookie = `${SESSION_COOKIE}=${token}`;
    return this;
  }

  async call<T = any>(
    method: string,
    path: string,
    body?: unknown,
    headers: Record<string, string> = {},
  ): Promise<{ status: number; body: T; setCookie: string | null }> {
    const res = await fetch(this.baseUrl + path, {
      method,
      headers: {
        ...(body !== undefined && { 'content-type': 'application/json' }),
        ...(this.origin && { origin: this.origin }),
        ...(this.cookie && { cookie: this.cookie }),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) {
      const [pair] = setCookie.split(';');
      const value = pair?.split('=')[1];
      this.cookie = value ? pair : undefined;
    }
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null, setCookie };
  }
}

/** Pulls the token out of the newest email to an address that has a link in it. */
export function tokenFromMail(mail: MemoryMailer, to: string, path: string): string {
  const message = [...mail.outbox].reverse().find((m) => m.to === to && m.text.includes(path));
  const match = message?.text.match(/token=([A-Za-z0-9_-]{43})/);
  if (!match?.[1]) throw new Error(`No ${path} email to ${to}`);
  return match[1];
}

/** Lets fire-and-forget emails land in the outbox. */
export const flush = () => new Promise((resolve) => setTimeout(resolve, 20));
