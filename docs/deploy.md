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

Pushing a tag such as `v0.1.0-alpha.1` runs `.github/workflows/release.yml`. It builds the images, pushes them to GitHub Container Registry and creates a GitHub release with the notes from `CHANGELOG.md`:

- `ghcr.io/lockhaden/tacticians-arena-api:<tag>`
- `ghcr.io/lockhaden/tacticians-arena-web:<tag>`

The repository is private, so the images are private too. On the server, log in once with a GitHub personal access token that has `read:packages`:

```bash
echo <token> | docker login ghcr.io -u <github-username> --password-stdin
```

Releases can also be made by hand on GitHub (Releases, Draft a new release, new tag on `main`); the workflow then builds the images and fills in the notes if they are empty.

Or build on the server from source instead (slower, no token needed): add `--build` to the `up` command below.

## First deployment

```bash
git clone https://github.com/lockhaden/Tacticians-Arena.git && cd Tacticians-Arena
git checkout v0.1.0-alpha.1
cp deploy/.env.production.example deploy/.env.production
nano deploy/.env.production          # domain, database password, SMTP, Riot key
docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env.production up -d
```

Compose starts Postgres, applies migrations (`migrate` service), then starts the API, the web app and Caddy. Caddy gets an HTTPS certificate on first visit, so ports 80 and 443 must be open.

Check it: `https://<your domain>/api/v1/health` should answer `{"status":"ok","service":"api"}`.

## Make yourself an admin

Sign up on the site, then:

```bash
docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env.production exec postgres \
  psql -U tacticians_arena -c "UPDATE users SET roles = array_append(roles, 'ADMIN') WHERE email = 'you@example.com'"
```

## Updating

Set `TAG` in `deploy/.env.production` to the new version and run the same `up -d` command. Migrations run before the new API starts. Migrations only move forward; back up before upgrading.

## Backups

```bash
docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env.production exec postgres \
  pg_dump -U tacticians_arena tacticians_arena | gzip > backup-$(date +%F).sql.gz
```

Run it daily (cron) and copy the files off the server.

## Security notes

- Only Caddy is exposed. It replaces any `X-Forwarded-For` header a client sends, which the API's per-address rate limits depend on. Don't expose the web or API containers directly.
- Session cookies are `Secure` in this setup (`COOKIE_SECURE=true`), so the site must be served over HTTPS.
- `deploy/.env.production` holds secrets; it is ignored by git and Docker builds.
