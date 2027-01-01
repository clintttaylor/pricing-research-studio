-- Cached analysis, revocable share links, per-study purchases, and deck rate limits.

create table if not exists share_links (
  id text primary key,
  study_id text not null references studies(id) on delete cascade,
  token_hash text not null unique,
  created_by text not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_share_links_study_id on share_links(study_id);

create table if not exists study_purchases (
  id text primary key,
  workspace_id text not null references workspaces(id) on delete cascade,
  study_id text not null references studies(id) on delete cascade,
  stripe_session_id text unique,
  status text not null default 'paid',
  created_at timestamptz not null default now()
);

create index if not exists idx_study_purchases_study_id on study_purchases(study_id);

create table if not exists deck_export_events (
  id text primary key,
  user_id text not null,
  study_id text not null,
  format text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_deck_export_events_user_created
  on deck_export_events(user_id, created_at);
