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

## Database

Initial schema lives in `db/migrations/001_init.sql`. Apply migrations with:

```bash
DATABASE_URL=postgres://prs:password@localhost:5432/prs npm run migrate
```

## Methodology

The pricing engine in `src/lib/pricing/` implements the approved MVP defaults: original Van Westendorp curves, strict price-order checks, Newton-Miller-Smith weights of 0.70 / 0.50 / 0.30 / 0.10 / 0.00, adaptive Gabor-Granger staircases, and 1,000-resample bootstrap confidence ranges.
