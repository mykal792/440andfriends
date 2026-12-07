-- 023: Squid Game on the new site.
-- The season is worked out from the weekly scores by the site (src/lib/squid-engine.js).
-- The only things people enter are kept here:
--   squid_duels    who a token holder challenged, for the week the duel is played.
--                  The token holder picks it himself (squid_pick), or the commish enters it.
--                  A pick is final once made (Constitution, Redemption ii), except when two
--                  challengers pick the same team: that team chooses one (squid_choose) and
--                  the others are declined and pick again.
--   squid_rulings  tie-breaks (Rock Paper Scissors, best of 7; winner = who won it) and the
--                  commissioner's rulings. Commish only.
-- Everyone can read both. A pick sends every member a bell notice (kind 'squid').

create table if not exists public.squid_duels (
  id          bigint generated always as identity primary key,
  season      int  not null,
  week        int  not null check (week between 1 and 30),
  challenger  text not null references public.members(key),
  challenged  text not null references public.members(key),
  declined    boolean not null default false,  -- the challenged team took another challenge
  entered_by  text references public.members(key),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (season, week, challenger),
  check (challenger <> challenged)
);

create table if not exists public.squid_rulings (
  season     int  not null,
  key        text not null,       -- token-<w> | low-<w> | duel-<w>-<challenger> | final-<w> | out-<w>
  winner     text not null references public.members(key),
  note       text,
  set_by     text references public.members(key),
  created_at timestamptz not null default now(),
  primary key (season, key)
);

alter table public.squid_duels enable row level security;
alter table public.squid_rulings enable row level security;
grant select on public.squid_duels, public.squid_rulings to anon, authenticated;
grant insert, update, delete on public.squid_duels, public.squid_rulings to authenticated;

drop policy if exists "read squid duels" on public.squid_duels;
create policy "read squid duels" on public.squid_duels for select using (true);
drop policy if exists "commish squid duels" on public.squid_duels;
create policy "commish squid duels" on public.squid_duels for all to authenticated
  using (public.is_commish()) with check (public.is_commish());

drop policy if exists "read squid rulings" on public.squid_rulings;
create policy "read squid rulings" on public.squid_rulings for select using (true);
drop policy if exists "commish squid rulings" on public.squid_rulings;
create policy "commish squid rulings" on public.squid_rulings for all to authenticated
  using (public.is_commish()) with check (public.is_commish());

-- tell the league (bell only, no email)
create or replace function public.squid_tell_all(actor text, body text)
returns void language sql security definer set search_path = public as $$
  insert into public.notifications (member_key, kind, actor, body, emailed_at)
  select m.key, 'squid', actor, body, now() from public.members m where m.active;
$$;
revoke all on function public.squid_tell_all(text, text) from public, anon, authenticated;

-- A token holder picks his opponent (or the commish enters it for him: p_challenger).
-- The site only offers this to a team the rules say owes a pick; the commish can fix anything.
create or replace function public.squid_pick(p_season int, p_week int, p_challenged text, p_challenger text default null)
returns public.squid_duels language plpgsql security definer set search_path = public as $$
declare
  me  text := public.my_key();
  who text := coalesce(p_challenger, me);
  row public.squid_duels;
  dn text;
begin
  if me is null then raise exception 'Log in first'; end if;
  if who <> me and not public.is_commish() then raise exception 'Only the commish can pick for someone else'; end if;
  select * into row from public.squid_duels where season = p_season and week = p_week and challenger = who;
  if found and not row.declined and not public.is_commish() then
    raise exception 'Your pick is in and it''s final';
  end if;
  insert into public.squid_duels (season, week, challenger, challenged, entered_by)
    values (p_season, p_week, who, p_challenged, me)
    on conflict (season, week, challenger) do update
      set challenged = excluded.challenged, declined = false, entered_by = me, updated_at = now()
    returning * into row;
  select display_name into dn from public.members where key = p_challenged;
  perform public.squid_tell_all(who, format('selected %s for a Redemption Duel in Week %s', dn, p_week));
  return row;
end $$;
revoke all on function public.squid_pick(int, int, text, text) from public, anon;
grant execute on function public.squid_pick(int, int, text, text) to authenticated;

-- Two or more challengers picked the same team: that team (or the commish) keeps one.
-- The others are declined and pick again.
create or replace function public.squid_choose(p_season int, p_week int, p_challenger text)
returns void language plpgsql security definer set search_path = public as $$
declare
  me     text := public.my_key();
  target text;
begin
  select challenged into target from public.squid_duels
    where season = p_season and week = p_week and challenger = p_challenger and not declined;
  if target is null then raise exception 'No such challenge'; end if;
  if me is distinct from target and not public.is_commish() then
    raise exception 'Only the challenged team (or the commish) chooses';
  end if;
  update public.squid_duels set declined = (challenger <> p_challenger), updated_at = now()
    where season = p_season and week = p_week and challenged = target;
  perform public.squid_tell_all(target, format('accepted %s''s challenge for Week %s',
    (select display_name from public.members where key = p_challenger), p_week));
end $$;
revoke all on function public.squid_choose(int, int, text) from public, anon;
grant execute on function public.squid_choose(int, int, text) to authenticated;

-- 2026, entered by hand on the Wix page at the time
insert into public.squid_duels (season, week, challenger, challenged)
  values (2026, 7, 'garrett', 'scarpitti'), (2026, 10, 'scarpitti', 'schilling')
  on conflict (season, week, challenger) do nothing;
