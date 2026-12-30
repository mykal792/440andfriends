-- 100: Washers (/washers/; owner, Dec 2026): toss washers at a box with a can in the middle. 1 in the box, 3 in the can.
-- washer_rounds  = a solo ten, saved when it's finished.
-- washer_matches = one on one or two on two (a + a2 against b + b2), first to 21, four washers each a round, live or over days. tosses = every washer
--                  in order, [x0, vx, vz, points]: the first three are the flick, so the other phone flies the very same toss (src/lib/washers-core.js).
--   Whoever tosses second in a round goes first in the next. Two on two: one man from each side tosses, then their partners toss back.
--   Both sides at 21 in the same round = overtime from 0-0, first to 7, whoever got there first tosses first (washer_state = tally() in washers-core.js).
--   Everybody can watch every match. One going per pair. Bell only (kind 'washers'), one unread notice per match, never an email.
--   7 days with no toss: never answered = it goes away, no result; otherwise a forfeit. A reminder at 5 days.
-- Running it again is harmless.
create table if not exists public.washer_rounds (
  id         uuid primary key,
  member_key text not null references public.members(key),
  tosses     jsonb not null,
  total      int not null,
  cans       int not null,
  done_at    timestamptz not null default now()
);
create table if not exists public.washer_matches (
  id          bigint generated always as identity primary key,
  a           text not null references public.members(key),           -- challenger, tosses first
  a2          text references public.members(key),                    -- his partner, two on two
  b           text not null references public.members(key),
  b2          text references public.members(key),
  target      int not null default 21,
  tosses      jsonb not null default '[]',
  sa          int not null default 0,
  sb          int not null default 0,
  oa          int,                                                   -- overtime, null = none
  ob          int,
  due         text references public.members(key),                    -- whose toss; null = over
  status      text not null default 'live' check (status in ('live', 'done', 'forfeit')),
  winner      text check (winner in ('a', 'b')),                     -- the side
  created_at  timestamptz not null default now(),
  last_at     timestamptz not null default now(),
  ended_at    timestamptz,
  nudged_at   timestamptz,
  reminded_at timestamptz,
  check ((a2 is null) = (b2 is null)),
  check (a <> b and a <> a2 and a <> b2 and b <> a2 and b <> b2 and a2 <> b2)
);
create unique index if not exists washer_one_live on public.washer_matches (least(a, b), greatest(a, b)) where status = 'live' and a2 is null;
alter table public.washer_rounds enable row level security;
alter table public.washer_matches enable row level security;
revoke all on public.washer_rounds, public.washer_matches from public, anon, authenticated;
grant select on public.washer_rounds, public.washer_matches to authenticated;
drop policy if exists "members see washers rounds" on public.washer_rounds;
create policy "members see washers rounds" on public.washer_rounds for select to authenticated using (public.my_key() is not null);
drop policy if exists "members see washers matches" on public.washer_matches;
create policy "members see washers matches" on public.washer_matches for select to authenticated using (public.my_key() is not null);

-- one toss: three sane numbers and 0, 1 or 3 points
create or replace function public.washer_ok(t jsonb) returns boolean language plpgsql immutable set search_path = public as $$
begin
  if jsonb_typeof(t) is distinct from 'array' or jsonb_array_length(t) <> 4 then return false; end if;
  for i in 0..3 loop if jsonb_typeof(t -> i) <> 'number' or abs((t ->> i)::numeric) > 60 then return false; end if; end loop;
  return (t ->> 3)::numeric in (0, 1, 3);
end $$;
-- where a match stands after these tosses: same as tally() in washers-core.js
create or replace function public.washer_state(ts jsonb, target int, out sa int, out sb int, out oa int, out ob int, out side text, out man int, out winner text)
language plpgsql immutable set search_path = public as $$
declare x jsonb; p int; lead text := 'a'; j int := 0; k int := 0; me text; first text; have int; rest int;
begin
  sa := 0; sb := 0;
  for x in select e from jsonb_array_elements(ts) with ordinality q(e, o) order by o loop
    p := (x ->> 3)::int; me := case when j < 4 then lead when lead = 'a' then 'b' else 'a' end; j := j + 1;
    if oa is not null then
      if me = 'a' then oa := oa + p; else ob := ob + p; end if;
      if (case when me = 'a' then oa else ob end) >= 7 then winner := me; return; end if;
    else
      if me = 'a' then sa := sa + p; else sb := sb + p; end if;
      if first is null and (case when me = 'a' then sa else sb end) >= target then first := me; end if;
      if sa >= target and sb >= target then oa := 0; ob := 0; lead := first; k := k + 1; j := 0; continue; end if;
      if first is not null then
        have := case when first = 'a' then sb else sa end;
        rest := case when lead = first then least(4, 8 - j) else greatest(0, 4 - j) end;
        if have + rest * 3 < target then winner := first; return; end if;
      end if;
    end if;
    if j = 8 then lead := case when lead = 'a' then 'b' else 'a' end; k := k + 1; j := 0; end if;
  end loop;
  side := case when j < 4 then lead when lead = 'a' then 'b' else 'a' end; man := k % 2;
end $$;
-- the man up, and everybody in a match
create or replace function public.washer_man(m public.washer_matches, side text, man int) returns text language sql immutable set search_path = public as $$
  select case when side = 'a' then case when man = 1 then coalesce(m.a2, m.a) else m.a end when side = 'b' then case when man = 1 then coalesce(m.b2, m.b) else m.b end end $$;
create or replace function public.washer_guys(m public.washer_matches) returns text[] language sql immutable set search_path = public as $$
  select array_remove(array[m.a, m.a2, m.b, m.b2], null) $$;

-- a bell notice; it takes the place of an unread one about the same match
create or replace function public.washer_note(who text, actor text, mid bigint, body text) returns void
language plpgsql security definer set search_path = public as $$
declare l text := '/washers/#m-' || mid;
begin
  delete from public.notifications where member_key = who and kind = 'washers' and link = l and read_at is null;
  insert into public.notifications (member_key, kind, actor, body, link, emailed_at) values (who, 'washers', actor, body, l, now());
end $$;

create or replace function public.washer_solo(i uuid, t jsonb) returns public.washer_rounds
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); r public.washer_rounds; x jsonb; tot int := 0; c int := 0;
begin
  if me is null then raise exception 'Log in first.'; end if;
  if i is null or jsonb_typeof(t) is distinct from 'array' or jsonb_array_length(t) <> 10 then raise exception 'That didn''t save. Refresh and try again.'; end if;
  for x in select * from jsonb_array_elements(t) loop
    if not public.washer_ok(x) then raise exception 'That didn''t save. Refresh and try again.'; end if;
    tot := tot + (x ->> 3)::int; c := c + ((x ->> 3)::int = 3)::int;
  end loop;
  insert into public.washer_rounds (id, member_key, tosses, total, cans) values (i, me, t, tot, c) on conflict do nothing;
  select * into r from public.washer_rounds where id = i and member_key = me;
  return r;
end $$;

drop function if exists public.washer_challenge(text, int);
create or replace function public.washer_challenge(opp text, opp2 text default null, mate text default null) returns public.washer_matches
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); m public.washer_matches; l text[];
begin
  if me is null then raise exception 'Log in first.'; end if;
  if (opp2 is null) <> (mate is null) then raise exception 'Two on two takes four of you.'; end if;
  l := array_remove(array[opp, opp2, mate], null);
  if opp is null or me = any(l) or (select count(distinct key) from public.members where key = any(l) and active) <> cardinality(l) then raise exception 'Pick someone in the league.'; end if;
  perform pg_advisory_xact_lock(hashtext('washers'));
  -- the same guys on the same sides already going: that's the one that opens
  select * into m from public.washer_matches w where w.status = 'live' and (w.a2 is null) = (mate is null) and (
    (array[me, coalesce(mate, me)] <@ array[w.a, coalesce(w.a2, w.a)] and array[opp, coalesce(opp2, opp)] <@ array[w.b, coalesce(w.b2, w.b)]) or
    (array[me, coalesce(mate, me)] <@ array[w.b, coalesce(w.b2, w.b)] and array[opp, coalesce(opp2, opp)] <@ array[w.a, coalesce(w.a2, w.a)])) limit 1;
  if found then return m; end if;
  insert into public.washer_matches (a, a2, b, b2, target, due) values (me, mate, opp, opp2, 21, me) returning * into m;
  return m;
end $$;

-- Toss number n (from 0). Sent twice = saved once.
create or replace function public.washer_toss(mid bigint, n int, t jsonb) returns public.washer_matches
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); m public.washer_matches; z record; k int; g text; won boolean; score text;
begin
  select * into m from public.washer_matches where id = mid for update;
  if m.id is null or me is null or not me = any(public.washer_guys(m)) then raise exception 'That''s not your match.'; end if;
  k := jsonb_array_length(m.tosses);
  if n is null or n < 0 or n > k then raise exception 'That didn''t save. Refresh and try again.'; end if;
  if n < k then return m; end if;
  if m.status <> 'live' then raise exception 'This match is over.'; end if;
  if m.due <> me then raise exception 'It''s not your toss yet.'; end if;
  if not public.washer_ok(t) then raise exception 'That didn''t save. Refresh and try again.'; end if;
  select * into z from public.washer_state(m.tosses || jsonb_build_array(t), m.target);
  update public.washer_matches set tosses = tosses || jsonb_build_array(t), sa = z.sa, sb = z.sb, oa = z.oa, ob = z.ob, last_at = now(), reminded_at = null,
    due = case when z.winner is null then public.washer_man(m, z.side, z.man) end,
    status = case when z.winner is null then 'live' else 'done' end, winner = z.winner, ended_at = case when z.winner is not null then now() end
    where id = mid returning * into m;
  k := k + 1;
  if m.winner is not null then
    score := case when m.oa is null then greatest(m.sa, m.sb) || ' to ' || least(m.sa, m.sb) else greatest(m.oa, m.ob) || ' to ' || least(m.oa, m.ob) || ' in overtime' end;
    foreach g in array public.washer_guys(m) loop
      won := (g in (m.a, coalesce(m.a2, m.a))) = (m.winner = 'a');
      if g <> me then perform public.washer_note(g, me, mid, case when won then 'finished your washers match. You win, ' else 'finished your washers match. You lost, ' end || score || '.'); end if;
    end loop;
  elsif m.due <> me then
    if k = 4 or (m.a2 is not null and k in (8, 12) and m.oa is null) then       -- his first turn
      perform public.washer_note(m.due, m.a, mid, case when m.due = m.a2 then 'teamed up with you at washers. Your toss.' else 'challenged you to washers' || case when m.a2 is null then '' else ', two on two' end || '. Your toss.' end);
    else
      perform public.washer_note(m.due, me, mid, 'tossed. You''re up' || case when m.oa is not null then ' in overtime, ' || case when z.side = 'a' then m.oa || ' to ' || m.ob else m.ob || ' to ' || m.oa end
        else ', ' || case when z.side = 'a' then m.sa || ' to ' || m.sb else m.sb || ' to ' || m.sa end end || '.');
    end if;
  end if;
  return m;
end $$;

create or replace function public.washer_nudge(mid bigint) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); m public.washer_matches;
begin
  select * into m from public.washer_matches where id = mid for update;
  if m.id is null or me is null or not me = any(public.washer_guys(m)) or m.status <> 'live' then raise exception 'That''s not your match.'; end if;
  if m.due = me then raise exception 'It''s your toss.'; end if;
  if m.nudged_at > now() - interval '1 day' then raise exception 'One nudge a day.'; end if;
  update public.washer_matches set nudged_at = now() where id = mid;
  perform public.washer_note(m.due, me, mid, 'nudged you. The washers are waiting on you.');
end $$;

-- the challenger can call it off until the first man against him has tossed
create or replace function public.washer_cancel(mid bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.washer_matches where id = mid and a = public.my_key() and status = 'live' and jsonb_array_length(tosses) <= 4;
  if not found then raise exception 'It''s too late to call this one off.'; end if;
  delete from public.notifications where kind = 'washers' and link = '/washers/#m-' || mid;
end $$;

create or replace function public.washer_tick() returns void
language plpgsql security definer set search_path = public as $$
declare m public.washer_matches; g text; w text;
begin
  for m in select * from public.washer_matches where status = 'live' and last_at < now() - interval '7 days' for update loop
    if jsonb_array_length(m.tosses) <= 4 then
      delete from public.notifications where kind = 'washers' and link = '/washers/#m-' || m.id;
      delete from public.washer_matches where id = m.id; continue;
    end if;
    w := case when m.due in (m.a, coalesce(m.a2, m.a)) then 'b' else 'a' end;
    update public.washer_matches set status = 'forfeit', winner = w, due = null, ended_at = now() where id = m.id;
    foreach g in array public.washer_guys(m) loop
      if g = m.due then perform public.washer_note(g, case w when 'a' then m.a else m.b end, m.id, 'wins your washers match by forfeit. You didn''t toss for 7 days.');
      else perform public.washer_note(g, m.due, m.id, 'didn''t toss for 7 days, so your washers match is a forfeit. You ' || case when (g in (m.a, coalesce(m.a2, m.a))) = (w = 'a') then 'win.' else 'lose.' end); end if;
    end loop;
  end loop;
  for m in select * from public.washer_matches where status = 'live' and reminded_at is null and jsonb_array_length(tosses) >= 4 and last_at < now() - interval '5 days' for update loop
    update public.washer_matches set reminded_at = now() where id = m.id;
    perform public.washer_note(m.due, case when m.due in (m.a, coalesce(m.a2, m.a)) then m.b else m.a end, m.id, 'is still waiting on your toss at washers. 2 days left.');
  end loop;
end $$;

revoke execute on function public.washer_ok(jsonb), public.washer_state(jsonb, int), public.washer_man(public.washer_matches, text, int), public.washer_guys(public.washer_matches), public.washer_note(text, text, bigint, text), public.washer_tick() from public, anon, authenticated;
revoke execute on function public.washer_solo(uuid, jsonb), public.washer_challenge(text, text, text), public.washer_toss(bigint, int, jsonb), public.washer_nudge(bigint), public.washer_cancel(bigint) from public, anon;
grant execute on function public.washer_solo(uuid, jsonb), public.washer_challenge(text, text, text), public.washer_toss(bigint, int, jsonb), public.washer_nudge(bigint), public.washer_cancel(bigint) to authenticated;
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'washer_matches') then alter publication supabase_realtime add table public.washer_matches; end if;
end $$;
select cron.unschedule(jobid) from cron.job where jobname = '440-washers';
select cron.schedule('440-washers', '27 * * * *', 'select public.washer_tick()');
notify pgrst, 'reload schema';
