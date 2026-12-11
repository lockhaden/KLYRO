# Deploying Tacticians Arena

The alpha runs on **one Linux server** with Docker: Caddy (HTTPS), the web app, the API and Postgres. GitHub Pages can't host it, because the API and database need a server that runs all the time.

## What you need

| Item                    | Notes                                                                                                                                                          |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A server                | Any VPS with 2 vCPU, 4 GB RAM and Docker, e.g. Hetzner, DigitalOcean, OVH. Roughly €5 to €10 a month; check current prices.                                    |
| A domain                | Point an `A` record (e.g. `arena.example.com`) at the server's IP. The same domain helps the Riot product application, which wants a site on a domain you own. |
| Outgoing email (SMTP)   | For verification and reset links. Any provider with SMTP works (Brevo, Mailgun, Postmark, Amazon SES, or your domain host's mailbox).                          |
| Riot API key (optional) | Turns on the Riot ID icon check. A development key expires every 24 hours; apply for a personal key for a public beta.                                         |

## Releases

Publishing a release on GitHub (or pushing a tag such as `0.1.0-alpha.2` or `v0.1.0-alpha.2`) runs `.github/workflows/release.yml`. It builds the images, pushes them to GitHub Container Registry and creates a GitHub release with the notes from `CHANGELOG.md`:

- `ghcr.io/lockhaden/tacticians-arena-api:v<version>` and `:latest`
- `ghcr.io/lockhaden/tacticians-arena-web:v<version>` and `:latest`

For a tag that was created before the workflow could run, open Actions, choose Release, then Run workflow and enter the tag.

The repository is private, so the images are private too. On the server, log in once with a GitHub personal access token that has `read:packages`:

```bash
echo <token> | docker login ghcr.io -u <github-username> --password-stdin
```

Releases can also be made by hand on GitHub (Releases, Draft a new release, new tag on `main`); the workflow then builds the images and fills in the notes if they are empty.

Without the login, `arena up` builds the images on the server from source instead (slower, no token needed).

## First deployment

```bash
git clone https://github.com/lockhaden/Tacticians-Arena.git && cd Tacticians-Arena
./deploy/arena.sh setup     # asks for your domain, creates deploy/.env.production
nano deploy/.env.production # fill in SMTP_*, MAIL_FROM and RIOT_API_KEY
./deploy/arena.sh up
```

`up` pulls the release images (or builds them from source if it can't), starts Postgres, applies migrations, then starts the API, the web app and Caddy. Caddy gets an HTTPS certificate on first visit, so ports 80 and 443 must be open.

Check it: `https://<your domain>/api/v1/health` should answer `{"status":"ok","service":"api"}`, and `./deploy/arena.sh logs api` should show `Riot API: on` if you set a key.

Sign-up is invite-only by default (`SIGNUP_MODE=invite`). To create the first admin, make a code on the server, sign up with it at `https://<your domain>/signup?invite=CODE`, confirm your email, then make yourself an admin:

```bash
./deploy/arena.sh invite 1 "first admin"   # prints a code such as K7QM-X2PD
./deploy/arena.sh admin you@example.com
```

After that, admins make invite codes on **Organize**.

### Google sign-in (optional)

Without these settings the "Continue with Google" button is hidden and email sign-up works as before.

1. In [Google Cloud Console](https://console.cloud.google.com/), create a project (for example "Tacticians Arena").
2. **Google Auth Platform → Branding**: app name Tacticians Arena, support email, home page `https://<your domain>`, privacy policy and terms links, and `<your domain>` as an authorized domain.
3. **Audience**: user type External, then **Publish app** so anyone can sign in, not only test users. The app asks only for `openid` and `email`, which need no Google review.
4. **Clients → Create client**: type Web application. Authorized JavaScript origin `https://<your domain>`; authorized redirect URI `https://<your domain>/api/v1/auth/google/callback`. For local testing add `http://localhost:3000` and `http://localhost:3000/api/v1/auth/google/callback` too.
5. Put the client ID and secret in `deploy/.env.production` as `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, then `arena up`.

Google sign-up follows `SIGNUP_MODE`: in invite mode a new player still needs a code. A Google account whose email matches an existing account is linked to it on first use (only when Google has verified the email), and the owner gets an email about it.

To type `arena up` instead of `./deploy/arena.sh up`, add an alias once:

```bash
echo "alias arena='$PWD/deploy/arena.sh'" >> ~/.bashrc && source ~/.bashrc
```

## Everyday commands

| Command                       | What it does                                                |
| ----------------------------- | ----------------------------------------------------------- |
| `arena up`                    | Start or restart everything                                 |
| `arena update 0.1.0-alpha.2`  | Switch to a release (no version: latest)                    |
| `arena status`                | What is running                                             |
| `arena logs api`              | Follow a service's logs (`api`, `web`, `caddy`, `postgres`) |
| `arena admin you@example.com` | Make an account an admin (sign up first)                    |
| `arena invite [uses] [note]`  | Print a new invite code (default: 1 use), audit-logged      |
| `arena backup`                | Save a database dump to `backups/`                          |
| `arena down`                  | Stop everything; data is kept                               |

Changed `RIOT_API_KEY` (development keys expire every 24 hours)? Edit `deploy/.env.production` and run `arena up`.

Migrations run before the new API starts and only move forward, so run `arena backup` before `arena update`. Copy backups off the server; a daily cron job works:

```bash
0 4 * * * cd ~/Tacticians-Arena && ./deploy/arena.sh backup
```

## Outside database

By default Postgres runs on the server, in the `postgres` service. A managed database elsewhere keeps the data safe (the provider's backups and point-in-time restore) and lets you rebuild or replace the server without touching it. Without the settings below, everything works as described above.

1. Create a **Postgres 17** database at the provider, **in the same region as the server**: every request makes several queries, and each one pays the distance. Allow connections only from the server's IP if the provider can.
2. Put the provider's **CA certificate** in `deploy/certs/` on the server (the folder is ignored by git and mounted read-only at `/certs`), e.g. `deploy/certs/provider-ca.crt`.
3. In `deploy/.env.production`, set:

   ```bash
   DATABASE_URL=postgresql://USER:PASSWORD@HOST:PORT/DB?sslmode=verify-full&sslrootcert=/certs/provider-ca.crt
   # Only if the provider gives a separate pooled URL: DATABASE_URL is the pooled one,
   # and this is the direct one, for migrations and arena admin/invite/backup.
   DIRECT_DATABASE_URL=postgresql://USER:PASSWORD@DIRECT-HOST:PORT/DB?sslmode=verify-full&sslrootcert=/certs/provider-ca.crt
   ```

   `POSTGRES_PASSWORD` is then not used. Percent-encode special characters in the password (`@` as `%40`, `#` as `%23`).

4. Run `arena up`. With `DATABASE_URL` set, `arena` leaves the `postgres` service out (it only starts with the `local-db` compose profile), runs migrations over the direct URL, and runs `arena admin`, `invite` and `backup` in a throwaway `postgres:17` container against the database. Keep `arena backup` in cron as an off-site copy next to the provider's backups.

**TLS: always `sslmode=verify-full` with `sslrootcert`.** The API's driver (node-postgres) treats `sslmode=require` as `verify-full` and checks the certificate against Node's built-in CA list, which fails for providers that sign with their own CA; `psql` and `pg_dump` treat `require` as "encrypt, don't check", and only look for a CA file you name. Naming the CA file makes all three check the server the same way. For a provider whose certificate comes from a public CA, the CA file is that public root (for a Let's Encrypt certificate, ISRG Root X1 from letsencrypt.org).

**Pooled and direct URLs.** Migrations take a lock that a transaction pooler can't hold, so they need the direct URL. Check each provider's dashboard for its current connection strings; at the time of writing:

| Provider          | DATABASE_URL (app)                                         | DIRECT_DATABASE_URL (migrations, tools)                                                                                                        | TLS certificate                                        |
| ----------------- | ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| Scaleway DB-DEV-S | The instance's endpoint (no pooler in front)               | Leave empty                                                                                                                                    | Download the instance's certificate in the console     |
| Neon              | The **pooled** connection string (host contains `-pooler`) | The direct string (same host without `-pooler`). Free and Launch databases can scale to zero: the first request after a quiet spell is slower. | Public CA: use the issuer's root                       |
| Supabase          | The pooler in **transaction** mode (port 6543)             | The pooler in **session** mode (port 5432); the plain direct host may be IPv6-only                                                             | Download the project's CA certificate in the dashboard |

Moving an existing server's data: `arena backup`, restore the dump into the new database (`gunzip -c backup.sql.gz | psql "<direct URL>"`), then set `DATABASE_URL` and `arena up`, all in a maintenance window.

## Security notes

- Only Caddy is exposed. It replaces any `X-Forwarded-For` header a client sends, which the API's per-address rate limits depend on. Don't expose the web or API containers directly.
- Session cookies are `Secure` in this setup (`COOKIE_SECURE=true`), so the site must be served over HTTPS.
- `deploy/.env.production` holds secrets; it is ignored by git and Docker builds.
