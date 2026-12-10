-- Team songs move to Cloudflare R2 (public bucket 440-songs, uploaded through the Edge Function
-- r2-file), so a team can keep a playlist instead of 3 songs. team_songs.path now holds either
-- 'site:<key>' (the 440-data song), a path in the old Supabase 'team-songs' bucket, or the song's
-- full public R2 url. The cap lives in one function; keep it in step with SONGS.max in
-- src/data/league.js.
create or replace function public.team_songs_max() returns int
language sql immutable as $$ select 20 $$;

create or replace function public.team_songs_cap() returns trigger
language plpgsql security definer set search_path = public as $$
declare cap int := public.team_songs_max();
begin
  if (select count(*) from public.team_songs where member_key = new.member_key) >= cap then
    raise exception 'A team can keep % songs. Remove one first.', cap;
  end if;
  return new;
end $$;
