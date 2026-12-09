import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { loadConfig } from './config';
import { configureApp } from './setup';
import { loadDotEnv } from './env';

async function bootstrap(): Promise<void> {
  const envFile = loadDotEnv();
  const config = loadConfig();
  const logger = new Logger('Startup');
  logger.log(
    envFile ? `Settings from ${envFile} and the environment` : 'Settings from the environment',
  );
  logger.log(
    config.riotApiKey
      ? 'Riot API: on (RIOT_API_KEY is set)'
      : 'Riot API: off (no RIOT_API_KEY). Riot ID checks fall back to admins.',
  );
  const app = await NestFactory.create<NestExpressApplication>(AppModule.with(config));
  configureApp(app, config);
  app.enableShutdownHooks();
  const port = Number(process.env.API_PORT ?? 4000);
  await app.listen(port);
}

void bootstrap();
