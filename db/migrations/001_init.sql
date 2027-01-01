-- Pricing Research Studio foundation: local users, workspaces, RBAC,
-- studies, respondent sessions, and cached analysis snapshots.

create table if not exists users (
  id text primary key,
  mrs_user_id text not null unique,
  email text not null unique,
  password_hash text not null,
  display_name text not null default '',
  email_verified_at timestamptz,
  needs_broker_sync boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint users_mrs_user_id_check check (mrs_user_id ~ '^usr_[0-9a-f]{18}$'),
  constraint users_id_matches_mrs check (id = mrs_user_id)
);

create table if not exists sessions (
  token_hash text primary key,
  user_id text not null references users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_sessions_user_id on sessions(user_id);

create table if not exists workspaces (
  id text primary key,
  name text not null,
  plan text not null default 'free',
  billing_interval text,
  subscription_status text not null default 'none',
  stripe_customer_id text,
  stripe_subscription_id text,
  seat_limit integer not null default 1,
  created_at timestamptz not null default now(),
  constraint workspaces_plan_check check (plan in ('free', 'per_study', 'team', 'agency')),
  constraint workspaces_billing_interval_check check (
    billing_interval is null or billing_interval in ('month', 'year')
  )
);

create table if not exists workspace_members (
  workspace_id text not null references workspaces(id) on delete cascade,
  user_id text not null references users(id) on delete cascade,
  email text not null default '',
  display_name text not null default '',
  role text not null,
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id),
  constraint workspace_members_role_check check (
    role in ('owner', 'administrator', 'creator', 'editor', 'viewer')
  )
);

create index if not exists idx_workspace_members_user_id on workspace_members(user_id);

create table if not exists workspace_invites (
  id text primary key,
  workspace_id text not null references workspaces(id) on delete cascade,
  email text not null,
  role text not null,
  token_hash text not null unique,
  invited_by text not null,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  constraint workspace_invites_role_check check (
    role in ('administrator', 'creator', 'editor', 'viewer')
  )
);

create table if not exists studies (
  id text primary key,
  workspace_id text not null references workspaces(id) on delete cascade,
  owner_user_id text not null references users(id),
  title text not null,
  study_code text not null unique,
  mode text not null,
  status text not null default 'draft',
  product_concept jsonb not null default '{}'::jsonb,
  currency text not null default 'USD',
  billing_cadence text not null default 'per_month',
  price_ladder jsonb,
  nms_weights jsonb,
  curve_convention text not null default 'original',
  bootstrap_replicates integer not null default 1000,
  ci_level numeric not null default 0.90,
  include_out_of_order boolean not null default false,
  exclude_flagged_outliers boolean not null default false,
  split_sample boolean not null default false,
  source_blueprint jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint studies_mode_check check (
    mode in ('van_westendorp', 'van_westendorp_nms', 'gabor_granger', 'combined_vw_nms_gg')
  ),
  constraint studies_status_check check (
    status in ('draft', 'fielding', 'paused', 'closed')
  ),
  constraint studies_currency_check check (currency ~ '^[A-Z]{3}$'),
  constraint studies_cadence_check check (
    billing_cadence in ('per_month', 'per_seat_month', 'per_year', 'one_time')
  ),
  constraint studies_convention_check check (
    curve_convention in ('original', 'narrower')
  )
);

create index if not exists idx_studies_workspace_id on studies(workspace_id);
create index if not exists idx_studies_owner_user_id on studies(owner_user_id);

create table if not exists respondent_sessions (
  id text primary key,
  study_id text not null references studies(id) on delete cascade,
  respondent_id text,
  status text not null default 'in_progress',
  disposition text,
  is_test boolean not null default false,
  duration_ms integer,
  too_cheap numeric,
  bargain numeric,
  expensive numeric,
  too_expensive numeric,
  nms_bargain_intent integer,
  nms_expensive_intent integer,
  gg_max_accepted_index integer,
  gg_start_index integer,
  answers jsonb not null default '{}'::jsonb,
  entry_params jsonb not null default '{}'::jsonb,
  exclusion_reason text,
  soft_flags jsonb not null default '[]'::jsonb,
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  constraint respondent_sessions_status_check check (
    status in ('in_progress', 'completed', 'screenout', 'quality_fail', 'over_quota', 'duplicate')
  ),
  constraint respondent_sessions_intent_bargain_check check (
    nms_bargain_intent is null or nms_bargain_intent between 1 and 5
  ),
  constraint respondent_sessions_intent_expensive_check check (
    nms_expensive_intent is null or nms_expensive_intent between 1 and 5
  )
);

create index if not exists idx_respondent_sessions_study_id on respondent_sessions(study_id);
create index if not exists idx_respondent_sessions_respondent_id
  on respondent_sessions(study_id, respondent_id);

create table if not exists analysis_snapshots (
  id text primary key,
  study_id text not null references studies(id) on delete cascade,
  snapshot_hash text not null,
  settings_hash text not null,
  mode text not null,
  result jsonb not null,
  created_at timestamptz not null default now(),
  unique (study_id, snapshot_hash, settings_hash)
);

create index if not exists idx_analysis_snapshots_study on analysis_snapshots(study_id);
