-- SonicVault Option 1: Metadata & Playlists Cloud Sync Schema
-- Run this once in your Supabase Dashboard -> SQL Editor.

create table if not exists public.sv_user_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  settings jsonb not null default '{}'::jsonb,
  updated_at bigint not null default 0
);

create table if not exists public.sv_eq_presets (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  data jsonb not null,
  updated_at bigint not null default 0,
  deleted_at bigint,
  primary key (user_id, id)
);

create table if not exists public.sv_playlists (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  data jsonb not null,
  updated_at bigint not null default 0,
  deleted_at bigint,
  primary key (user_id, id)
);

create table if not exists public.sv_tracks (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  data jsonb not null,
  updated_at bigint not null default 0,
  deleted_at bigint,
  primary key (user_id, id)
);

create table if not exists public.sv_listening_history (
  user_id uuid not null references auth.users (id) on delete cascade,
  dedup_key text not null,
  track_id text not null,
  started_at bigint not null,
  listened_sec integer not null default 0,
  completed boolean not null default false,
  source_type text not null,
  primary key (user_id, dedup_key)
);

create index if not exists idx_sv_tracks_user_updated on public.sv_tracks (user_id, updated_at desc);
create index if not exists idx_sv_playlists_user_updated on public.sv_playlists (user_id, updated_at desc);
create index if not exists idx_sv_history_user_started on public.sv_listening_history (user_id, started_at desc);

-- Strict Row-Level Security: each user can only read/write their own rows.
grant usage on schema public to authenticated;
grant select, insert, update, delete on table
  public.sv_user_settings,
  public.sv_eq_presets,
  public.sv_playlists,
  public.sv_tracks,
  public.sv_listening_history
to authenticated;

alter table public.sv_user_settings enable row level security;
alter table public.sv_eq_presets enable row level security;
alter table public.sv_playlists enable row level security;
alter table public.sv_tracks enable row level security;
alter table public.sv_listening_history enable row level security;

drop policy if exists "sv_user_settings_owner" on public.sv_user_settings;
create policy "sv_user_settings_owner" on public.sv_user_settings
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "sv_eq_presets_owner" on public.sv_eq_presets;
create policy "sv_eq_presets_owner" on public.sv_eq_presets
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "sv_playlists_owner" on public.sv_playlists;
create policy "sv_playlists_owner" on public.sv_playlists
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "sv_tracks_owner" on public.sv_tracks;
create policy "sv_tracks_owner" on public.sv_tracks
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "sv_listening_history_owner" on public.sv_listening_history;
create policy "sv_listening_history_owner" on public.sv_listening_history
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
