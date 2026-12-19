-- 070: The Ryder Cup (owner, Dec 2026). The Draft Weekend yard games, Team USA vs Team Europe, one scorecard
-- per year (was the Wix scorecard + its Velo "RyderCupState" collection).
--
--   ryder_years    one row per year: setup (teams, captains, the events and how each is scored, rules) and
--                  matches (every match's players + result), keyed by '<event id>.<n>' so changing the events
--                  never shuffles the other matches. Anyone can read it (the page is public, like on Wix);
--                  it's in Realtime, so a change shows on every open phone at once.
--   ryder_editors  who may keep score besides the commish (the commish adds / removes them).
--
-- Writes only through ryder_set_match / ryder_save_setup / ryder_drop_match, which check is_ryder_editor().

create table if not exists public.ryder_editors (
  member_key text primary key references public.members(key) on delete cascade,
  added_at   timestamptz not null default now()
);

create or replace function public.is_ryder_editor() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_commish() or exists (select 1 from public.ryder_editors where member_key = public.my_key())
$$;
revoke all on function public.is_ryder_editor() from public, anon;
grant execute on function public.is_ryder_editor() to authenticated;

create table if not exists public.ryder_years (
  year       int primary key,
  setup      jsonb not null default '{}'::jsonb,
  matches    jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by text
);

alter table public.ryder_years enable row level security;
alter table public.ryder_editors enable row level security;
revoke all on public.ryder_years, public.ryder_editors from anon, authenticated;
grant select on public.ryder_years to anon, authenticated;
grant select, insert, delete on public.ryder_editors to authenticated;

drop policy if exists "anyone reads the ryder cup" on public.ryder_years;
create policy "anyone reads the ryder cup" on public.ryder_years for select to anon, authenticated using (true);
drop policy if exists "members read ryder editors" on public.ryder_editors;
create policy "members read ryder editors" on public.ryder_editors for select to authenticated using (public.my_key() is not null);
drop policy if exists "commish sets ryder editors" on public.ryder_editors;
create policy "commish sets ryder editors" on public.ryder_editors for all to authenticated
  using (public.is_commish()) with check (public.is_commish());

-- one match: {usa:[keys], eur:[keys], winner:'USA'|'EUR'|'TIE'|null, holes:[...], score:{usa,eur}}; null = clear it
create or replace function public.ryder_set_match(p_year int, p_id text, p_match jsonb) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare t timestamptz := now();
begin
  if not public.is_ryder_editor() then raise exception 'Only the scorekeepers can change the Ryder Cup'; end if;
  if p_id !~ '^[a-z0-9-]{1,24}\.[0-9]{1,2}$' then raise exception 'Bad match id'; end if;
  if p_match is not null and jsonb_typeof(p_match) <> 'object' then raise exception 'Bad match'; end if;
  update public.ryder_years
     set matches = case when p_match is null then matches - p_id else jsonb_set(matches, array[p_id], p_match, true) end,
         updated_at = t, updated_by = public.my_key()
   where year = p_year;
  if not found then raise exception 'No Ryder Cup for %', p_year; end if;
  return t;
end $$;

-- the year's setup (teams, captains, events, rules); a new year is made the first time it's saved
create or replace function public.ryder_save_setup(p_year int, p_setup jsonb) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare t timestamptz := now();
begin
  if not public.is_ryder_editor() then raise exception 'Only the scorekeepers can change the Ryder Cup'; end if;
  if p_year < 2000 or p_year > 2100 then raise exception 'Bad year'; end if;
  if jsonb_typeof(p_setup) <> 'object' or jsonb_typeof(p_setup->'events') <> 'array' then raise exception 'Bad setup'; end if;
  insert into public.ryder_years (year, setup, updated_at, updated_by) values (p_year, p_setup, t, public.my_key())
  on conflict (year) do update set setup = excluded.setup, updated_at = t, updated_by = excluded.updated_by;
  return t;
end $$;

-- a year that never got going can go away again (only while no match has a result)
create or replace function public.ryder_drop_year(p_year int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_commish() then raise exception 'Only the commish can remove a year'; end if;
  if exists (select 1 from public.ryder_years y, jsonb_each(y.matches) m
             where y.year = p_year and coalesce(m.value->>'winner', '') <> '') then
    raise exception 'That year has results; clear them first';
  end if;
  delete from public.ryder_years where year = p_year;
end $$;

revoke all on function public.ryder_set_match(int, text, jsonb), public.ryder_save_setup(int, jsonb),
  public.ryder_drop_year(int) from public, anon;
grant execute on function public.ryder_set_match(int, text, jsonb), public.ryder_save_setup(int, jsonb),
  public.ryder_drop_year(int) to authenticated;

do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'ryder_years') then
    alter publication supabase_realtime add table public.ryder_years;
  end if;
end $$;

-- ---- 2026 (the Wix scorecard, as it stood: USA 14.5, Europe 3.5) + 2027 (new teams, no results yet) ----
insert into public.ryder_years (year, setup, matches, updated_by) values
(2026, $j${
  "usa": ["greg", "schilling", "scotty", "anthony", "cam"],
  "eur": ["graham", "scarpitti", "gangus", "coyne", "jeremy"],
  "capUsa": "greg", "capEur": "graham",
  "events": [
    {"id": "bg1", "game": "Bucket Golf", "format": "Two Man Best Ball", "type": "golf", "size": 2, "n": 2, "holes": 9},
    {"id": "bg2", "game": "Bucket Golf", "format": "Two Man Alternate Shot", "type": "golf", "size": 2, "n": 2, "holes": 9},
    {"id": "ld", "game": "Lawn Die", "format": "Two vs Two", "type": "race", "size": 2, "n": 3, "to": 11},
    {"id": "bb", "game": "Bucket Ball", "format": "Two vs Two", "type": "win", "size": 2, "n": 3},
    {"id": "ch", "game": "Corn Hole", "format": "Two vs Two", "type": "race", "size": 2, "n": 3, "to": 21},
    {"id": "bgs", "game": "Bucket Golf", "format": "Singles Match Play", "type": "golf", "size": 1, "n": 5, "holes": 9}
  ]
}$j$::jsonb, $j${
  "bg1.1": {"usa": ["cam", "anthony"], "eur": ["gangus", "jeremy"], "winner": "EUR", "holes": ["EUR","TIE","TIE","USA","TIE","EUR","TIE","TIE","TIE"]},
  "bg1.2": {"usa": ["schilling", "greg"], "eur": ["scarpitti", "graham"], "winner": "EUR", "holes": ["TIE","TIE","TIE","USA","EUR","TIE","EUR","EUR",null]},
  "bg2.1": {"usa": ["scotty", "greg"], "eur": ["jeremy", "coyne"], "winner": "USA", "holes": ["TIE","USA","TIE","USA","TIE","USA","USA",null,null]},
  "bg2.2": {"usa": ["schilling", "cam"], "eur": ["scarpitti", "gangus"], "winner": "TIE", "holes": ["TIE","EUR","TIE","USA","TIE","TIE","TIE","TIE","TIE"]},
  "ld.1": {"usa": ["anthony", "cam"], "eur": ["scarpitti", "coyne"], "winner": "EUR", "score": {"usa": 7, "eur": 11}},
  "ld.2": {"usa": ["schilling", "anthony"], "eur": ["scarpitti", "graham"], "winner": "USA", "score": {"usa": 11, "eur": 8}},
  "ld.3": {"usa": ["greg", "scotty"], "eur": ["gangus", "jeremy"], "winner": "USA", "score": {"usa": 11, "eur": 4}},
  "bb.1": {"usa": ["schilling", "cam"], "eur": ["coyne", "graham"], "winner": "USA"},
  "bb.2": {"usa": ["anthony", "greg"], "eur": ["jeremy", "scarpitti"], "winner": "USA"},
  "bb.3": {"usa": ["cam", "scotty"], "eur": ["jeremy", "gangus"], "winner": "USA"},
  "ch.1": {"usa": ["greg", "anthony"], "eur": ["graham", "scarpitti"], "winner": "USA", "score": {"usa": 21, "eur": 4}},
  "ch.2": {"usa": ["schilling", "scotty"], "eur": ["gangus", "jeremy"], "winner": "USA", "score": {"usa": 21, "eur": 10}},
  "ch.3": {"usa": ["cam", "scotty"], "eur": ["gangus", "coyne"], "winner": "USA", "score": {"usa": 21, "eur": 4}},
  "bgs.1": {"usa": ["greg"], "eur": ["gangus"], "winner": "USA", "holes": ["TIE","USA","TIE","TIE","TIE","EUR","USA","TIE","TIE"]},
  "bgs.2": {"usa": ["scotty"], "eur": ["jeremy"], "winner": "USA", "holes": ["EUR","USA","TIE","USA","EUR","USA","USA","TIE","EUR"]},
  "bgs.3": {"usa": ["anthony"], "eur": ["graham"], "winner": "USA", "holes": ["TIE","USA","USA","USA","TIE","EUR","USA","TIE",null]},
  "bgs.4": {"usa": ["cam"], "eur": ["coyne"], "winner": "USA", "holes": ["USA","TIE","TIE","TIE","USA","EUR","USA","USA",null]},
  "bgs.5": {"usa": ["schilling"], "eur": ["scarpitti"], "winner": "USA", "holes": ["EUR","USA","USA","TIE","TIE","EUR","USA","USA",null]}
}$j$::jsonb, 'schilling'),
(2027, $j${
  "usa": ["greg", "schilling", "scotty", "anthony", "chipper", "hayden"],
  "eur": ["graham", "scarpitti", "gangus", "coyne", "cam", "garrett"],
  "capUsa": "greg", "capEur": "graham",
  "events": [
    {"id": "bg1", "game": "Bucket Golf", "format": "Two Man Best Ball", "type": "golf", "size": 2, "n": 3, "holes": 9},
    {"id": "bg2", "game": "Bucket Golf", "format": "Two Man Alternate Shot", "type": "golf", "size": 2, "n": 3, "holes": 9},
    {"id": "ld", "game": "Lawn Die", "format": "Two vs Two", "type": "race", "size": 2, "n": 3, "to": 11},
    {"id": "bb", "game": "Bucket Ball", "format": "Two vs Two", "type": "win", "size": 2, "n": 3},
    {"id": "ch", "game": "Corn Hole", "format": "Two vs Two", "type": "race", "size": 2, "n": 3, "to": 21},
    {"id": "bgs", "game": "Bucket Golf", "format": "Singles Match Play", "type": "golf", "size": 1, "n": 6, "holes": 9}
  ]
}$j$::jsonb, '{}'::jsonb, 'schilling')
on conflict (year) do nothing;
