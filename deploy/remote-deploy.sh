#!/bin/sh
set -eu

APP_DIR="${APP_DIR:-/opt/prs}"
NEW_TAG="${NEW_TAG:?NEW_TAG is required}"
HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:3000/api/health}"

cd "$APP_DIR"

if [ ! -f docker-compose.yml ]; then
  printf '%s\n' "docker-compose.yml is missing in ${APP_DIR}" >&2
  exit 1
fi

if [ ! -f .env ]; then
  printf '%s\n' ".env is missing in ${APP_DIR}" >&2
  exit 1
fi

previous="main"
if [ -f APP_TAG ]; then
  previous="$(tr -d '[:space:]' < APP_TAG)"
fi
if [ -z "$previous" ]; then
  previous="main"
fi
if grep -q '^APP_TAG=' .env; then
  env_tag="$(grep '^APP_TAG=' .env | tail -n 1 | cut -d= -f2-)"
  if [ -n "$env_tag" ]; then
    previous="$env_tag"
  fi
fi

printf '%s\n' "$previous" > APP_TAG.previous
printf '%s\n' "Previous APP_TAG is ${previous}"

set_app_tag() {
  tag="$1"
  printf '%s\n' "$tag" > APP_TAG
  if grep -q '^APP_TAG=' .env; then
    tmp="$(mktemp)"
    awk -v tag="$tag" 'BEGIN { done=0 } /^APP_TAG=/ { print "APP_TAG=" tag; done=1; next } { print } END { if (!done) print "APP_TAG=" tag }' .env > "$tmp"
    mv "$tmp" .env
  else
    printf '\nAPP_TAG=%s\n' "$tag" >> .env
  fi
}

compose() {
  docker compose "$@"
}

health_ok() {
  body="$(curl -fsS "$HEALTH_URL" || true)"
  printf '%s' "$body" | grep -q '"ok":true'
}

wait_for_health() {
  attempt=1
  while [ "$attempt" -le 20 ]; do
    if health_ok; then
      printf '%s\n' "Health check passed for APP_TAG=${NEW_TAG}"
      return 0
    fi
    attempt=$((attempt + 1))
    sleep 6
  done
  return 1
}

rollback() {
  printf '%s\n' "Health check failed; rolling back to ${previous}"
  set_app_tag "$previous"
  compose pull app || true
  compose up -d app
}

set_app_tag "$NEW_TAG"
compose pull app

if grep -q '^COMPOSE_PROFILES=.*backup' .env; then
  compose --profile backup build backup
fi

compose up -d app postgres
if grep -q '^COMPOSE_PROFILES=.*tunnel' .env; then
  compose --profile tunnel up -d cloudflared
fi
if grep -q '^COMPOSE_PROFILES=.*backup' .env; then
  compose --profile backup up -d backup
fi

if wait_for_health; then
  exit 0
fi

rollback
if wait_for_health; then
  printf '%s\n' "Rolled back to ${previous} after a failed health check" >&2
else
  printf '%s\n' "Rollback to ${previous} also failed the health check" >&2
fi
exit 1
