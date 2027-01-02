#!/bin/sh
set -eu

log() {
  printf '%s\n' "$*"
}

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

require_backup_env() {
  missing=""
  require_var POSTGRES_PASSWORD
  require_var R2_ACCOUNT_ID
  require_var R2_ACCESS_KEY_ID
  require_var R2_SECRET_ACCESS_KEY
  require_var BACKUP_ENCRYPTION_KEY
  if [ -n "$missing" ]; then
    fail "Backup cannot start; missing required environment variables:${missing}"
  fi
}

configure_rclone() {
  export RCLONE_CONFIG_R2_TYPE=s3
  export RCLONE_CONFIG_R2_PROVIDER=Cloudflare
  export RCLONE_CONFIG_R2_ACCESS_KEY_ID="$R2_ACCESS_KEY_ID"
  export RCLONE_CONFIG_R2_SECRET_ACCESS_KEY="$R2_SECRET_ACCESS_KEY"
  export RCLONE_CONFIG_R2_ENDPOINT="https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com"
  export RCLONE_CONFIG_R2_REGION=auto
  export RCLONE_CONFIG_R2_NO_CHECK_BUCKET=true
}

stamp_now() {
  date -u +%Y%m%dT%H%M%SZ
}

object_prefix() {
  printf 'prs'
}

run_backup() {
  require_backup_env
  configure_rclone

  bucket="${R2_BUCKET:-prs-db-backups}"
  stamp="$(stamp_now)"
  object_key="$(object_prefix)/${stamp}.dump.enc"
  workdir="$(mktemp -d)"
  dump_path="${workdir}/prs.dump"
  enc_path="${workdir}/prs.dump.enc"

  cleanup() {
    rm -rf "$workdir"
  }
  trap cleanup EXIT INT TERM

  log "Starting encrypted Postgres backup ${object_key}"

  export PGPASSWORD="$POSTGRES_PASSWORD"
  pg_dump \
    --format=custom \
    --no-owner \
    --host="${POSTGRES_HOST:-postgres}" \
    --username="${POSTGRES_USER:-prs}" \
    --dbname="${POSTGRES_DB:-prs}" \
    --file="$dump_path"

  openssl enc -aes-256-cbc -pbkdf2 -salt \
    -in "$dump_path" \
    -out "$enc_path" \
    -pass env:BACKUP_ENCRYPTION_KEY

  rm -f "$dump_path"

  rclone copyto "$enc_path" "r2:${bucket}/${object_key}"
  log "Backup uploaded to s3://${bucket}/${object_key}"

  apply_retention "$bucket"
  trap - EXIT INT TERM
  cleanup
}

apply_retention() {
  bucket="$1"
  days="${BACKUP_RETENTION_DAYS:-30}"
  case "$days" in
    ''|*[!0-9]*)
      fail "BACKUP_RETENTION_DAYS must be a positive integer"
      ;;
  esac
  if [ "$days" -lt 1 ]; then
    fail "BACKUP_RETENTION_DAYS must be a positive integer"
  fi

  cutoff="$(( $(date -u +%s) - days * 86400 ))"
  list_file="$(mktemp)"
  if ! rclone lsf "r2:${bucket}/$(object_prefix)/" --files-only > "$list_file"; then
    log "No existing backups found for retention cleanup"
    rm -f "$list_file"
    return 0
  fi

  while IFS= read -r name; do
    [ -n "$name" ] || continue
    stamp="${name%.dump.enc}"
    created="$(date -u -D '%Y%m%dT%H%M%SZ' -d "$stamp" +%s 2>/dev/null || true)"
    if [ -z "$created" ]; then
      continue
    fi
    if [ "$created" -lt "$cutoff" ]; then
      rclone deletefile "r2:${bucket}/$(object_prefix)/${name}"
      log "Deleted expired backup ${name}"
    fi
  done < "$list_file"

  rm -f "$list_file"
}

seconds_until_next_run() {
  hour="${BACKUP_HOUR_UTC:-3}"
  case "$hour" in
    ''|*[!0-9]*)
      hour=3
      ;;
  esac
  if [ "$hour" -gt 23 ]; then
    hour=3
  fi

  now_h="$(date -u +%H)"
  now_m="$(date -u +%M)"
  now_s="$(date -u +%S)"
  now_secs=$((10#$now_h * 3600 + 10#$now_m * 60 + 10#$now_s))
  target_secs=$((hour * 3600))
  if [ "$now_secs" -ge "$target_secs" ]; then
    printf '%s\n' "$((86400 - now_secs + target_secs))"
  else
    printf '%s\n' "$((target_secs - now_secs))"
  fi
}

run_nightly() {
  log "Nightly encrypted backup service started"
  while true; do
    if ! require_backup_env_soft; then
      log "Backup environment is incomplete; retrying in 1 hour"
      sleep 3600
      continue
    fi
    wait_secs="$(seconds_until_next_run)"
    log "Next backup in ${wait_secs} seconds"
    sleep "$wait_secs"
    if ! ( run_backup ); then
      log "Nightly backup failed; the service will retry at the next scheduled time"
    fi
  done
}

require_backup_env_soft() {
  missing=""
  require_var POSTGRES_PASSWORD
  require_var R2_ACCOUNT_ID
  require_var R2_ACCESS_KEY_ID
  require_var R2_SECRET_ACCESS_KEY
  require_var BACKUP_ENCRYPTION_KEY
  if [ -n "$missing" ]; then
    printf '%s\n' "Backup cannot start; missing required environment variables:${missing}" >&2
    return 1
  fi
  return 0
}

cmd="${1:-nightly}"
case "$cmd" in
  nightly)
    run_nightly
    ;;
  backup-now|backup)
    run_backup
    ;;
  restore)
    shift
    exec /usr/local/bin/restore.sh "$@"
    ;;
  *)
    fail "Unknown backup command: ${cmd}. Use nightly, backup-now, or restore."
    ;;
esac
