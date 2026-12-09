import { existsSync } from 'node:fs';
import path from 'node:path';

/**
 * Loads the repository's .env file into process.env, if there is one.
 * Variables already set (by Docker, the shell or CI) win over the file.
 * Returns the file it loaded, for the startup log.
 */
export function loadDotEnv(): string | null {
  // dist/env.js -> apps/api -> repository root
  const file = path.resolve(__dirname, '../../../.env');
  if (!existsSync(file)) return null;
  process.loadEnvFile(file);
  return file;
}
