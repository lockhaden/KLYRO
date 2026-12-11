import { Module } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../config';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { CleanupService } from './cleanup.service';
import { GOOGLE_CLIENT, GoogleSignInError, HttpGoogleClient } from './google';
import { GoogleAuthController } from './google-auth.controller';
import { GoogleAuthService } from './google-auth.service';
import { InvitesService } from './invites.service';
import { SessionGuard, SessionService } from './session';

@Module({
  controllers: [AuthController, GoogleAuthController],
  providers: [
    AuthService,
    CleanupService,
    GoogleAuthService,
    InvitesService,
    SessionService,
    SessionGuard,
    {
      provide: GOOGLE_CLIENT,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) =>
        config.google
          ? new HttpGoogleClient(config.google.clientId, config.google.clientSecret)
          : {
              exchangeCode: () => Promise.reject(new GoogleSignInError('Google sign-in is off')),
            },
    },
  ],
  exports: [InvitesService, SessionService, SessionGuard],
})
export class AuthModule {}
