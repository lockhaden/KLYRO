import { randomInt } from 'node:crypto';
import type { PrismaClient } from '@tacticians-arena/db';
import { hashPassword } from '../auth/tokens';

/** Test password of every seeded account. Local walk-throughs only. */
export const BETA_SEED_PASSWORD = 'beta-walkthrough';
export const BETA_SEED_EVENT = 'Beta Walk-through Cup';

/**
 * Fake data for walking through an event by hand: an admin, confirmed
 * players (beta01@beta.test ...) and one published Top 4 cut event they are
 * all registered for. Running it again adds what is missing and changes
 * nothing else.
 */
export async function seedBeta(
  prisma: PrismaClient,
  playerCount = 24,
): Promise<{ admin: string; players: number; tournamentId: string }> {
  const passwordHash = await hashPassword(BETA_SEED_PASSWORD);
  const account = async (n: string, admin = false) =>
    prisma.user.upsert({
      where: { email: `${n.toLowerCase()}@beta.test` },
      update: {},
      create: {
        email: `${n.toLowerCase()}@beta.test`,
        username: n,
        usernameNormalized: n.toLowerCase(),
        passwordHash,
        emailVerifiedAt: new Date(),
        termsAcceptedAt: new Date(),
        roles: admin ? ['PLAYER', 'ADMIN'] : ['PLAYER'],
      },
    });

  const admin = await account('BetaAdmin', true);
  const players = [];
  for (let i = 1; i <= playerCount; i++) {
    const name = `Beta${String(i).padStart(2, '0')}`;
    const user = await account(name);
    await prisma.riotAccount.upsert({
      where: { userId: user.id },
      update: {},
      create: {
        userId: user.id,
        gameName: name,
        tagLine: 'EUW',
        riotIdNormalized: `${name.toLowerCase()}#euw`,
        platform: 'EUW1',
        verifiedAt: new Date(),
        verificationMethod: 'ADMIN',
      },
    });
    players.push(user);
  }

  const existing = await prisma.tournament.findFirst({ where: { name: BETA_SEED_EVENT } });
  const tournament =
    existing ??
    (await prisma.tournament.create({
      data: {
        name: BETA_SEED_EVENT,
        description: 'Seeded by pnpm seed:beta for local walk-throughs.',
        format: 'TOP4_CUT',
        config: { format: 'TOP4_CUT', assignment: 'snake' },
        status: 'REGISTRATION',
        platform: 'EUW1',
        startsAt: new Date(Date.now() + 24 * 3_600_000),
        maxPlayers: 64,
        seed: randomInt(0, 2 ** 31 - 1),
        createdById: admin.id,
        publishedAt: new Date(),
      },
    }));
  if (!existing) {
    await prisma.tournamentRegistration.createMany({
      data: players.map((p, i) => ({
        tournamentId: tournament.id,
        userId: p.id,
        username: p.username,
        riotGameName: p.username,
        riotTagLine: 'EUW',
        riotVerified: true,
        seed: i + 1,
      })),
    });
  }
  return { admin: admin.email, players: players.length, tournamentId: tournament.id };
}
