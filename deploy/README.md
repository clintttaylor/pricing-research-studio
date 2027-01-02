# Production deploy and backups

Pricing Research Studio runs on a 2 GB AWS Lightsail instance in `us-east-2` with Docker Compose in `/opt/prs`. Public traffic should enter through the Cloudflare Tunnel. The app port stays bound to `127.0.0.1:3000`.

Container memory limits are `app` 768m, `postgres` 384m, `cloudflared` 64m, and `backup` 96m.

## GitHub Actions secrets

Add these repository secrets before the first automated Lightsail deploy. Until `LIGHTSAIL_SSH_HOST`, `LIGHTSAIL_SSH_USER`, and `LIGHTSAIL_SSH_KEY` exist, the Deploy workflow builds and pushes the image, then skips the host deploy with a clear log message.

| Secret | Purpose |
| --- | --- |
| `LIGHTSAIL_SSH_HOST` | Lightsail hostname or IP used for SSH |
| `LIGHTSAIL_SSH_USER` | SSH user on the Lightsail host |
| `LIGHTSAIL_SSH_KEY` | Private key for that SSH user |
| `CF_ACCESS_CLIENT_ID` | Optional Cloudflare Access service token ID |
| `CF_ACCESS_CLIENT_SECRET` | Optional Cloudflare Access service token secret |
| `HEALTHCHECK_URL` | Optional public health URL. Defaults to `https://pricingresearchstudio.com/api/health` |

When both Cloudflare Access secrets are set, deploy uses `cloudflared access ssh` and the public health check sends `CF-Access-Client-Id` and `CF-Access-Client-Secret`. When they are unset, deploy uses standard SSH.

The Deploy workflow starts after `CI` succeeds on `main`, and it can also be started manually with `workflow_dispatch`. It pushes:

- `ghcr.io/clintttaylor/pricing-research-studio:<sha>`
- `ghcr.io/clintttaylor/pricing-research-studio:main`

On the host it records the previous `APP_TAG`, syncs `docker-compose.yml` and the backup scripts, pulls the new image, restarts `app`, checks `/api/health`, and rolls back if the local health check fails.

## Lightsail `/opt/prs/.env`

Keep real values only on the host.

```bash
NODE_ENV=production
APP_URL=https://pricingresearchstudio.com
POSTGRES_PASSWORD=replace-with-postgres-password
PRELAUNCH_NOINDEX=true
CLOUDFLARE_TUNNEL_TOKEN=replace-with-cloudflare-tunnel-token
COMPOSE_PROFILES=tunnel,backup
APP_TAG=main

R2_ACCOUNT_ID=replace-with-cloudflare-account-id
R2_ACCESS_KEY_ID=replace-with-r2-access-key
R2_SECRET_ACCESS_KEY=replace-with-r2-secret-key
R2_BUCKET=prs-db-backups
BACKUP_ENCRYPTION_KEY=replace-with-backup-passphrase
BACKUP_RETENTION_DAYS=30
```

`POSTGRES_PASSWORD` is required. Compose refuses to start without it.

Create an R2 API token with Object Read and Write on the private `prs-db-backups` bucket, then store the access key pair in `/opt/prs/.env`. The backup job uploads to `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`.

## Nightly backups

With `COMPOSE_PROFILES=tunnel,backup`, Compose starts the `backup` service. It waits until 03:00 UTC, writes an encrypted `pg_dump`, uploads it to R2, and deletes objects older than `BACKUP_RETENTION_DAYS` (default 30).

If required R2 or encryption variables are missing, the job logs the missing names and retries later. It does not print secret values.

One-shot backup:

```bash
cd /opt/prs
./scripts/backup-now.sh
```

## Restore

Restoring replaces the current database. Stop writes first by letting the restore script stop `app`.

```bash
cd /opt/prs
RESTORE_CONFIRM=yes ./scripts/restore-backup.sh prs/YYYYMMDDTHHMMSSZ.dump.enc
```

The restore script downloads the object when needed, decrypts it with `BACKUP_ENCRYPTION_KEY`, runs `pg_restore`, and starts `app` again.
