-- 008: polls built into a weekly update (the rivalry picks inside the update's HTML).
-- They live only inside that update: not in the Polls tab, not on the home page,
-- and they don't count toward the season's poll totals.
alter table public.polls add column if not exists in_update boolean not null default false;

create or replace function public.season_stats()
returns table (season int, posts int, last_post timestamptz, views int, polls int, last_poll timestamptz, votes int)
language sql stable security definer set search_path = public as $$
  with vis as (select * from public.posts where not private or public.my_key() is not null),
       vpolls as (select q.* from public.polls q where not q.in_update and (q.post_id is null or q.post_id in (select id from vis)))
  select s.year,
    (select count(*)::int from vis p where p.season = s.year),
    (select max(created_at) from vis p where p.season = s.year),
    (select count(*)::int from public.post_views v join vis p on p.id = v.post_id where p.season = s.year),
    (select count(*)::int from vpolls q where q.season = s.year),
    (select max(created_at) from vpolls q where q.season = s.year),
    (select count(*)::int from public.votes v join vpolls q on q.id = v.poll_id where q.season = s.year)
  from public.seasons s order by s.year desc
$$;
