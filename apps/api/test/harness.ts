import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { createPrismaClient, type PrismaClient } from '@tacticians-arena/db';
import { AppModule } from '../src/app.module';
import { loadConfig, type AppConfig } from '../src/config';
import { MAILER, type MemoryMailer } from '../src/mail/mailer';
import { configureApp } from '../src/setup';

export const WEB = 'http://localhost:3000';

export interface Harness {
  baseUrl: string;
  prisma: PrismaClient;
  mail: MemoryMailer;
  close(): Promise<void>;
  reset(): Promise<void>;
}

export async function startApp(
  databaseUrl: string,
  overrides: Partial<AppConfig> = {},
): Promise<Harness> {
  const config: AppConfig = {
    ...loadConfig({}),
    databaseUrl,
    webBaseUrl: WEB,
    webOrigins: [WEB],
    mail: { transport: 'memory', host: '', port: 0, from: 'test@example.com' },
    throttle: false,
    ...overrides,
  };
  const app = await NestFactory.create<NestExpressApplication>(AppModule.with(config), {
    logger: false,
  });
  configureApp(app, config);
  await app.listen(0, '127.0.0.1');
  const address = app.getHttpServer().address() as { port: number };
  const prisma = createPrismaClient(databaseUrl);
  const mail = app.get<MemoryMailer>(MAILER);
  return {
    baseUrl: `http://127.0.0.1:${address.port}/v1`,
    prisma,
    mail,
    async close() {
      await prisma.$disconnect();
      await app.close();
    },
    async reset() {
      await prisma.$executeRawUnsafe('TRUNCATE TABLE users CASCADE');
      mail.outbox.length = 0;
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
