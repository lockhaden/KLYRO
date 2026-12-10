import { type CanActivate, type ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { apiError } from '../common/errors';
import type { AuthContext } from '../auth/session';

/** Runs after SessionGuard; requires the ADMIN role. */
@Injectable()
export class AdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const auth = context.switchToHttp().getRequest<{ auth?: AuthContext }>().auth;
    if (!auth?.user.roles.includes('ADMIN')) {
      throw apiError(HttpStatus.FORBIDDEN, 'admins_only', 'Only admins can do this.');
    }
    return true;
  }
}
