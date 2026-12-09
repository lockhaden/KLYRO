import { BadRequestException } from '@nestjs/common';
import type { z } from 'zod';

/** Parses a request body against a contract schema; 400 with field errors if it fails. */
export function parseBody<S extends z.ZodType>(schema: S, body: unknown): z.output<S> {
  const result = schema.safeParse(body ?? {});
  if (result.success) return result.data;
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of result.error.issues) {
    const key = issue.path.join('.') || '_';
    (fieldErrors[key] ??= []).push(issue.message);
  }
  throw new BadRequestException({
    code: 'validation_failed',
    message: 'Some fields need fixing.',
    fieldErrors,
  });
}
