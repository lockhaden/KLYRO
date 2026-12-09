# Tacticians Arena: notes for Claude

Tacticians Arena is a greenfield competition platform for League of Legends and TFT. It grows out of the Tacticians Arena TFT community, whose events are the first to run on it.

## Rules

- Follow the plan in `docs/plan.md` and the phase order in it. Do not start a later phase's features early.
- Keep the competition engine (`packages/engine`) pure: no database, network, clock or randomness without an injected seed. Every scoring or standings change needs a test.
- Never build or display an alternative to Riot's ranked rating (MMR, ELO, skill rating). Tacticians Arena points are labelled as competition points.
- No betting or gambling features.
- Every feature must work without Riot API access; Riot integrations sit behind flags with a manual fallback.
- Standings are derived from verified results, never edited directly. Result changes write an audit log entry.
- Raw Riot API payloads are stored apart from normalized platform records.
- Database: Prisma, UUIDv7 primary keys, snake_case tables via `@@map`, forward-only migrations.
- API: REST under `/v1`, request and response shapes in `packages/contracts`.
- Small pull requests, each with tests. Run `pnpm build`, `pnpm typecheck` and `pnpm test` before pushing.
