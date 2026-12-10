import { z } from 'zod';

/** Response of GET /v1/health. */
export const healthResponseSchema = z.object({
  status: z.literal('ok'),
  service: z.string(),
});
export type HealthResponse = z.infer<typeof healthResponseSchema>;

export * from './accounts.js';
export * from './tournaments.js';
export * from './admin.js';
export * from './config.js';
export * from './time.js';
