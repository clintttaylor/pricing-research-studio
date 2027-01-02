# Pricing Research Studio

Pricing Research Studio helps product, pricing, and research teams run Van Westendorp, Newton-Miller-Smith, and Gabor-Granger pricing studies, with confidence ranges on price recommendations.

This repository is the Next.js application for [pricingresearchstudio.com](https://pricingresearchstudio.com). It deploys to AWS Lightsail with Postgres, Docker Compose, and a Cloudflare Tunnel.

## Local development

```bash
cp .env.example .env
npm ci
npm run dev
```

Useful checks:

```bash
npm run typecheck
npm run lint
npx vitest run
npm run build
```

## Docker

```bash
POSTGRES_PASSWORD=replace-with-postgres-password docker compose up --build
```

Optional Cloudflare Tunnel profile:

```bash
POSTGRES_PASSWORD=replace-with-postgres-password docker compose --profile tunnel up --build
```

## Production deploy and backups

Pushes to `main` run CI, then the Deploy workflow builds `ghcr.io/clintttaylor/pricing-research-studio:<sha>` and `:main` and updates `/opt/prs` on Lightsail. Manual deploys use the Deploy workflow `workflow_dispatch` trigger. The host keeps `127.0.0.1:3000` loopback-only and rolls back if `/api/health` fails.

Nightly encrypted Postgres dumps go to the private Cloudflare R2 bucket `prs-db-backups`. See [deploy/README.md](deploy/README.md) for the GitHub Actions secrets, `/opt/prs/.env` variables, `backup-now`, and restore steps.

```bash
./scripts/backup-now.sh
RESTORE_CONFIRM=yes ./scripts/restore-backup.sh prs/YYYYMMDDTHHMMSSZ.dump.enc
```

## Database

Initial schema lives in `db/migrations/001_init.sql`. Apply migrations with:

```bash
DATABASE_URL=postgres://prs:password@localhost:5432/prs npm run migrate
```

## Methodology

The pricing engine in `src/lib/pricing/` implements the approved MVP defaults: original Van Westendorp curves, strict price-order checks, Newton-Miller-Smith weights of 0.70 / 0.50 / 0.30 / 0.10 / 0.00, adaptive Gabor-Granger staircases, and 1,000-resample bootstrap confidence ranges.

## Study fielding

Workspace study authoring lives at `/studies`. Respondents open `/s/{studyCode}` with no login. Bring Your Own Panel uses the five standard disposition redirects. Public panel guides are at `/guides/panels`. The free browser calculator is at `/calculator`.

Apply `db/migrations/002_study_authoring_byop.sql` after the initial schema. If `DATABASE_URL` is unset, local development uses an in-memory store.

## Results, decks, and billing

Study results live at `/studies/{id}/results`. Paid studies can download 8-slide PPTX and PDF decks. Team and Agency workspaces can create revocable read-only `/share/{shareToken}` links. Public pages include `/methodology`, `/help`, and `/pricing`. Stripe Checkout uses `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` when those environment variables are set.

Apply `db/migrations/003_results_share_billing.sql` after the study-authoring schema.

Run the independent methodology benchmark with:

```bash
python3 benchmarks/python_ground_truth.py
```
