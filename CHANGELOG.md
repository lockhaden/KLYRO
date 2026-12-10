# Changelog

Versions follow [semantic versioning](https://semver.org). Alpha releases can change anything.

## [Unreleased]

### Changed

- Performance pass (numbers in `docs/performance.md`): starting a 64-player event takes 14 database queries instead of 77, saving a result 12 instead of 18, and the Riot import check makes no query while nothing is live, so a scale-to-zero database can sleep. Pages no longer ship zod to the browser (34 KB gzipped less on the tournament, run, edit, new and profile pages) and ask for `/me` and `/config` once per page instead of twice.
- Deploys can use an outside, managed Postgres: set `DATABASE_URL` (and `DIRECT_DATABASE_URL` for providers with a pooler) in `deploy/.env.production`, with the provider's CA in `deploy/certs/`. The local `postgres` service then stays off (compose profile `local-db`, which `arena.sh` turns on when `DATABASE_URL` is empty), migrations use the direct URL, and `arena admin`, `invite` and `backup` run in a throwaway `postgres:17` client container. Without the new settings nothing changes. See "Outside database" in `docs/deploy.md`.
- Riot API calls share one rate limiter for the app key: 90% of 20 calls a second and 100 every two minutes by default (`RIOT_APP_RATE_LIMITS`), switching to the caps Riot reports in `X-App-Rate-Limit`. On a 429 every call waits for `Retry-After` and the call is retried up to twice. When Riot rejects the key (401/403), automatic result imports pause until a call works again or the API restarts, and `/organize` shows admins a warning (`GET /v1/admin/riot-status`).

- Signing in needs a confirmed email. An unconfirmed account gets a "confirm your email" message and a fresh link (at most one a minute) instead of a session. Sessions that started before this change keep working, and the profile still offers to resend the link.

- Self-serve organizer sign-up is paused: only admins create and run tournaments for now. The profile no longer offers "Become an organizer", and `POST /v1/me/organizer` answers 403 `organizer_signup_paused`.
- Deleting an account drops its sign-ups for events that have not started and anonymizes its entries in events that have, so results stay whole.

### Added

- Admins can confirm a player's Riot ID by hand on the site: **Organize → Players** finds accounts by part of a username or email (`GET /v1/admin/users?q=`), and unconfirmed Riot IDs in a tournament's player list link there. Manual confirmations are written to the audit log (`riot_id.confirmed_by_admin`).
- "Report a problem" link in the site footer when `FEEDBACK_URL` is set (served by `GET /v1/config`; only http, https and mailto links are used).
- Docs for the closed beta: [player guide](docs/player-guide.md) (invite, email, Riot ID icon check, register, check-in, lobby leaders, results) and [event night runbook](docs/beta-runbook.md) for admins (Riot dev key, check-in, match day, manual results, backups).
- Invite-only sign-up for the closed beta (`SIGNUP_MODE=invite`, the default in `deploy/.env.production.example`; `open` elsewhere). Admins create, list and revoke invite codes on `/organize` (`/v1/admin/invites`): optional custom code, note, number of uses (default 1) and expiry. Sign-up asks for a code when `GET /v1/config` says invite mode is on (a `?invite=CODE` link fills it in); a use is counted in the same transaction that creates the account, and a bad code fails with `invite_required`, `invite_invalid`, `invite_expired` or `invite_used_up` whatever the email. Creating and revoking codes is audit-logged. `arena invite [uses] [note]` prints a new code from the server's command line, so a fresh invite-only server can sign up its first admin.
- TFT Solo tournaments in the app, on the existing engine (Top 4 cut and Points formats):
  - Tournament list and tournament pages with players, lobbies and live standings.
  - Players register with the Riot ID on their profile (it must be on the event's server), withdraw, and check in.
  - Admins create and edit tournaments (format, points table, stages and cuts), publish, open check-in, start, cancel, remove players and check them in by hand.
  - Admins enter each lobby's placements, with filler seats and no-shows; the next round or game is formed automatically, and the latest game's results can be corrected.
  - Every admin action and result change is written to an audit log, shown on the tournament's Log tab.
- Site header with navigation on every page.
- Daily cleanup in the API: expired sessions, email verification links and password reset links are deleted a minute after start and then every `CLEANUP_INTERVAL_HOURS` (default 24).
- Organize screen for admins (`/organize`): counts of live, check-in, registration and draft events; a "needs your attention" list with lobby result progress, check-in counts, start problems and a one-click next step (publish, open check-in, start, enter results); finished events. Backed by `GET /v1/tournaments/manage`.
- Tournaments require a confirmed Riot ID to register by default; admins can turn this off per event.
- Lobby leaders: the best-seeded player of each lobby invites the others to a Normal TFT game. Players see who their leader is (and the leader sees whom to invite) on the tournament page; match day and the copied lobby lists name the leader.
- Lobby placements imported from Riot TFT match history (`RIOT_RESULT_IMPORT`, needs `RIOT_API_KEY`): live lobbies are checked every two minutes and a "Fetch from Riot" button looks right away. The lobby's game is found among its players' recent matches; only a complete record (every placement from 1st to 8th) is accepted, so a game still in progress is never imported early; filler players are skipped, missing players become no-shows, results typed in by hand are never replaced, and raw match payloads are kept in `riot_tft_matches`.
- Match day screen for admins (`/tournaments/:id/run`): every lobby of the current round open for result entry at once, waiting lobbies first, a progress bar, "copy lobby lists" for Discord, and the next round appearing on its own. Linked from Organize and the tournament page.
- Engine `top4CutStandings`: live standings for Top 4 cut while it runs (engine 0.5.0).
- `pnpm dev` ends its startup output with the local addresses: web app, API and Mailpit.
- Event rehearsal tests: 64- and 37-player Top 4 cut and Points-with-a-cut events run through the API from registration and check-in to the last lobby, with a filler seat and a no-show, and their standings are checked against every lobby result. No bugs turned up.
- `pnpm seed:beta [players]` fills a local database with confirmed fake players (`beta01@beta.test` ..., admin `betaadmin@beta.test`, password `beta-walkthrough`) and one published event they are registered for, for walking through an event by hand. It refuses a database that is not on localhost.

### Fixed

- `pnpm dev` starts the API and worker on Windows. Before, only the web app came up there.
- `pnpm format:check` passes on Windows clones: text files are checked out with LF line endings.

## [0.1.0-alpha.2] - 2026-12-09

### Fixed

- The API now reads `.env` when run locally, so `RIOT_API_KEY` (and the other settings) pasted there take effect. Before, only real environment variables counted.
- A Riot API key pasted with quotes or spaces works.
- Releases tagged without a leading "v" (like `0.1.0-alpha.1`) now build images too, and an existing tag can be released from the Actions tab.

### Added

- `pnpm setup` does the whole local setup in one command.
- `deploy/arena.sh` (alias `arena`): `setup`, `up`, `update`, `status`, `logs`, `admin`, `backup`, `down` on the server.
- The API log says at startup whether the Riot API is on, and says clearly when Riot rejects the key (development keys expire every 24 hours).

## [0.1.0-alpha.1] - 2026-12-09

First alpha. Accounts and Riot IDs work end to end; tournaments are not in the app yet.

### Added

- Accounts: sign up with email, confirm the email, sign in and out, reset and change the password, delete the account.
- Profile: username, country, bio.
- Riot ID and server on the profile, confirmed by switching to a profile icon the site picks (starter icons 0 to 28). Admins can confirm Riot IDs by hand when the Riot API is not available.
- Anyone with a confirmed email can become an organizer.
- Competition engine (not yet in the app): lobby splitting, Top 4 cut and points formats, tiebreakers, fillers and no-shows.
- Production setup: Docker images for the web app and API, published to GitHub Container Registry on each release; one-server deployment with HTTPS (Caddy), Postgres and automatic migrations. See `docs/deploy.md`.

### Security

- Passwords hashed with argon2id; session, verification and reset tokens stored only as hashes.
- Sign-up, sign-in and password reset don't reveal which emails have accounts.
- Rate limits per address and per account; requests from other sites are refused.

### Known limits

- No tournament pages yet; the engine is ready but not wired to the app.
- Changing your email, two-factor sign-in and Riot Sign-On are not available yet.
- A development Riot API key expires every 24 hours; a public beta needs a personal key.
