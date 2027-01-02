#!/bin/sh
set -eu

fail() {
  printf '%s\n' "$*" >&2
  exit 1
}

require_var() {
  name="$1"
  eval "value=\${$name:-}"
  if [ -z "$value" ]; then
    missing="${missing} ${name}"
  fi
}

if [ "${RESTORE_CONFIRM:-}" != "yes" ]; then
  fail "Refusing to restore. Re-run with RESTORE_CONFIRM=yes after stopping the app."
fi

object_key="${1:-}"
if [ -z "$object_key" ]; then
  fail "Usage: restore.sh <object-key-or-local-file>"
fi

missing=""
require_var POSTGRES_PASSWORD
require_var BACKUP_ENCRYPTION_KEY
if [ -n "$missing" ]; then
  fail "Restore cannot start; missing required environment variables:${missing}"
fi

workdir="$(mktemp -d)"
enc_path="${workdir}/prs.dump.enc"
dump_path="${workdir}/prs.dump"

cleanup() {
  rm -rf "$workdir"
}
trap cleanup EXIT INT TERM

if [ -f "$object_key" ]; then
  cp "$object_key" "$enc_path"
else
  missing=""
  require_var R2_ACCOUNT_ID
  require_var R2_ACCESS_KEY_ID
  require_var R2_SECRET_ACCESS_KEY
  if [ -n "$missing" ]; then
    fail "Restore from object storage cannot start; missing required environment variables:${missing}"
  fi

  export RCLONE_CONFIG_R2_TYPE=s3
  export RCLONE_CONFIG_R2_PROVIDER=Cloudflare
  export RCLONE_CONFIG_R2_ACCESS_KEY_ID="$R2_ACCESS_KEY_ID"
  export RCLONE_CONFIG_R2_SECRET_ACCESS_KEY="$R2_SECRET_ACCESS_KEY"
  export RCLONE_CONFIG_R2_ENDPOINT="https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com"
  export RCLONE_CONFIG_R2_REGION=auto
  export RCLONE_CONFIG_R2_NO_CHECK_BUCKET=true

  bucket="${R2_BUCKET:-prs-db-backups}"
  rclone copyto "r2:${bucket}/${object_key}" "$enc_path"
fi

openssl enc -d -aes-256-cbc -pbkdf2 \
  -in "$enc_path" \
  -out "$dump_path" \
  -pass env:BACKUP_ENCRYPTION_KEY

export PGPASSWORD="$POSTGRES_PASSWORD"
pg_restore \
  --clean \
  --if-exists \
  --no-owner \
  --host="${POSTGRES_HOST:-postgres}" \
  --username="${POSTGRES_USER:-prs}" \
  --dbname="${POSTGRES_DB:-prs}" \
  "$dump_path"

printf '%s\n' "Restore completed from ${object_key}"
