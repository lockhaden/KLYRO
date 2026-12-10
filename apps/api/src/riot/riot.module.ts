import { Global, Module } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../config';
import { DisabledRiotClient, HttpRiotClient, RIOT_CLIENT } from './riot-client';

@Global()
@Module({
  providers: [
    {
      provide: RIOT_CLIENT,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) =>
        config.riotApiKey
          ? new HttpRiotClient(config.riotApiKey, { rateLimits: config.riotRateLimits })
          : new DisabledRiotClient(),
    },
  ],
  exports: [RIOT_CLIENT],
})
export class RiotModule {}
