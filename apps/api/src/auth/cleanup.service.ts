import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import type { PrismaClient } from '@tacticians-arena/db';
import { APP_CONFIG, type AppConfig } from '../config';
import { PRISMA } from '../prisma/prisma.module';

/** First run a minute after start: the API restarts daily while Riot keys are dev keys. */
const FIRST_RUN_DELAY_MS = 60_000;

/** Deletes expired sessions, emailed-link tokens and unfinished Google sign-ups, once at start and then every day. */
@Injectable()
export class CleanupService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('Cleanup');
  private timers: NodeJS.Timeout[] = [];

  constructor(
    @Inject(PRISMA) private readonly prisma: PrismaClient,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  onModuleInit(): void {
    if (this.config.cleanupIntervalMs <= 0) return;
    const run = () =>
      void this.run().catch((error) => this.logger.warn(`Cleanup failed: ${String(error)}`));
    this.timers = [
      setTimeout(run, FIRST_RUN_DELAY_MS),
      setInterval(run, this.config.cleanupIntervalMs),
    ];
    for (const t of this.timers) t.unref();
  }

  onModuleDestroy(): void {
    for (const t of this.timers) clearTimeout(t);
  }

  async run(
    now = new Date(),
  ): Promise<{ sessions: number; verifications: number; resets: number }> {
    const expired = { expiresAt: { lt: now } };
    const [sessions, verifications, resets] = await this.prisma.$transaction([
      this.prisma.session.deleteMany({ where: expired }),
      this.prisma.emailVerificationToken.deleteMany({ where: expired }),
      this.prisma.passwordResetToken.deleteMany({ where: expired }),
      // Google sign-ups abandoned before a username was picked.
      this.prisma.pendingExternalSignup.deleteMany({ where: expired }),
    ]);
    const counts = {
      sessions: sessions.count,
      verifications: verifications.count,
      resets: resets.count,
    };
    this.logger.log(
      `Deleted ${counts.sessions} expired sessions, ${counts.verifications} verification links, ${counts.resets} reset links`,
    );
    return counts;
  }
}
