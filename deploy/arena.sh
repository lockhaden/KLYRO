#!/usr/bin/env bash
# Short commands for running Tacticians Arena on a server.
#
#   ./deploy/arena.sh setup            first time: create deploy/.env.production
#   ./deploy/arena.sh up               start or restart everything
#   ./deploy/arena.sh update [tag]     switch to a release (default: latest) and restart
#   ./deploy/arena.sh status           what is running
#   ./deploy/arena.sh logs [service]   follow logs (api, web, caddy, postgres)
#   ./deploy/arena.sh admin <email>    make an account an admin
#   ./deploy/arena.sh invite [uses] [note]  print a new invite code (default: 1 use)
#   ./deploy/arena.sh backup           database dump to ./backups
#   ./deploy/arena.sh down             stop everything (data is kept)
#
# Tip: add an alias so you can type `arena up` anywhere:
#   echo "alias arena='$PWD/deploy/arena.sh'" >> ~/.bashrc && source ~/.bashrc
set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="$DIR/.env.production"
env_var() { [[ -f "$ENV_FILE" ]] && sed -n "s/^$1=//p" "$ENV_FILE" | tail -n 1; }
# The postgres service runs only when DATABASE_URL does not point at an outside database.
compose() {
  local profiles=local-db
  [[ -z "$(env_var DATABASE_URL)" ]] || profiles=
  COMPOSE_PROFILES="$profiles" docker compose -f "$DIR/docker-compose.prod.yml" --env-file "$ENV_FILE" "$@"
}
# psql or pg_dump against the database (direct URL), from a throwaway postgres:17 container.
db() { compose run --rm -T --no-deps db-client sh -c 'exec "$0" "$DATABASE_URL" "$@"' "$@"; }
need_env() {
  [[ -f "$ENV_FILE" ]] || { echo "No $ENV_FILE yet. Run: $0 setup" >&2; exit 1; }
  if [[ -z "$(env_var DATABASE_URL)" && -z "$(env_var POSTGRES_PASSWORD)" ]]; then
    echo "Set POSTGRES_PASSWORD (database on this server) or DATABASE_URL (outside database) in $ENV_FILE" >&2
    exit 1
  fi
}
set_var() { # set_var NAME VALUE: replace the NAME= line in the env file
  local tmp; tmp="$(mktemp)"
  awk -v k="$1" -v v="$2" 'BEGIN{FS=OFS="="} $1==k{print k "=" v; done=1; next} {print} END{if(!done) print k "=" v}' "$ENV_FILE" > "$tmp"
  mv "$tmp" "$ENV_FILE" && chmod 600 "$ENV_FILE"
}

# Pulls the release images; if that fails (e.g. not logged in to ghcr.io),
# builds them from this checkout instead.
start() {
  if compose pull; then
    compose up -d
  else
    echo "Could not pull images from ghcr.io; building from source instead (takes a few minutes)."
    compose up -d --build
  fi
  compose ps
}

cmd="${1:-help}"; shift || true
case "$cmd" in
  setup)
    if [[ -f "$ENV_FILE" ]]; then echo "$ENV_FILE already exists; edit it directly."; exit 0; fi
    cp "$DIR/.env.production.example" "$ENV_FILE"
    read -rp "Domain (e.g. arena.example.com): " domain
    set_var DOMAIN "$domain"
    set_var POSTGRES_PASSWORD "$(openssl rand -hex 24)"
    echo "Created $ENV_FILE with a random database password."
    echo "Now fill in SMTP_* and MAIL_FROM (and RIOT_API_KEY if you have one), then run: $0 up"
    ;;
  up)
    need_env
    start
    ;;
  update)
    need_env
    tag="${1:-latest}"
    # Images are tagged v0.1.0-alpha.2; accept 0.1.0-alpha.2 too.
    [[ "$tag" == latest || "$tag" == v* ]] || tag="v$tag"
    set_var TAG "$tag"
    echo "Switching to $tag"
    start
    ;;
  status) need_env; compose ps ;;
  logs) need_env; compose logs -f --tail=100 "$@" ;;
  admin)
    need_env
    email="${1:?usage: $0 admin <email>}"
    # Read from stdin so psql fills in :'email' safely (it does not for -c).
    echo "UPDATE users SET roles = array_append(roles, 'ADMIN') WHERE email = lower(:'email') AND NOT ('ADMIN' = ANY(roles));" |
      db psql -v ON_ERROR_STOP=1 -v email="$email"
    ;;
  invite)
    need_env
    uses="${1:-1}"
    note="${2:-}"
    if ! [[ "$uses" =~ ^[0-9]+$ ]] || (( uses < 1 || uses > 1000 )); then
      echo "usage: $0 invite [uses 1-1000] [note]" >&2; exit 1
    fi
    # psql fills in :'max_uses' and :'note' safely from -v; the SQL prints the code.
    db psql -v ON_ERROR_STOP=1 -q -t -A \
      -v max_uses="$uses" -v note="$note" < "$DIR/sql/create-invite.sql"
    ;;
  backup)
    need_env
    mkdir -p backups
    out="backups/tacticians-arena-$(date +%F-%H%M).sql.gz"
    db pg_dump | gzip > "$out"
    echo "Saved $out"
    ;;
  down) need_env; compose down ;;
  *) sed -n '2,16p' "$0" | sed 's/^# \{0,1\}//' ;;
esac
