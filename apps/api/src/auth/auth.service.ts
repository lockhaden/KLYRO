import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import type {
  ChangePasswordRequest,
  RegisterRequest,
  ResetPasswordRequest,
} from '@tacticians-arena/contracts';
import type { PrismaClient, User } from '@tacticians-arena/db';
import { APP_CONFIG, type AppConfig } from '../config';
import { apiError, isUniqueViolation } from '../common/errors';
import { MAILER, type Mailer, sendInBackground } from '../mail/mailer';
import { PRISMA } from '../prisma/prisma.module';
import { InvitesService } from './invites.service';
import {
  EMAIL_VERIFICATION_TTL_MS,
  PASSWORD_RESET_TTL_MS,
  VERIFICATION_RESEND_COOLDOWN_MS,
  burnPasswordCheck,
  hashPassword,
  hashToken,
  newToken,
  verifyPassword,
} from './tokens';

const invalidLink = () =>
  apiError(
    HttpStatus.BAD_REQUEST,
    'invalid_link',
    'This link is invalid or has expired. Request a new one.',
  );

const usernameTaken = () =>
  apiError(HttpStatus.CONFLICT, 'username_taken', 'That username is taken.', {
    username: ['That username is taken.'],
  });

@Injectable()
export class AuthService {
  constructor(
    @Inject(PRISMA) private readonly prisma: PrismaClient,
    @Inject(MAILER) private readonly mailer: Mailer,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(InvitesService) private readonly invites: InvitesService,
  ) {}

  /**
   * Creates an account and emails a verification link. The response is the
   * same whether or not the email is already registered, so sign-up can't be
   * used to find out who has an account; the owner of an existing address gets
   * an email telling them instead. Usernames are public, so a taken username
   * is reported directly.
   *
   * In invite mode the code is checked first, so a bad code fails the same way
   * for every email. A code is only used up by an account that gets created.
   */
  async register(input: RegisterRequest): Promise<void> {
    // Hash first so both paths cost the same time.
    const passwordHash = await hashPassword(input.password);
    const inviteOnly = this.config.signupMode === 'invite';
    if (inviteOnly) await this.invites.check(input.inviteCode);
    const usernameNormalized = input.username.toLowerCase();

    const taken = await this.prisma.user.findUnique({ where: { usernameNormalized } });
    if (taken) throw usernameTaken();

    const existing = await this.prisma.user.findUnique({ where: { email: input.email } });
    if (existing) {
      this.mailAlreadyRegistered(existing);
      return;
    }

    let user: User;
    try {
      user = await this.prisma.$transaction(async (tx) => {
        if (inviteOnly) await this.invites.claim(tx, input.inviteCode);
        return tx.user.create({
          data: {
            email: input.email,
            username: input.username,
            usernameNormalized,
            passwordHash,
            termsAcceptedAt: new Date(),
          },
        });
      });
    } catch (error) {
      // Lost a race with a concurrent sign-up.
      if (isUniqueViolation(error, 'username')) throw usernameTaken();
      if (isUniqueViolation(error, 'email')) return;
      throw error;
    }
    await this.sendVerification(user);
  }

  /** Returns the user for valid credentials, otherwise null. Same timing either way. */
  async checkCredentials(email: string, password: string): Promise<User | null> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user?.passwordHash) {
      await burnPasswordCheck(password);
      return null;
    }
    return (await verifyPassword(user.passwordHash, password)) ? user : null;
  }

  /**
   * Called when an unverified account signs in with the right password. Sends
   * a fresh verification link unless one went out in the last minute, so
   * repeated attempts don't flood the inbox. Only someone who knows the
   * password gets here, so this can't be used to find out who has an account.
   */
  async remindToVerify(user: User): Promise<void> {
    const recent = await this.prisma.emailVerificationToken.findFirst({
      where: {
        userId: user.id,
        email: user.email,
        usedAt: null,
        createdAt: { gt: new Date(Date.now() - VERIFICATION_RESEND_COOLDOWN_MS) },
      },
    });
    if (!recent) await this.sendVerification(user);
  }

  async resendVerification(user: User): Promise<void> {
    if (user.emailVerifiedAt) {
      throw apiError(HttpStatus.CONFLICT, 'already_verified', 'Your email is already verified.');
    }
    await this.sendVerification(user);
  }

  async verifyEmail(token: string): Promise<void> {
    const now = new Date();
    const record = await this.prisma.emailVerificationToken.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { user: true },
    });
    // The token must be for the address the account has now.
    if (!record || record.usedAt || record.expiresAt <= now || record.email !== record.user.email) {
      throw invalidLink();
    }
    await this.prisma.$transaction([
      this.prisma.emailVerificationToken.updateMany({
        where: { userId: record.userId, usedAt: null },
        data: { usedAt: now },
      }),
      this.prisma.user.update({
        where: { id: record.userId },
        data: { emailVerifiedAt: record.user.emailVerifiedAt ?? now },
      }),
    ]);
  }

  /** Always succeeds from the caller's view, so it can't reveal which emails have accounts. */
  async forgotPassword(email: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) return;
    const token = newToken();
    await this.prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + PASSWORD_RESET_TTL_MS),
      },
    });
    sendInBackground(this.mailer, {
      to: user.email,
      subject: 'Reset your Tacticians Arena password',
      text: [
        `Hi ${user.username},`,
        '',
        'Someone asked to reset the password for your Tacticians Arena account.',
        'If it was you, open this link within an hour:',
        '',
        `${this.config.webBaseUrl}/reset-password?token=${token}`,
        '',
        'If it was not you, ignore this email. Your password stays the same.',
      ].join('\n'),
    });
  }

  /**
   * Sets a new password from an emailed link. Signs out every session, since
   * a reset usually means the old password may be known to someone else. The
   * link proves the user controls the address, so it also verifies the email.
   */
  async resetPassword(input: ResetPasswordRequest): Promise<void> {
    const now = new Date();
    const record = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash: hashToken(input.token) },
      include: { user: true },
    });
    if (!record || record.usedAt || record.expiresAt <= now) throw invalidLink();
    const passwordHash = await hashPassword(input.password);
    await this.prisma.$transaction([
      this.prisma.passwordResetToken.updateMany({
        where: { userId: record.userId, usedAt: null },
        data: { usedAt: now },
      }),
      this.prisma.user.update({
        where: { id: record.userId },
        data: { passwordHash, emailVerifiedAt: record.user.emailVerifiedAt ?? now },
      }),
      this.prisma.session.deleteMany({ where: { userId: record.userId } }),
    ]);
  }

  /** Changes the password and signs out every other session. */
  async changePassword(
    user: User,
    currentSessionId: string,
    input: ChangePasswordRequest,
  ): Promise<void> {
    if (!user.passwordHash || !(await verifyPassword(user.passwordHash, input.currentPassword))) {
      throw apiError(
        HttpStatus.BAD_REQUEST,
        'wrong_password',
        'Your current password is not right.',
        { currentPassword: ['Your current password is not right.'] },
      );
    }
    const passwordHash = await hashPassword(input.newPassword);
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: user.id }, data: { passwordHash } }),
      this.prisma.session.deleteMany({ where: { userId: user.id, id: { not: currentSessionId } } }),
    ]);
  }

  private async sendVerification(user: User): Promise<void> {
    const token = newToken();
    await this.prisma.emailVerificationToken.create({
      data: {
        userId: user.id,
        email: user.email,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + EMAIL_VERIFICATION_TTL_MS),
      },
    });
    sendInBackground(this.mailer, {
      to: user.email,
      subject: 'Confirm your Tacticians Arena email',
      text: [
        `Hi ${user.username},`,
        '',
        'Confirm your email address to finish setting up your account:',
        '',
        `${this.config.webBaseUrl}/verify-email?token=${token}`,
        '',
        'The link works for 24 hours. If you did not sign up, ignore this email.',
      ].join('\n'),
    });
  }

  private mailAlreadyRegistered(user: User): void {
    sendInBackground(this.mailer, {
      to: user.email,
      subject: 'You already have a Tacticians Arena account',
      text: [
        `Hi ${user.username},`,
        '',
        'Someone tried to sign up with this email address, but it already has an account.',
        `If it was you, sign in at ${this.config.webBaseUrl}/login or reset your password at ${this.config.webBaseUrl}/forgot-password.`,
        '',
        'If it was not you, ignore this email.',
      ].join('\n'),
    });
  }
}
