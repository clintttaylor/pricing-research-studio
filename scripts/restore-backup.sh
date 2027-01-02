#!/bin/sh
set -eu

ROOT_DIR="$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)"
cd "$ROOT_DIR"

if [ "${1:-}" = "" ]; then
  printf '%s\n' "Usage: RESTORE_CONFIRM=yes $0 <object-key-or-local-file>" >&2
  exit 1
fi

if [ "${RESTORE_CONFIRM:-}" != "yes" ]; then
  printf '%s\n' "Refusing to restore. Re-run with RESTORE_CONFIRM=yes. This replaces the current database." >&2
  exit 1
fi

if docker compose ps --status running --services 2>/dev/null | grep -qx app; then
  printf '%s\n' "Stopping app before restore"
  docker compose stop app
fi

docker compose --profile backup run --rm \
  -e RESTORE_CONFIRM=yes \
  backup restore "$1"

printf '%s\n' "Starting app after restore"
docker compose up -d app
