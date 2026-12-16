-- Deep Waters Grappling – Mux video hosting and tags.
-- Run once in Supabase: SQL Editor → New query → paste → Run. Safe to run again.
-- It only adds to the table: existing videos and the admin rules stay as they are.

-- Videos no longer have to come from YouTube.
alter table public.videos alter column youtube_id drop not null;

alter table public.videos
  add column if not exists tags            text[] not null default '{}',
  add column if not exists drive_id        text,  -- the Google Drive file a clip was imported from
  add column if not exists drive_folder_id text,
  add column if not exists mux_upload_id   text,
  add column if not exists mux_asset_id    text,
  add column if not exists mux_playback_id text,
  add column if not exists mux_status      text;

alter table public.videos drop constraint if exists videos_mux_status_check;
alter table public.videos add constraint videos_mux_status_check
  check (mux_status in ('waiting', 'processing', 'ready', 'errored'));

alter table public.videos drop constraint if exists videos_has_source_check;
alter table public.videos add constraint videos_has_source_check
  check (youtube_id is not null or drive_id is not null or mux_status is not null);

-- Each Drive file can only be imported once.
create unique index if not exists videos_drive_id_key on public.videos (drive_id);

-- The mux-webhook function marks videos as ready using the service role.
grant select, update on public.videos to service_role;

notify pgrst, 'reload schema';
