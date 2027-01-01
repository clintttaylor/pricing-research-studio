-- Study authoring, BYOP fielding, survey progress, and reconciliation.

alter table studies
  add column if not exists screener_questions jsonb not null default '[]'::jsonb,
  add column if not exists subgroup_questions jsonb not null default '[]'::jsonb,
  add column if not exists question_texts jsonb not null default '{}'::jsonb,
  add column if not exists byop jsonb not null default '{}'::jsonb,
  add column if not exists target_completes integer,
  add column if not exists screener_redirect_url text,
  add column if not exists first_fielded_at timestamptz,
  add column if not exists price_min numeric,
  add column if not exists price_max numeric;

alter table respondent_sessions
  add column if not exists current_step text not null default 'welcome',
  add column if not exists gg_state jsonb,
  add column if not exists byop_outcome text,
  add column if not exists byop_redirect_url text,
  add column if not exists fingerprint text,
  add column if not exists session_token text,
  add column if not exists first_question_at timestamptz,
  add column if not exists quality_status text not null default 'clean';

create unique index if not exists idx_respondent_sessions_token
  on respondent_sessions(session_token)
  where session_token is not null;

create table if not exists byop_events (
  id text primary key,
  study_id text not null references studies(id) on delete cascade,
  session_id text,
  external_respondent_id text,
  entry_params jsonb not null default '{}'::jsonb,
  event text not null,
  redirect_url text,
  occurred_at timestamptz not null default now()
);

create index if not exists idx_byop_events_study_id on byop_events(study_id);
