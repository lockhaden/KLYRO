import type { NextFunction, Request, Response } from 'express';
import type { ErrorResponse } from '@tacticians-arena/contracts';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * CSRF guard. The session cookie is SameSite=Lax, which already blocks most
 * cross-site POSTs; this also refuses any state-changing request whose Origin
 * header is not one of ours. Requests without an Origin (curl, server-side
 * calls) carry no browser cookies by accident, so they pass.
 */
export function originCheck(allowed: string[]) {
  const set = new Set(allowed);
  return (req: Request, res: Response, next: NextFunction): void => {
    const origin = req.headers.origin;
    if (SAFE_METHODS.has(req.method) || origin === undefined || set.has(origin)) {
      next();
      return;
    }
    const body: ErrorResponse = {
      statusCode: 403,
      code: 'bad_origin',
      message: 'Request origin not allowed.',
    };
    res.status(403).json(body);
  };
}
