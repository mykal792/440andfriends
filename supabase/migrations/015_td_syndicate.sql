-- 015: Touchdown Syndicate picks. One anytime-TD pick per member per week, one
-- member per player per week (first come, first served). Sunday games only; picks
-- lock Sunday 12:00 PM ET and open when the week before locks. Dean is a follower,
-- not a team, so he can't pick. Run after 001. Running it again is harmless.

create table if not exists public.td_seasons (
  season       int primary key,
  week1_sunday date not null          -- the Sunday of week 1
);
insert into public.td_seasons (season, week1_sunday) values (2026, '2026-09-13')
  on conflict (season) do update set week1_sunday = excluded.week1_sunday;

-- When a week's picks lock: that week's Sunday at 12:00 PM New York time.
create or replace function public.td_lock(s int, w int) returns timestamptz
language sql stable security definer set search_path = public as $$
  select ((t.week1_sunday + 7 * (w - 1))::timestamp + time '12:00') at time zone 'America/New_York'
  from public.td_seasons t where t.season = s
$$;

-- Picks for a week can be made, changed or taken back between the lock of the
-- week before and this week's lock.
create or replace function public.td_open(s int, w int) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(now() < public.td_lock(s, w) and now() >= public.td_lock(s, w) - interval '7 days', false)
$$;

create table if not exists public.td_picks (
  season      int  not null,
  week        int  not null check (week between 1 and 18),
  member_key  text not null default public.my_key() references public.members(key),
  player_id   text not null,
  player_name text not null check (char_length(player_name) <= 60),
  team        text not null check (char_length(team) <= 4),
  pos         text not null check (pos in ('QB', 'RB', 'WR', 'TE')),
  odds        text check (odds is null or odds ~ '^[+-][0-9]{3,6}$'),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (season, week, member_key),
  unique (season, week, player_id)
);
alter table public.td_picks replica identity full;

alter table public.td_seasons enable row level security;
alter table public.td_picks enable row level security;
grant select on public.td_seasons to authenticated;
grant select, insert, update, delete on public.td_picks to authenticated;
grant execute on function public.td_lock(int, int), public.td_open(int, int) to authenticated;

drop policy if exists "members see seasons" on public.td_seasons;
create policy "members see seasons" on public.td_seasons for select to authenticated
  using (public.my_key() is not null);

drop policy if exists "members see picks" on public.td_picks;
create policy "members see picks" on public.td_picks for select to authenticated
  using (public.my_key() is not null);

drop policy if exists "make my pick" on public.td_picks;
create policy "make my pick" on public.td_picks for insert to authenticated
  with check (member_key = public.my_key() and member_key <> 'dean' and public.td_open(season, week));

drop policy if exists "change my pick" on public.td_picks;
create policy "change my pick" on public.td_picks for update to authenticated
  using (member_key = public.my_key() and public.td_open(season, week))
  with check (member_key = public.my_key() and public.td_open(season, week));

drop policy if exists "take back my pick" on public.td_picks;
create policy "take back my pick" on public.td_picks for delete to authenticated
  using (member_key = public.my_key() and public.td_open(season, week));

create or replace function public.td_touch() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end $$;
drop trigger if exists td_touch on public.td_picks;
create trigger td_touch before update on public.td_picks for each row execute function public.td_touch();

do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'td_picks') then
    alter publication supabase_realtime add table public.td_picks;
  end if;
end $$;
