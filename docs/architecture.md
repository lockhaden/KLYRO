# Architecture

Tacticians Arena is a TypeScript modular monolith: one Next.js web app, one NestJS API, and a worker that runs the same NestJS modules for background jobs.

## Domain modules (API)

Auth, users, profiles, game accounts, Riot integration, competitions, formats, matches, results, teams, organizations, recruitment, leagues, seasons, standings, statistics, achievements, notifications, billing, subscriptions, moderation, administration. Each is a Nest module; modules talk through services and domain events, not each other's tables.

## Competition engine

`packages/engine` is pure TypeScript and handles every game.

- A **Competition** has ordered **Stages** (groups, swiss, bracket, TFT rounds, league season).
- Each stage uses a **format plugin** that generates **Matches** and computes standings from verified results.
- A Match has one or more **Games** (a BO3 has up to three; a TFT round has one game per lobby).
- An **Entrant** is a player, a duo (Double Up) or a team, with a roster snapshot taken at registration.
- Standings are recomputed from verified results and stored as versioned snapshots (`ENGINE_VERSION`).

Game adapters (in the API) implement one interface: validate a roster, describe the match shape (two-sided series or eight-seat lobby), create a lobby, ingest results, verify results. Manual submission and organizer verification always work.

- **TFT:** 8-seat lobbies (4 duos in Double Up), placement scoring profiles, tiebreakers, non-scoring filler seats, optional ingestion from TFT-Match-V1.
- **LoL:** two-sided series, Tournament-V5 codes when approved, callback plus Match-V5 verification.

## Events and jobs

Domain events (`TournamentPublished`, `ParticipantRegistered`, `ParticipantCheckedIn`, `MatchResultVerified`, `StandingsUpdated`, ...) are written to an `outbox_events` table in the same transaction as the change. The worker relays them to BullMQ; consumers are idempotent.

## Deliberately deferred

| Item          | When                         | Why                                                  |
| ------------- | ---------------------------- | ---------------------------------------------------- |
| Socket.IO     | Phase 2, live brackets       | Polling is enough until there is live traffic        |
| OpenTelemetry | When a second service exists | One service does not need distributed tracing        |
| Stripe        | Phase 6                      | Needs a legal entity, VAT and Riot product approval  |
| Auth.js       | Not planned                  | Sessions live in the API so identity is in one place |

## Riot compliance

- Register the product on the Riot Developer Portal; one product per production key.
- No alternative skill rating, no betting or gambling.
- Rate limiting per region and method in Redis, caching, retries, version metadata on stored payloads.
- Everything works without Riot access.
