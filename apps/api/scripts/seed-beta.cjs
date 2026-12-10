// Fake players and one event for local walk-throughs: pnpm seed:beta [players]
// Needs a build (pnpm build). Refuses any database that is not on this machine.
const { loadDotEnv } = require('../dist/env.js');
const { loadConfig } = require('../dist/config.js');
const { seedBeta, BETA_SEED_PASSWORD } = require('../dist/seed/beta-seed.js');
const { createPrismaClient } = require('@tacticians-arena/db');

async function main() {
  loadDotEnv();
  const url = loadConfig().databaseUrl;
  const host = new URL(url).hostname;
  if (!['localhost', '127.0.0.1', '::1', '[::1]'].includes(host)) {
    throw new Error(`Refusing to seed fake accounts into ${host}: only a local database.`);
  }
  const count = Number(process.argv[2] ?? 24);
  if (!Number.isInteger(count) || count < 2 || count > 64) {
    throw new Error('Give a number of players from 2 to 64.');
  }
  const prisma = createPrismaClient(url);
  try {
    const out = await seedBeta(prisma, count);
    console.log(
      `Seeded ${out.players} players (beta01@beta.test ...) and admin ${out.admin}, password "${BETA_SEED_PASSWORD}".`,
    );
    console.log(`Event: http://localhost:3000/tournaments/${out.tournamentId}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error.message ?? error);
  process.exit(1);
});
