import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import type { TestProject } from 'vitest/node';

/** A separate database, so tests never wipe local dev data. */
export const DEFAULT_TEST_DATABASE_URL =
  'postgresql://tacticians_arena:tacticians_arena@localhost:5432/tacticians_arena_test';

declare module 'vitest' {
  export interface ProvidedContext {
    testDatabaseUrl: string | null;
  }
}

/**
 * Applies migrations to the test database. Without a reachable Postgres, the
 * database tests are skipped, unless REQUIRE_DB=1 (as in CI), where it fails.
 */
export default function setup(project: TestProject): void {
  const url = process.env.TEST_DATABASE_URL ?? DEFAULT_TEST_DATABASE_URL;
  const dbDir = path.resolve(import.meta.dirname, '../../../packages/db');
  const prismaBin = createRequire(path.join(dbDir, 'package.json')).resolve(
    'prisma/build/index.js',
  );
  try {
    execFileSync(process.execPath, [prismaBin, 'migrate', 'deploy'], {
      cwd: dbDir,
      env: { ...process.env, DATABASE_URL: url },
      stdio: 'pipe',
    });
    project.provide('testDatabaseUrl', url);
  } catch (error) {
    if (process.env.REQUIRE_DB === '1') throw error;
    console.warn(
      '\n[api tests] No test database reachable; skipping database tests. Run `pnpm db:up` to include them.\n',
    );
    project.provide('testDatabaseUrl', null);
  }
}
