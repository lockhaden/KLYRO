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

## Accounts and sessions

- Email and password (argon2id) now; external logins go in `external_identities` (provider + subject), so Riot Sign-On is added later as provider `RIOT` with the PUUID as subject, without changing the user model.
- Sessions are opaque random tokens in an httpOnly, SameSite=Lax cookie (`ta_session`, 30 days). The database stores only SHA-256 hashes of session, verification and reset tokens.
- The browser calls `/api/v1/*` on the web origin; Next.js rewrites it to the API, so the cookie is first-party and no CORS is needed. State-changing requests with a foreign `Origin` are refused.
- Google sign-in (optional, `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET`): OpenID Connect code flow with PKCE, state and nonce held in a short-lived httpOnly cookie. The ID token comes straight from Google's token endpoint, so its claims (issuer, audience, expiry, nonce) are checked without a signature check (OIDC Core 3.1.3.7). Google accounts are `external_identities` rows (provider GOOGLE, subject = Google's `sub`). A new Google player picks a username and, in invite mode, enters a code; until then the sign-up waits in `pending_external_signups` (30 minutes). A matching email links only when Google verified it; if the existing account was unconfirmed, its password and sessions are dropped, so whoever opened it with someone else's address loses it.
- Sign-up and password reset answer the same whether or not an email has an account. Login runs a dummy hash for unknown emails so timing does not reveal them either.
- Rate limits run per client address and per target email. The per-address limit trusts `X-Forwarded-For` from the local web proxy, and Next.js passes a client-sent `X-Forwarded-For` through unchanged. **Any deployment must put an edge proxy (Caddy, nginx, a load balancer) in front that overwrites `X-Forwarded-For`.** The per-email limit holds regardless.
- Riot ID ownership (beta): the player starts a check, we look up the PUUID for the Riot ID (account-v1) and their TFT profile on the chosen server (tft-summoner-v1), and ask them to switch to a random starter icon (0 to 28) other than the current one, within 10 minutes. When Riot shows that icon, the Riot ID is confirmed and the PUUID stored. The newest proof wins: another player's confirmed claim on the same Riot ID or PUUID loses its confirmation. Without a `RIOT_API_KEY`, an admin confirms by hand (`POST /v1/admin/users/:userId/riot-account/verify`). Riot Sign-On replaces this once approved.
- A Riot ID typed by a player is unverified. Only one verified claim per Riot ID can exist (partial unique index); unverified claims may collide so nobody can block a player by typing their Riot ID first.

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
