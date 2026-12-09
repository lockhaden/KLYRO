# Tacticians Arena

**Compete Beyond Ranked.** Tacticians Arena is a competition platform for League of Legends and Teamfight Tactics: tournaments, leagues, teams, organizations and verified competitive history.

The Tacticians Arena TFT community is the first organizer that will run its events on the platform.

> Status: repository scaffold only. No product features are implemented yet. See [docs/plan.md](docs/plan.md).

## Stack

| Area             | Choice                                                                    |
| ---------------- | ------------------------------------------------------------------------- |
| Web              | Next.js (App Router), React, Tailwind CSS v4, shadcn/ui (added as needed) |
| API              | NestJS modular monolith, REST under `/v1`                                 |
| Worker           | NestJS standalone context, BullMQ (added in Phase 2)                      |
| Data             | PostgreSQL, Prisma                                                        |
| Cache and queues | Redis                                                                     |
| Tooling          | pnpm workspaces, Turborepo, TypeScript, Vitest, Prettier, GitHub Actions  |

The reasons behind these choices are in [docs/architecture.md](docs/architecture.md) and [docs/adr](docs/adr).

## Repository layout

```
apps/
  web/        Next.js app (players, teams, organizers, admins)
  api/        NestJS HTTP API
  worker/     Background jobs and outbox relay
packages/
  engine/     Game-agnostic competition engine (pure TypeScript, no I/O)
  contracts/  Zod schemas shared by web and API
  db/         Prisma schema and migrations
  ui/         Design tokens and shared UI
docs/         Plan, architecture, backlog, brand, decision records
```

## Getting started

Requirements: Node.js 22+, pnpm 10 (`corepack enable`), Docker.

```bash
cp .env.example .env
pnpm install
pnpm db:up        # Postgres and Redis in Docker
pnpm build
pnpm dev          # web on :3000, API on :4000
```

Check the API: `curl localhost:4000/v1/health`.

## Scripts

| Command          | What it does                 |
| ---------------- | ---------------------------- |
| `pnpm build`     | Builds every package and app |
| `pnpm typecheck` | Type-checks everything       |
| `pnpm test`      | Runs unit tests              |
| `pnpm format`    | Formats with Prettier        |

## Ground rules

- Tacticians Arena measures competition results only. It never shows or computes an alternative to Riot's ranked rating (no MMR or ELO).
- No betting or gambling features.
- Every competition must be runnable without Riot API access, with manual result verification.
- Standings are always recomputed from verified results.
