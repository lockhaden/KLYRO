// PostToolUse hook: runs Prettier on the file Claude just edited.
// Never blocks the edit: any failure (deps not installed, ignored file) is silent.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const FORMATTABLE = /\.(ts|tsx|js|jsx|mjs|cjs|json|md|css|scss|ya?ml)$/;

try {
  const input = JSON.parse(readFileSync(0, 'utf8'));
  const file = input?.tool_input?.file_path;
  if (typeof file === 'string' && FORMATTABLE.test(file)) {
    execFileSync(
      'pnpm',
      ['exec', 'prettier', '--write', '--ignore-unknown', '--log-level', 'silent', file],
      {
        cwd: process.env.CLAUDE_PROJECT_DIR ?? process.cwd(),
        stdio: 'ignore',
        timeout: 25_000,
      },
    );
  }
} catch {
  // ignore
}
