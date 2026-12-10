import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { CleanupService } from '../src/auth/cleanup.service';
import { hashToken, newToken } from '../src/auth/tokens';
import { Client, seedUser, startApp, type Harness } from './harness';

const dbUrl = inject('testDatabaseUrl');

describe.skipIf(!dbUrl)('cleanup of expired sessions and tokens (database)', () => {
  let h: Harness;
  beforeAll(async () => {
    h = await startApp(dbUrl!);
  });
  afterAll(async () => {
    await h?.close();
  });
  beforeEach(async () => {
    await h.reset();
  });

  it('deletes only what has expired', async () => {
    const live = await seedUser(h.prisma, 'Ana');
    const now = new Date('2026-12-10T12:00:00Z');
    const past = new Date(now.getTime() - 1);
    const future = new Date(now.getTime() + 60_000);
    const userId = live.id;
    const token = () => hashToken(newToken());
    await h.prisma.session.createMany({
      data: [
        { userId, tokenHash: token(), expiresAt: past },
        { userId, tokenHash: token(), expiresAt: future },
      ],
    });
    await h.prisma.emailVerificationToken.createMany({
      data: [
        { userId, email: 'ana@example.com', tokenHash: token(), expiresAt: past },
        { userId, email: 'ana@example.com', tokenHash: token(), expiresAt: future },
      ],
    });
    await h.prisma.passwordResetToken.createMany({
      data: [
        { userId, tokenHash: token(), expiresAt: past, usedAt: past },
        { userId, tokenHash: token(), expiresAt: future },
      ],
    });

    const counts = await h.get<CleanupService>(CleanupService).run(now);

    expect(counts).toEqual({ sessions: 1, verifications: 1, resets: 1 });
    // seedUser's session (an hour from the real now) and the future rows stay.
    expect(await h.prisma.session.count()).toBe(2);
    expect(await h.prisma.emailVerificationToken.count()).toBe(1);
    expect(await h.prisma.passwordResetToken.count()).toBe(1);
    expect((await new Client(h.baseUrl).useSession(live.token).call('GET', '/me')).status).toBe(
      200,
    );
  });
});
