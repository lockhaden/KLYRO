import { defineConfig } from 'prisma/config';

/** Local Docker Compose database; override with DATABASE_URL. */
const LOCAL_DATABASE_URL =
  'postgresql://tacticians_arena:tacticians_arena@localhost:5432/tacticians_arena';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    url: process.env.DATABASE_URL ?? LOCAL_DATABASE_URL,
  },
});
