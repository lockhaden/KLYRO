import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { GoogleSignupRequest, GoogleSignInError } from '@tacticians-arena/contracts';
import type { PrismaClient, User } from '@tacticians-arena/db';
import { APP_CONFIG, type AppConfig } from '../config';
import { apiError, isUniqueViolation } from '../common/errors';
import { MAILER, type Mailer, sendInBackground } from '../mail/mailer';
import { PRISMA } from '../prisma/prisma.module';
import type { GoogleProfile } from './google';
import { InvitesService } from './invites.service';
import { hashToken, newToken } from './tokens';

/** How long a player has to pick a username after the Google step. */
export const PENDING_SIGNUP_TTL_MS = 30 * 60 * 1000;

export type GoogleOutcome =
  | { kind: 'signed_in'; user: User }
  | { kind: 'needs_username'; token: string }
  | { kind: 'refused'; error: GoogleSignInError };

const noPendingSignup = () =>
  apiError(
    HttpStatus.BAD_REQUEST,
    'google_signup_expired',
    'Your Google sign-up timed out. Continue with Google again.',
  );

const usernameTaken = () =>
  apiError(HttpStatus.CONFLICT, 'username_taken', 'That username is taken.', {
    username: ['That username is taken.'],
  });

@Injectable()
export class GoogleAuthService {
  constructor(
    @Inject(PRISMA) private readonly prisma: PrismaClient,
    @Inject(MAILER) private readonly mailer: Mailer,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(InvitesService) private readonly invites: InvitesService,
  ) {}

  /**
   * After Google confirms who the player is:
   * 1. A Google account linked before signs in to its account.
   * 2. Otherwise an account with the same email gets Google linked, but only
   *    when Google has verified that email.
   * 3. Otherwise the player picks a username to finish signing up.
   */
  async signIn(profile: GoogleProfile): Promise<GoogleOutcome> {
    const identity = await this.prisma.externalIdentity.findUnique({
      where: { provider_subject: { provider: 'GOOGLE', subject: profile.subject } },
      include: { user: true },
    });
    if (identity) return { kind: 'signed_in', user: identity.user };

    if (!profile.emailVerified) return { kind: 'refused', error: 'google_email_unverified' };

    const existing = await this.prisma.user.findUnique({ where: { email: profile.email } });
    if (existing) return this.link(existing, profile);

    const token = newToken();
    await this.prisma.pendingExternalSignup.create({
      data: {
        provider: 'GOOGLE',
        subject: profile.subject,
        email: profile.email,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + PENDING_SIGNUP_TTL_MS),
      },
    });
    return { kind: 'needs_username', token };
  }

  /** The email of a Google sign-up still waiting for a username, or null. */
  async pending(token: string | undefined): Promise<{ email: string } | null> {
    const record = await this.findPending(token);
    return record && { email: record.email };
  }

  /** Creates the account for a Google sign-up. Same invite rules as email sign-up. */
  async complete(token: string | undefined, input: GoogleSignupRequest): Promise<User> {
    const pending = await this.findPending(token);
    if (!pending) throw noPendingSignup();
    const inviteOnly = this.config.signupMode === 'invite';
    if (inviteOnly) await this.invites.check(input.inviteCode);
    const usernameNormalized = input.username.toLowerCase();
    if (await this.prisma.user.findUnique({ where: { usernameNormalized } })) {
      throw usernameTaken();
    }
    if (await this.prisma.user.findUnique({ where: { email: pending.email } })) {
      // Someone signed up with this email in the meantime.
      throw apiError(
        HttpStatus.CONFLICT,
        'email_taken',
        'An account with this email exists now. Continue with Google again to sign in to it.',
      );
    }
    try {
      return await this.prisma.$transaction(async (tx) => {
        const claimed = await tx.pendingExternalSignup.deleteMany({ where: { id: pending.id } });
        if (claimed.count === 0) throw noPendingSignup(); // Submitted twice at once.
        if (inviteOnly) await this.invites.claim(tx, input.inviteCode);
        const now = new Date();
        return tx.user.create({
          data: {
            email: pending.email,
            emailVerifiedAt: now,
            username: input.username,
            usernameNormalized,
            passwordHash: null,
            termsAcceptedAt: now,
            externalIdentities: { create: { provider: 'GOOGLE', subject: pending.subject } },
          },
        });
      });
    } catch (error) {
      if (isUniqueViolation(error, 'username')) throw usernameTaken();
      if (isUniqueViolation(error, 'email') || isUniqueViolation(error, 'subject')) {
        throw apiError(
          HttpStatus.CONFLICT,
          'email_taken',
          'This Google account has an account already. Continue with Google again to sign in.',
        );
      }
      throw error;
    }
  }

  private async link(user: User, profile: GoogleProfile): Promise<GoogleOutcome> {
    const linkedElsewhere = await this.prisma.externalIdentity.findUnique({
      where: { userId_provider: { userId: user.id, provider: 'GOOGLE' } },
    });
    if (linkedElsewhere) return { kind: 'refused', error: 'google_account_mismatch' };

    const wasVerified = user.emailVerifiedAt !== null;
    const [, updated] = await this.prisma.$transaction([
      this.prisma.externalIdentity.create({
        data: { userId: user.id, provider: 'GOOGLE', subject: profile.subject },
      }),
      // An unverified account may have been opened by someone else with this
      // address. Google has now proved who owns it, so the password and
      // sessions of whoever opened it stop working.
      this.prisma.user.update({
        where: { id: user.id },
        data: wasVerified ? {} : { emailVerifiedAt: new Date(), passwordHash: null },
      }),
      ...(wasVerified ? [] : [this.prisma.session.deleteMany({ where: { userId: user.id } })]),
    ]);
    sendInBackground(this.mailer, {
      to: user.email,
      subject: 'Google sign-in added to your Tacticians Arena account',
      text: [
        `Hi ${user.username},`,
        '',
        'You can now sign in to Tacticians Arena with the Google account for this address.',
        wasVerified
          ? 'Your password still works too.'
          : 'Your account had not been confirmed, so any password set on it was removed. Use "Forgot your password?" on the sign-in page to set one.',
        '',
        `If this was not you, reset your password at ${this.config.webBaseUrl}/forgot-password and write to us.`,
      ].join('\n'),
    });
    return { kind: 'signed_in', user: updated };
  }

  private async findPending(token: string | undefined) {
    if (!token) return null;
    const record = await this.prisma.pendingExternalSignup.findUnique({
      where: { tokenHash: hashToken(token) },
    });
    return record && record.expiresAt > new Date() ? record : null;
  }
}
