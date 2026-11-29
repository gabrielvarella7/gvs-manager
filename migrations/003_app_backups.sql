create table if not exists app_backups (
  id uuid primary key default gen_random_uuid(),
  day_key text not null,
  trigger text not null,
  payload jsonb not null,
  row_counts jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists app_backups_day_key_idx on app_backups (day_key);
create index if not exists app_backups_created_at_idx on app_backups (created_at desc);
