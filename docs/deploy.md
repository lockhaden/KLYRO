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

## Security notes

- Only Caddy is exposed. It replaces any `X-Forwarded-For` header a client sends, which the API's per-address rate limits depend on. Don't expose the web or API containers directly.
- Session cookies are `Secure` in this setup (`COOKIE_SECURE=true`), so the site must be served over HTTPS.
- `deploy/.env.production` holds secrets; it is ignored by git and Docker builds.
