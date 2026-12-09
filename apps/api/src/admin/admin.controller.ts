import {
  type CanActivate,
  Controller,
  type ExecutionContext,
  HttpCode,
  HttpStatus,
  Inject,
  Injectable,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { type OkResponse } from '@tacticians-arena/contracts';
import { z } from 'zod';
import { apiError } from '../common/errors';
import { parseBody } from '../common/zod';
import { SessionGuard, type AuthContext } from '../auth/session';
import { RiotVerificationService } from '../riot/riot-verification.service';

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

const userIdSchema = z.object({ userId: z.uuid() });

@Controller('admin')
@UseGuards(SessionGuard, AdminGuard)
export class AdminController {
  constructor(
    @Inject(RiotVerificationService) private readonly riotChecks: RiotVerificationService,
  ) {}

  /** Manual Riot ID confirmation, for when the icon check can't be used. */
  @Post('users/:userId/riot-account/verify')
  @HttpCode(HttpStatus.OK)
  async verifyRiotAccount(@Param() params: unknown): Promise<OkResponse> {
    await this.riotChecks.adminConfirm(parseBody(userIdSchema, params).userId);
    return { ok: true };
  }
}
