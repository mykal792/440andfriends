-- 440 & Friends: counters for the Updates page (run once in the Supabase SQL Editor).
-- Read-only helpers. They return totals only, never who voted for what, so
-- anonymous polls stay anonymous.
begin;

-- How many people have voted in each poll (shown on every poll, even anonymous ones).
create or replace function public.poll_voter_counts(ids uuid[])
returns table (poll_id uuid, voters int)
language sql stable security definer set search_path = public as $$
  select v.poll_id, count(distinct v.member_key)::int
  from public.votes v where v.poll_id = any(ids) group by v.poll_id
$$;

-- One row per season for the Updates landing page: post/poll counts, the date
-- of the latest one, total Roll Call views and total votes.
create or replace function public.season_stats()
returns table (season int, posts int, last_post timestamptz, views int, polls int, last_poll timestamptz, votes int)
language sql stable security definer set search_path = public as $$
  select s.year,
    (select count(*)::int from public.posts p where p.season = s.year),
    (select max(created_at) from public.posts p where p.season = s.year),
    (select count(*)::int from public.post_views v join public.posts p on p.id = v.post_id where p.season = s.year),
    (select count(*)::int from public.polls q where q.season = s.year),
    (select max(created_at) from public.polls q where q.season = s.year),
    (select count(*)::int from public.votes v join public.polls q on q.id = v.poll_id where q.season = s.year)
  from public.seasons s order by s.year desc
$$;

grant execute on function public.poll_voter_counts(uuid[]), public.season_stats() to anon, authenticated;

commit;
