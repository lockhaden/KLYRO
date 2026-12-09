import 'reflect-metadata';
import { describe, expect, it } from 'vitest';
import { healthResponseSchema } from '@tacticians-arena/contracts';
import { HealthController } from './health.controller';

describe('HealthController', () => {
  it('returns a response that matches the shared contract', () => {
    const body = new HealthController().check();
    expect(healthResponseSchema.parse(body)).toEqual({ status: 'ok', service: 'api' });
  });
});
