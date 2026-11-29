alter table app_backups
  add column if not exists owner_sub text,
  add column if not exists stage text;

create index if not exists app_backups_owner_day_idx
  on app_backups (owner_sub, day_key);
