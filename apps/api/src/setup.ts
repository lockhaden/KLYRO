import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import type { AppConfig } from './config';
import { originCheck } from './common/origin';

/** Middleware and settings shared by main.ts and the tests. */
export function configureApp(app: NestExpressApplication, config: AppConfig): INestApplication {
  // The web app proxies /api/v1 to us from the same machine. Trusting its
  // X-Forwarded-For lets rate limits count each player, not the proxy. Next.js
  // passes a client-sent X-Forwarded-For through unchanged, so a deployment
  // must put an edge proxy in front that overwrites it (see docs/architecture.md).
  app.set('trust proxy', config.trustProxy);
  app.use(cookieParser());
  app.use(originCheck(config.webOrigins));
  app.setGlobalPrefix('v1');
  return app;
}
