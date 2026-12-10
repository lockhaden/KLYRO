import { randomInt } from 'node:crypto';
import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import {
  type Invite as InviteView,
  type InviteStatus,
  createInviteRequestSchema,
} from '@tacticians-arena/contracts';
import type { z } from 'zod';
import type { Invite, Prisma, PrismaClient, User } from '@tacticians-arena/db';
import { apiError, isUniqueViolation } from '../common/errors';
import { PRISMA } from '../prisma/prisma.module';

/** No 0/O or 1/I, so codes read out loud or copied by hand still work. */
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

type Db = PrismaClient | Prisma.TransactionClient;

export function inviteStatus(invite: Invite, now = new Date()): InviteStatus {
  if (invite.revokedAt) return 'revoked';
  if (invite.expiresAt && invite.expiresAt <= now) return 'expired';
  if (invite.usedCount >= invite.maxUses) return 'used_up';
  return 'active';
}

const INVITE_ERRORS: Record<Exclude<InviteStatus, 'active'> | 'missing' | 'unknown', string> = {
  missing: 'Sign-up is invite-only during the beta. Enter your invite code.',
  unknown: 'That invite code is not valid. Check it and try again.',
  revoked: 'That invite code is not valid any more.',
  expired: 'That invite code has expired. Ask for a new one.',
  used_up: 'That invite code has been used already. Ask for a new one.',
};

const INVITE_ERROR_CODES = {
  missing: 'invite_required',
  unknown: 'invite_invalid',
  revoked: 'invite_invalid',
  expired: 'invite_expired',
  used_up: 'invite_used_up',
} as const;

function inviteError(reason: keyof typeof INVITE_ERRORS) {
  const message = INVITE_ERRORS[reason];
  return apiError(HttpStatus.BAD_REQUEST, INVITE_ERROR_CODES[reason], message, {
    inviteCode: [message],
  });
}

function normalize(code: string | undefined): string {
  return (code ?? '').trim().toUpperCase();
}

@Injectable()
export class InvitesService {
  constructor(@Inject(PRISMA) private readonly prisma: PrismaClient) {}

  /** Throws a clear sign-up error unless the code can be used now. Does not use it up. */
  async check(code: string | undefined): Promise<void> {
    const normalized = normalize(code);
    if (!normalized) throw inviteError('missing');
    const invite = await this.prisma.invite.findUnique({ where: { code: normalized } });
    if (!invite) throw inviteError('unknown');
    const status = inviteStatus(invite);
    if (status !== 'active') throw inviteError(status);
  }

  /**
   * Counts one use, atomically: the row only changes while it is still usable,
   * so two sign-ups racing for the last use can't both get it. Call inside the
   * sign-up transaction, so a failed sign-up gives the use back.
   */
  async claim(db: Db, code: string | undefined): Promise<void> {
    const now = new Date();
    const claimed = await db.invite.updateMany({
      where: {
        code: normalize(code),
        revokedAt: null,
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        usedCount: { lt: this.prisma.invite.fields.maxUses },
      },
      data: { usedCount: { increment: 1 } },
    });
    if (claimed.count === 0) {
      await this.check(code); // Throws the specific reason.
      throw inviteError('used_up');
    }
  }

  async list(): Promise<InviteView[]> {
    const invites = await this.prisma.invite.findMany({
      orderBy: { createdAt: 'desc' },
      include: { createdBy: { select: { username: true } } },
    });
    return invites.map((i) => this.view(i, i.createdBy?.username ?? null));
  }

  async create(
    actor: User,
    input: z.output<typeof createInviteRequestSchema>,
  ): Promise<InviteView> {
    for (let attempt = 0; ; attempt++) {
      const code = input.code ?? randomCode();
      try {
        const invite = await this.prisma.$transaction(async (tx) => {
          const created = await tx.invite.create({
            data: {
              code,
              note: input.note || null,
              maxUses: input.maxUses,
              expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
              createdById: actor.id,
            },
          });
          await tx.auditLogEntry.create({
            data: {
              actorId: actor.id,
              action: 'invite.create',
              data: { inviteId: created.id, code, maxUses: created.maxUses, note: created.note },
            },
          });
          return created;
        });
        return this.view(invite, actor.username);
      } catch (error) {
        if (!isUniqueViolation(error, 'code')) throw error;
        if (input.code) {
          throw apiError(HttpStatus.CONFLICT, 'invite_code_taken', 'That code exists already.', {
            code: ['That code exists already.'],
          });
        }
        if (attempt >= 2) throw error; // A random code clashing three times is not chance.
      }
    }
  }

  /** Stops a code from working. Accounts made with it stay. */
  async revoke(actor: User, id: string): Promise<InviteView> {
    const invite = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.invite.findUnique({
        where: { id },
        include: { createdBy: { select: { username: true } } },
      });
      if (!existing) throw apiError(HttpStatus.NOT_FOUND, 'not_found', 'Invite not found.');
      if (existing.revokedAt) return existing;
      const updated = await tx.invite.update({
        where: { id },
        data: { revokedAt: new Date() },
        include: { createdBy: { select: { username: true } } },
      });
      await tx.auditLogEntry.create({
        data: {
          actorId: actor.id,
          action: 'invite.revoke',
          data: { inviteId: id, code: existing.code, usedCount: existing.usedCount },
        },
      });
      return updated;
    });
    return this.view(invite, invite.createdBy?.username ?? null);
  }

  private view(i: Invite, createdBy: string | null): InviteView {
    return {
      id: i.id,
      code: i.code,
      note: i.note,
      maxUses: i.maxUses,
      usedCount: i.usedCount,
      expiresAt: i.expiresAt?.toISOString() ?? null,
      revokedAt: i.revokedAt?.toISOString() ?? null,
      status: inviteStatus(i),
      createdBy,
      createdAt: i.createdAt.toISOString(),
    };
  }
}

function randomCode(): string {
  const pick = () =>
    Array.from({ length: 4 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
  return `${pick()}-${pick()}`;
}
