-- 036: the podcast gets play counts, comments, reactions and call-in questions. Run after 031. Running it again is harmless.

-- ---------------------------------------------------------------- play counts ---
-- every press of play on an episode counts (not unique listeners); old Wix numbers are set by hand
alter table public.podcast_episodes add column if not exists plays integer not null default 0;

create or replace function public.podcast_play(ep uuid) returns integer
language sql security definer set search_path = public as $$
  update public.podcast_episodes set plays = plays + 1 where id = ep returning plays;
$$;
revoke all on function public.podcast_play(uuid) from public;
grant execute on function public.podcast_play(uuid) to anon, authenticated;

-- ---------------------------------------------------------------- comments ---
create table if not exists public.podcast_comments (
  id         uuid primary key default gen_random_uuid(),
  episode_id uuid not null references public.podcast_episodes(id) on delete cascade,
  author     text not null default public.my_key() references public.members(key),
  body       text not null check (length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now(),
  edited_at  timestamptz
);
create index if not exists podcast_comments_ep on public.podcast_comments (episode_id, created_at);
alter table public.podcast_comments enable row level security;
drop policy if exists "members read podcast comments" on public.podcast_comments;
create policy "members read podcast comments" on public.podcast_comments for select to authenticated using (public.my_key() is not null);
drop policy if exists "own podcast comments" on public.podcast_comments;
create policy "own podcast comments" on public.podcast_comments for insert to authenticated with check (author = public.my_key());
drop policy if exists "edit own podcast comments" on public.podcast_comments;
create policy "edit own podcast comments" on public.podcast_comments for update to authenticated using (author = public.my_key()) with check (author = public.my_key());
drop policy if exists "delete podcast comments" on public.podcast_comments;
create policy "delete podcast comments" on public.podcast_comments for delete to authenticated using (author = public.my_key() or public.is_commish());
grant select, insert, update, delete on public.podcast_comments to authenticated;

-- ---------------------------------------------------------------- reactions (the site's one set) ---
create table if not exists public.podcast_reactions (
  episode_id uuid not null references public.podcast_episodes(id) on delete cascade,
  member_key text not null default public.my_key() references public.members(key),
  reaction   text not null check (reaction in ('heart', 'laugh', 'up', 'down', 'haha', 'bang', 'q', 'fire', 'dead')),
  created_at timestamptz not null default now(),
  primary key (episode_id, member_key)
);
alter table public.podcast_reactions enable row level security;
drop policy if exists "members read podcast reactions" on public.podcast_reactions;
create policy "members read podcast reactions" on public.podcast_reactions for select to authenticated using (public.my_key() is not null);
drop policy if exists "own podcast reactions" on public.podcast_reactions;
create policy "own podcast reactions" on public.podcast_reactions for all to authenticated using (member_key = public.my_key()) with check (member_key = public.my_key());
grant select, insert, update, delete on public.podcast_reactions to authenticated;

-- comment + reaction counts for everyone (logged-out listeners see the numbers, not who)
create or replace function public.podcast_talk() returns table (episode_id uuid, comments integer, reactions integer)
language sql stable security definer set search_path = public as $$
  select e.id,
    (select count(*)::int from public.podcast_comments c where c.episode_id = e.id),
    (select count(*)::int from public.podcast_reactions r where r.episode_id = e.id)
  from public.podcast_episodes e;
$$;
grant execute on function public.podcast_talk() to anon, authenticated;

-- ---------------------------------------------------------------- call-in questions ---
-- a member records a question in the browser; it goes to the podcast bucket (r2-file kind 'question') and
-- lands in the hosts' inbox on the Podcast page. The member sees their own; hosts see all.
create table if not exists public.podcast_questions (
  id         uuid primary key default gen_random_uuid(),
  member_key text not null default public.my_key() references public.members(key),
  file_key   text not null check (file_key ~ '^podcast/questions/[0-9a-f-]{36}\.(webm|m4a|mp4|ogg|mp3|wav)$'),
  file_type  text,
  dur        real,
  note       text check (note is null or length(note) <= 500),
  created_at timestamptz not null default now(),
  played_at  timestamptz,
  used       boolean not null default false
);
create index if not exists podcast_questions_new on public.podcast_questions (created_at desc);
alter table public.podcast_questions enable row level security;
drop policy if exists "read podcast questions" on public.podcast_questions;
create policy "read podcast questions" on public.podcast_questions for select to authenticated using (member_key = public.my_key() or public.podcast_is_host());
drop policy if exists "send podcast questions" on public.podcast_questions;
create policy "send podcast questions" on public.podcast_questions for insert to authenticated with check (member_key = public.my_key());
drop policy if exists "hosts mark podcast questions" on public.podcast_questions;
create policy "hosts mark podcast questions" on public.podcast_questions for update to authenticated using (public.podcast_is_host()) with check (public.podcast_is_host());
drop policy if exists "delete podcast questions" on public.podcast_questions;
create policy "delete podcast questions" on public.podcast_questions for delete to authenticated using (member_key = public.my_key() or public.podcast_is_host());
grant select, insert, update, delete on public.podcast_questions to authenticated;

-- a new question = a bell notice for each host (kind 'podcast-q', no email)
create or replace function public.podcast_tell_hosts() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.notifications (member_key, kind, actor, body, emailed_at)
  select distinct k, 'podcast-q', new.member_key, coalesce(new.note, ''), now()
  from (select member_key as k from public.podcast_hosts
        union select key from public.members where is_commish) h
  where k is distinct from new.member_key and exists (select 1 from public.members m where m.key = k and m.active);
  return new;
end $$;
drop trigger if exists podcast_tell_hosts on public.podcast_questions;
create trigger podcast_tell_hosts after insert on public.podcast_questions for each row execute function public.podcast_tell_hosts();

-- ---------------------------------------------------------------- the old Wix play counts (Top Tracks, Jul 2021 - Dec 2026) ---
-- by episode number; never lowers a count that has already grown on the new site
update public.podcast_episodes e set plays = greatest(e.plays, w.n)
from (values (1, 8), (2, 10), (3, 3), (4, 3), (5, 14), (6, 1), (7, 7), (8, 11), (9, 34), (10, 24), (11, 43), (12, 61)) as w(num, n)
where e.number = w.num;

-- ---------------------------------------------------------------- sound lines ---
-- each episode's loudness, 10 readings a second (one byte each, base64), worked out in the host's browser
-- when the episode is uploaded; the player's sound bars follow it. Its own table so the episode list stays light.
create table if not exists public.podcast_peaks (
  episode_id uuid primary key references public.podcast_episodes(id) on delete cascade,
  rate       int  not null default 10,
  peaks      text not null check (length(peaks) <= 200000)
);
alter table public.podcast_peaks enable row level security;
grant select on public.podcast_peaks to anon, authenticated;
grant insert, update, delete on public.podcast_peaks to authenticated;
drop policy if exists "read podcast peaks" on public.podcast_peaks;
create policy "read podcast peaks" on public.podcast_peaks for select using (true);
drop policy if exists "hosts write podcast peaks" on public.podcast_peaks;
create policy "hosts write podcast peaks" on public.podcast_peaks for all to authenticated using (public.podcast_is_host()) with check (public.podcast_is_host());
