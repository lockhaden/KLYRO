# Changelog

Versions follow [semantic versioning](https://semver.org). Alpha releases can change anything.

## [Unreleased]

### Changed

- Signing in needs a confirmed email. An unconfirmed account gets a "confirm your email" message and a fresh link (at most one a minute) instead of a session. Sessions that started before this change keep working, and the profile still offers to resend the link.

### Added

- `pnpm dev` ends its startup output with the local addresses: web app, API and Mailpit.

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
