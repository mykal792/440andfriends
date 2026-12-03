-- 440 & Friends: members-only (private) posts (run once in the Supabase SQL Editor).
-- A private post, its polls, votes, comments and Roll Call can only be read by
-- signed-in league members. The author or the commish can switch it either way
-- at any time. Running this twice is harmless.
begin;

alter table public.posts add column if not exists private boolean not null default false;

-- posts: public ones for everyone, private ones for members only
drop policy if exists "anyone reads posts" on public.posts;
create policy "anyone reads posts" on public.posts for select
  using (not private or public.my_key() is not null);

-- everything hanging off a post follows the post (these checks run with the
-- reader's own permissions, so a hidden post hides its polls, comments, etc.)
drop policy if exists "anyone reads polls" on public.polls;
create policy "anyone reads polls" on public.polls for select
  using (post_id is null or exists (select 1 from public.posts p where p.id = polls.post_id));

drop policy if exists "anyone reads answers" on public.poll_options;
create policy "anyone reads answers" on public.poll_options for select
  using (exists (select 1 from public.polls q where q.id = poll_options.poll_id));

drop policy if exists "see votes when allowed" on public.votes;
create policy "see votes when allowed" on public.votes for select
  using ((member_key = public.my_key() or public.can_see_votes(poll_id))
         and exists (select 1 from public.polls q where q.id = votes.poll_id));

drop policy if exists "anyone reads comments" on public.comments;
create policy "anyone reads comments" on public.comments for select
  using ((post_id is null or exists (select 1 from public.posts p where p.id = comments.post_id))
     and (poll_id is null or exists (select 1 from public.polls q where q.id = comments.poll_id)));

drop policy if exists "anyone reads roll call" on public.post_views;
create policy "anyone reads roll call" on public.post_views for select
  using (exists (select 1 from public.posts p where p.id = post_views.post_id));

drop policy if exists "anyone reads likes" on public.likes;
create policy "anyone reads likes" on public.likes for select
  using (target_type = 'comment'
      or (target_type = 'post' and exists (select 1 from public.posts p where p.id = likes.target_id))
      or (target_type = 'poll' and exists (select 1 from public.polls q where q.id = likes.target_id)));

-- the season counters only count what the reader can see
create or replace function public.season_stats()
returns table (season int, posts int, last_post timestamptz, views int, polls int, last_poll timestamptz, votes int)
language sql stable security definer set search_path = public as $$
  with vis as (select * from public.posts where not private or public.my_key() is not null),
       vpolls as (select q.* from public.polls q where q.post_id is null or q.post_id in (select id from vis))
  select s.year,
    (select count(*)::int from vis p where p.season = s.year),
    (select max(created_at) from vis p where p.season = s.year),
    (select count(*)::int from public.post_views v join vis p on p.id = v.post_id where p.season = s.year),
    (select count(*)::int from vpolls q where q.season = s.year),
    (select max(created_at) from vpolls q where q.season = s.year),
    (select count(*)::int from public.votes v join vpolls q on q.id = v.poll_id where q.season = s.year)
  from public.seasons s order by s.year desc
$$;

commit;
