import { Controller, Get, Inject } from '@nestjs/common';
import type { PublicConfig } from '@tacticians-arena/contracts';
import { APP_CONFIG, type AppConfig } from '../config';

/** Public settings the web app needs before anyone signs in. */
@Controller('config')
export class ConfigController {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  @Get()
  get(): PublicConfig {
    return {
      signupMode: this.config.signupMode,
      feedbackUrl: this.config.feedbackUrl,
      googleSignIn: this.config.google !== null,
    };
  }
}
