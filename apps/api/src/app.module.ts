import { type DynamicModule, Global, Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { APP_CONFIG, type AppConfig } from './config';
import { ErrorFilter } from './common/errors';
import { HealthModule } from './health/health.module';
import { PrismaModule } from './prisma/prisma.module';
import { MailModule } from './mail/mail.module';
import { AuthModule } from './auth/auth.module';
import { MeModule } from './me/me.module';
import { RiotModule } from './riot/riot.module';
import { AdminModule } from './admin/admin.module';
import { TournamentsModule } from './tournaments/tournaments.module';

function emailKey(body: unknown): string {
  const email = (body as { email?: unknown } | undefined)?.email;
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

@Global()
@Module({})
class ConfigModule {
  static with(config: AppConfig): DynamicModule {
    return {
      module: ConfigModule,
      providers: [{ provide: APP_CONFIG, useValue: config }],
      exports: [APP_CONFIG],
    };
  }
}

/**
 * Root module. Domain modules (competitions, matches, teams, organizations,
 * leagues, riot, notifications, moderation, admin) are added as their epics
 * start. See docs/architecture.md.
 */
@Module({})
export class AppModule {
  static with(config: AppConfig): DynamicModule {
    return {
      module: AppModule,
      imports: [
        ConfigModule.with(config),
        ThrottlerModule.forRoot({
          throttlers: [
            // Per client address. Behind the web proxy this relies on
            // X-Forwarded-For, which a client can forge unless the edge proxy
            // overwrites it, so it is not the only line of defence.
            { name: 'default', ttl: 60_000, limit: 120 },
            // Per target account, for requests that name an email: caps
            // password guessing however many addresses an attacker uses.
            {
              name: 'account',
              ttl: 15 * 60_000,
              limit: 30,
              getTracker: (req: Record<string, any>) => emailKey(req.body),
              skipIf: (ctx) =>
                !config.throttle || emailKey(ctx.switchToHttp().getRequest().body) === '',
            },
          ],
          skipIf: () => !config.throttle,
        }),
        PrismaModule,
        MailModule,
        HealthModule,
        AuthModule,
        RiotModule,
        MeModule,
        AdminModule,
        TournamentsModule,
      ],
      providers: [
        { provide: APP_GUARD, useClass: ThrottlerGuard },
        { provide: APP_FILTER, useClass: ErrorFilter },
      ],
    };
  }
}
