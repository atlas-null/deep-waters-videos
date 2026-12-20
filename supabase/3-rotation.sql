-- Deep Waters Grappling – remove videos from Mux after 3 months.
-- Run this after the server functions are deployed (README step 3). Safe to run again.
--
-- WARNING: a video deleted from Mux can't be recovered. Make sure the gym has its own copy first.
-- BEFORE running: replace PASTE_CLEANUP_SECRET below with the CLEANUP_SECRET you gave the functions.

-- Videos filmed more than 3 months before the newest one. A date in the future (a typo) counts as
-- today, so it can't push every other video out. src/lib/dates.ts has the same rule for the site.
create or replace function public.expired_mux_videos()
returns table (id uuid, mux_asset_id text)
language sql stable
set search_path = ''
as $$
  select v.id, v.mux_asset_id
  from public.videos v
  where v.mux_asset_id is not null
    and v.practice_date < (
      select least(max(n.practice_date), current_date) - interval '3 months' from public.videos n
    )
  order by v.practice_date;
$$;

-- Only the server functions may call it.
revoke execute on function public.expired_mux_videos() from public, anon, authenticated;
grant execute on function public.expired_mux_videos() to service_role;

-- Keep the secret in Supabase's vault.
delete from vault.secrets where name = 'cleanup_secret';
select vault.create_secret('PASTE_CLEANUP_SECRET', 'cleanup_secret');

-- Run the cleanup every day at 09:00 UTC.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('mux-cleanup', '0 9 * * *', $$
  select net.http_post(
    url := 'https://buihkbmxktoqtwixsunh.supabase.co/functions/v1/mux-cleanup',
    headers := jsonb_build_object(
      'x-cleanup-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cleanup_secret')
    )
  );
$$);

-- To pause the cleanup: select cron.unschedule('mux-cleanup');

notify pgrst, 'reload schema';
