import {
  ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { ErrorResponse } from '@tacticians-arena/contracts';
import type { Response } from 'express';

/** Throws an HttpException with a stable machine-readable code. */
export function apiError(
  status: HttpStatus,
  code: string,
  message: string,
  fieldErrors?: Record<string, string[]>,
): HttpException {
  return new HttpException({ code, message, fieldErrors }, status);
}

const DEFAULT_CODES: Record<number, string> = {
  400: 'bad_request',
  401: 'unauthorized',
  403: 'forbidden',
  404: 'not_found',
  409: 'conflict',
  429: 'too_many_requests',
};

/** Shapes every error as ErrorResponse from packages/contracts. */
@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger('Error');

  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    let body: ErrorResponse;
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const raw = exception.getResponse();
      const obj = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
      body = {
        statusCode: status,
        code: typeof obj.code === 'string' ? obj.code : (DEFAULT_CODES[status] ?? 'error'),
        message:
          typeof obj.message === 'string'
            ? obj.message
            : typeof raw === 'string'
              ? raw
              : exception.message,
        ...(obj.fieldErrors ? { fieldErrors: obj.fieldErrors as Record<string, string[]> } : {}),
      };
    } else {
      this.logger.error(
        exception instanceof Error ? (exception.stack ?? exception.message) : exception,
      );
      body = { statusCode: 500, code: 'internal_error', message: 'Something went wrong.' };
    }
    res.status(body.statusCode).json(body);
  }
}

/** True for Prisma unique-constraint violations, optionally on a given column. */
export function isUniqueViolation(error: unknown, field?: string): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const e = error as { code?: string; meta?: { target?: unknown; driverAdapterError?: unknown } };
  if (e.code !== 'P2002') return false;
  if (!field) return true;
  return JSON.stringify(e.meta ?? {}).includes(field);
}
