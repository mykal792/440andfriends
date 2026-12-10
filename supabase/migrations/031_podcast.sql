-- 031: The Podcast. Episode details live here; the audio files live in a Cloudflare R2 bucket
-- (too big for Supabase's free storage: ~80 MB an hour), played from its public address
-- (PODCAST.audioUrl in src/data/league.js; owner: anyone may listen). The Edge Function `r2-file`
-- hands a host a short-lived link to upload a file.
-- Hosts (podcast_hosts) add, edit and delete episodes; the commish can too. Anyone can read the
-- episodes; a signed-in member keeps their own place in each one (podcast_listens).
-- A new episode sends every member a bell notice (kind 'podcast', no email).
-- Run after 030. Running it again is harmless.

create table if not exists public.podcast_hosts (
  member_key text primary key references public.members(key) on delete cascade,
  added_at   timestamptz not null default now()
);
insert into public.podcast_hosts (member_key)
select k from (values ('schilling'), ('scarpitti')) v(k)
where exists (select 1 from public.members m where m.key = v.k)
on conflict do nothing;

create or replace function public.podcast_is_host() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_commish() or exists (select 1 from public.podcast_hosts where member_key = public.my_key())
$$;
grant execute on function public.podcast_is_host() to anon, authenticated;

create table if not exists public.podcast_episodes (
  id           uuid primary key default gen_random_uuid(),
  season       int  not null,                                  -- the league season it belongs to
  number       int,                                            -- episode number (shown as "Episode 12")
  title        text not null check (length(title) between 1 and 140),
  notes        text not null default '' check (length(notes) <= 4000),
  file_key     text not null,                                  -- the object's key in the R2 bucket
  file_type    text not null default 'audio/mpeg',
  file_size    bigint,
  dur          real,                                           -- seconds
  hosts        text[] not null default '{}',                   -- member keys on the mic
  published_at timestamptz not null default now(),
  created_by   text references public.members(key) default public.my_key(),
  created_at   timestamptz not null default now()
);
create index if not exists podcast_episodes_order on public.podcast_episodes (published_at desc);

create table if not exists public.podcast_listens (
  member_key text not null references public.members(key) on delete cascade,
  episode_id uuid not null references public.podcast_episodes(id) on delete cascade,
  pos_s      real not null default 0 check (pos_s >= 0),
  done       boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (member_key, episode_id)
);

alter table public.podcast_hosts enable row level security;
alter table public.podcast_episodes enable row level security;
alter table public.podcast_listens enable row level security;
grant select on public.podcast_hosts, public.podcast_episodes to anon, authenticated;
grant select on public.podcast_listens to authenticated;
grant insert, update, delete on public.podcast_hosts, public.podcast_episodes, public.podcast_listens to authenticated;

drop policy if exists "members read hosts" on public.podcast_hosts;
drop policy if exists "read hosts" on public.podcast_hosts;
create policy "read hosts" on public.podcast_hosts for select using (true);
drop policy if exists "commish hosts" on public.podcast_hosts;
create policy "commish hosts" on public.podcast_hosts for all to authenticated
  using (public.is_commish()) with check (public.is_commish());

drop policy if exists "members read episodes" on public.podcast_episodes;
drop policy if exists "read episodes" on public.podcast_episodes;
create policy "read episodes" on public.podcast_episodes for select using (true);
drop policy if exists "hosts write episodes" on public.podcast_episodes;
create policy "hosts write episodes" on public.podcast_episodes for all to authenticated
  using (public.podcast_is_host()) with check (public.podcast_is_host());

drop policy if exists "own listens" on public.podcast_listens;
create policy "own listens" on public.podcast_listens for all to authenticated
  using (member_key = public.my_key()) with check (member_key = public.my_key());

-- how many members have listened to each episode (a minute in, or finished); names stay private, anyone sees the counts
create or replace function public.podcast_counts()
returns table (episode_id uuid, listeners int)
language sql stable security definer set search_path = public as $$
  select l.episode_id, count(*)::int from public.podcast_listens l
  where l.done or l.pos_s >= 60
  group by l.episode_id
$$;
grant execute on function public.podcast_counts() to anon, authenticated;

-- tell the league when an episode goes up (bell only, no email)
create or replace function public.podcast_tell_all() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.published_at <= now() + interval '1 minute' then
    insert into public.notifications (member_key, kind, actor, body, emailed_at)
    select m.key, 'podcast', coalesce(new.created_by, public.my_key()), new.title, now()
    from public.members m where m.active and m.key is distinct from coalesce(new.created_by, public.my_key());
  end if;
  return new;
end $$;
drop trigger if exists podcast_tell_all on public.podcast_episodes;
create trigger podcast_tell_all after insert on public.podcast_episodes for each row execute function public.podcast_tell_all();
