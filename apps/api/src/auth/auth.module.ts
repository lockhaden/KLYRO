import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { InvitesService } from './invites.service';
import { SessionGuard, SessionService } from './session';

@Module({
  controllers: [AuthController],
  providers: [AuthService, InvitesService, SessionService, SessionGuard],
  exports: [InvitesService, SessionService, SessionGuard],
})
export class AuthModule {}
