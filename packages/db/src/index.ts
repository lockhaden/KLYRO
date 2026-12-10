import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/prisma/client';

export * from './generated/prisma/client';

export interface PrismaClientOptions {
  /** Called for every SQL query, e.g. to count queries in performance tests. */
  onQuery?: (event: { query: string; duration: number }) => void;
}

/** Creates a Prisma client over node-postgres. */
export function createPrismaClient(
  databaseUrl: string,
  options: PrismaClientOptions = {},
): PrismaClient {
  const adapter = new PrismaPg({ connectionString: databaseUrl });
  if (!options.onQuery) return new PrismaClient({ adapter });
  const client = new PrismaClient({ adapter, log: [{ emit: 'event', level: 'query' }] });
  client.$on('query', options.onQuery);
  return client as unknown as PrismaClient;
}
