import { Module } from '@nestjs/common';
import { ConfigController } from './config.controller';
import { HealthController } from './health.controller';

@Module({
  controllers: [HealthController, ConfigController],
})
export class HealthModule {}
