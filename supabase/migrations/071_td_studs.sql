-- 071: Touchdown Syndicate - the once-a-season rule becomes a cap on the top scorers only.
-- From the 2027 season a member can pick each of the NFL's top 15 touchdown scorers 3 times
-- a season; everyone else as often as he likes. 2026 keeps its rule: any player only once.
-- The list: 440-data docs/td/studs.json (pull_td.py, redone every Tuesday), fetched here every
-- 15 minutes. A pick counts toward the cap only if the player was on the list when it was made
-- (td_picks.stud, set here, never by the page). Settings per season on td_seasons:
--   stud_cap = picks per listed player per member; null = the old rule (any player only once).
-- Run after 016. Running it again is harmless.

alter table public.td_seasons add column if not exists stud_cap int default 3 check (stud_cap > 0);
update public.td_seasons set stud_cap = null where season <= 2026;

alter table public.td_picks add column if not exists stud boolean not null default false;

create table if not exists public.td_studs (
  season     int not null,
  week       int not null,
  players    jsonb not null,             -- [{id, n, p, t, td}], most touchdowns first
  updated_at timestamptz not null default now(),
  primary key (season, week)
);
alter table public.td_studs enable row level security;
grant select on public.td_studs to authenticated;
drop policy if exists "members see the top scorers" on public.td_studs;
create policy "members see the top scorers" on public.td_studs for select to authenticated
  using (public.my_key() is not null);

-- On the list for that week? Until Tuesday's list is in, the newest earlier one counts.
create or replace function public.td_is_stud(s int, w int, pid text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select t.players @> jsonb_build_array(jsonb_build_object('id', pid))
                   from public.td_studs t where t.season = s and t.week <= w
                   order by t.week desc limit 1), false)
$$;

-- The rule itself (replaces 016's unique index, which can't count to 3).
create or replace function public.td_pick_rule() returns trigger
language plpgsql security definer set search_path = public as $$
declare cap int; n int;
begin
  -- same player, same week (his odds were refreshed): nothing to check, the mark stays
  if tg_op = 'UPDATE' and new.player_id = old.player_id and new.season = old.season
     and new.week = old.week and new.member_key = old.member_key then
    new.stud := old.stud;
    return new;
  end if;
  select stud_cap into cap from public.td_seasons where season = new.season;
  if cap is null then
    new.stud := false;
    if exists (select 1 from public.td_picks where season = new.season and member_key = new.member_key
               and player_id = new.player_id and week <> new.week) then
      raise exception 'td_once_a_season' using errcode = '23505';
    end if;
    return new;
  end if;
  new.stud := public.td_is_stud(new.season, new.week, new.player_id);
  if new.stud then
    select count(*) into n from public.td_picks where season = new.season and member_key = new.member_key
      and player_id = new.player_id and week <> new.week and stud;
    if n >= cap then
      raise exception 'td_stud_cap' using errcode = '23505';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists td_pick_rule on public.td_picks;
create trigger td_pick_rule before insert or update on public.td_picks
  for each row execute function public.td_pick_rule();
drop index if exists public.td_picks_once_a_season;

-- Fetching the list: pg_net answers a moment after it is asked, so each run saves the answer to
-- the last run's request, then asks again.
create table if not exists public.td_studs_fetch (
  one boolean primary key default true check (one),
  request_id bigint
);
alter table public.td_studs_fetch enable row level security;   -- no policies: the database's own

create or replace function public.td_studs_pull() returns void
language plpgsql security definer set search_path = public as $$
declare rid bigint; body text; d jsonb;
begin
  select request_id into rid from public.td_studs_fetch;
  if rid is not null then
    begin
      select content into body from net._http_response where id = rid and status_code = 200;
      if body is not null then
        d := body::jsonb;
        if jsonb_typeof(d->'players') = 'array' and jsonb_array_length(d->'players') between 1 and 50 then
          insert into public.td_studs (season, week, players)
            values ((d->>'season')::int, (d->>'week')::int, d->'players')
          on conflict (season, week) do update set players = excluded.players, updated_at = now()
            where td_studs.players is distinct from excluded.players;
        end if;
      end if;
    exception when others then
      raise warning 'td_studs_pull: %', sqlerrm;    -- a bad answer: keep the list we have
    end;
  end if;
  select net.http_get(url := 'https://mykal792.github.io/440-data/td/studs.json') into rid;
  insert into public.td_studs_fetch (one, request_id) values (true, rid)
    on conflict (one) do update set request_id = excluded.request_id;
end $$;

revoke execute on function public.td_studs_pull(), public.td_pick_rule() from public, anon, authenticated;
revoke execute on function public.td_is_stud(int, int, text) from public, anon;
grant execute on function public.td_is_stud(int, int, text) to authenticated;

select cron.unschedule('440-td-studs') where exists (select 1 from cron.job where jobname = '440-td-studs');
select cron.schedule('440-td-studs', '*/15 * * * *', 'select public.td_studs_pull()');
