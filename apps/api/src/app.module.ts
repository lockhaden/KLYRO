import { Module } from '@nestjs/common';
import { HealthModule } from './health/health.module';

/**
 * Root module. Domain modules (auth, users, profiles, competitions, matches,
 * teams, organizations, leagues, riot, notifications, billing, moderation, admin)
 * are added here as their epics start. See docs/architecture.md.
 */
@Module({
  imports: [HealthModule],
})
export class AppModule {}
