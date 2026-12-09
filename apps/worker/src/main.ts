import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { WorkerModule } from './worker.module';

/**
 * Standalone Nest application context (no HTTP server).
 * Queue processors (Riot sync, standings recalculation, notifications,
 * scheduled check-in, payment webhooks) are registered here as their epics start.
 */
async function bootstrap(): Promise<void> {
  const app = await NestFactory.createApplicationContext(WorkerModule);
  app.enableShutdownHooks();
  new Logger('Worker').log('Tacticians Arena worker started (no jobs registered yet)');
}

void bootstrap();
