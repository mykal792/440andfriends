-- 100: Washers (/washers/; owner, Dec 2026): toss washers at a box with a can in the middle. 1 in the box, 3 in the can.
-- washer_rounds  = a solo ten, saved when it's finished.
-- washer_matches = one member against another, first to 11 or 21, three washers a turn, live or over days. tosses = every washer in order,
--                  [x0, vx, vz, points]: the first three are the flick, so the other phone flies the very same toss (src/lib/washers-core.js).
--   Whoever tosses second in a round goes first in the next: a a a b b b | b b b a a a | ... so a visit is six washers.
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
  b           text not null references public.members(key),
  target      int not null check (target in (11, 21)),
  tosses      jsonb not null default '[]',
  sa          int not null default 0,
  sb          int not null default 0,
  due         text references public.members(key),                    -- whose toss; null = over
  status      text not null default 'live' check (status in ('live', 'done', 'forfeit')),
  winner      text references public.members(key),
  created_at  timestamptz not null default now(),
  last_at     timestamptz not null default now(),
  ended_at    timestamptz,
  nudged_at   timestamptz,
  reminded_at timestamptz,
  check (a <> b)
);
create unique index if not exists washer_one_live on public.washer_matches (least(a, b), greatest(a, b)) where status = 'live';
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
-- whose toss number i (from 0) is: same as side() in washers-core.js
create or replace function public.washer_side(i int) returns text language sql immutable set search_path = public as $$ select case when ((i + 3) / 6) % 2 = 1 then 'b' else 'a' end $$;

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

create or replace function public.washer_challenge(opp text, tgt int) returns public.washer_matches
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); m public.washer_matches;
begin
  if me is null then raise exception 'Log in first.'; end if;
  if opp is null or opp = me or not exists (select 1 from public.members where key = opp and active) then raise exception 'Pick someone in the league.'; end if;
  if tgt is null or tgt not in (11, 21) then raise exception 'Play to 11 or 21.'; end if;
  select * into m from public.washer_matches where status = 'live' and least(a, b) = least(me, opp) and greatest(a, b) = greatest(me, opp);
  if found then return m; end if;                       -- one going already: that's the one that opens
  insert into public.washer_matches (a, b, target, due) values (me, opp, tgt, me) returning * into m;
  return m;
end $$;

-- Toss number n (from 0). Sent twice = saved once.
create or replace function public.washer_toss(mid bigint, n int, t jsonb) returns public.washer_matches
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); m public.washer_matches; k int; s text; lead int; foll int; won text; opp text; p int;
begin
  select * into m from public.washer_matches where id = mid for update;
  if m.id is null or me is null or me not in (m.a, m.b) then raise exception 'That''s not your match.'; end if;
  k := jsonb_array_length(m.tosses);
  if n is null or n < 0 or n > k then raise exception 'That didn''t save. Refresh and try again.'; end if;
  if n < k then return m; end if;
  if m.status <> 'live' then raise exception 'This match is over.'; end if;
  if m.due <> me then raise exception 'It''s not your toss yet.'; end if;
  if not public.washer_ok(t) then raise exception 'That didn''t save. Refresh and try again.'; end if;
  opp := case when me = m.a then m.b else m.a end; p := (t ->> 3)::int; s := public.washer_side(k);
  if s = 'a' then m.sa := m.sa + p; else m.sb := m.sb + p; end if;
  k := k + 1;
  -- over? the second man of the round once he's past; the first man when the round is done
  if (k - 1) % 6 >= 2 then
    if public.washer_side(((k - 1) / 6) * 6) = 'a' then lead := m.sa; foll := m.sb; else lead := m.sb; foll := m.sa; end if;
    if foll >= m.target and foll > lead then won := case when public.washer_side(((k - 1) / 6) * 6) = 'a' then m.b else m.a end;
    elsif k % 6 = 0 and lead >= m.target and lead > foll then won := case when public.washer_side(((k - 1) / 6) * 6) = 'a' then m.a else m.b end; end if;
  end if;
  update public.washer_matches set tosses = tosses || jsonb_build_array(t), sa = m.sa, sb = m.sb, last_at = now(), reminded_at = null,
    due = case when won is null then case public.washer_side(k) when 'a' then m.a else m.b end end,
    status = case when won is null then 'live' else 'done' end, winner = won, ended_at = case when won is not null then now() end
    where id = mid returning * into m;
  if won is not null then
    perform public.washer_note(opp, me, mid, case when won = me then 'beat you at washers, ' || greatest(m.sa, m.sb) || ' to ' || least(m.sa, m.sb) || '.'
      else 'lost to you at washers. You win, ' || greatest(m.sa, m.sb) || ' to ' || least(m.sa, m.sb) || '.' end);
  elsif m.due <> me then
    perform public.washer_note(opp, me, mid, case when k = 3 then 'challenged you to washers, first to ' || m.target || '. Your toss.'
      else 'tossed. You''re up, ' || case when opp = m.a then m.sa || ' to ' || m.sb else m.sb || ' to ' || m.sa end || '.' end);
  end if;
  return m;
end $$;

create or replace function public.washer_nudge(mid bigint) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); m public.washer_matches;
begin
  select * into m from public.washer_matches where id = mid for update;
  if m.id is null or me is null or me not in (m.a, m.b) or m.status <> 'live' then raise exception 'That''s not your match.'; end if;
  if m.due = me then raise exception 'It''s your toss.'; end if;
  if m.nudged_at > now() - interval '1 day' then raise exception 'One nudge a day.'; end if;
  update public.washer_matches set nudged_at = now() where id = mid;
  perform public.washer_note(m.due, me, mid, 'nudged you. The washers are waiting on you.');
end $$;

-- the challenger can call it off until the other man has tossed
create or replace function public.washer_cancel(mid bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.washer_matches where id = mid and a = public.my_key() and status = 'live' and jsonb_array_length(tosses) <= 3;
  if not found then raise exception 'It''s too late to call this one off.'; end if;
  delete from public.notifications where kind = 'washers' and link = '/washers/#m-' || mid;
end $$;

create or replace function public.washer_tick() returns void
language plpgsql security definer set search_path = public as $$
declare m public.washer_matches; other text;
begin
  for m in select * from public.washer_matches where status = 'live' and last_at < now() - interval '7 days' for update loop
    if jsonb_array_length(m.tosses) <= 3 then
      delete from public.notifications where kind = 'washers' and link = '/washers/#m-' || m.id;
      delete from public.washer_matches where id = m.id; continue;
    end if;
    other := case when m.due = m.a then m.b else m.a end;
    update public.washer_matches set status = 'forfeit', winner = other, due = null, ended_at = now() where id = m.id;
    perform public.washer_note(m.due, other, m.id, 'wins your washers match by forfeit. No toss in 7 days.');
    perform public.washer_note(other, m.due, m.id, 'forfeited your washers match. No toss in 7 days, so you win.');
  end loop;
  for m in select * from public.washer_matches where status = 'live' and reminded_at is null and jsonb_array_length(tosses) >= 3 and last_at < now() - interval '5 days' for update loop
    update public.washer_matches set reminded_at = now() where id = m.id;
    perform public.washer_note(m.due, case when m.due = m.a then m.b else m.a end, m.id, 'is still waiting on your toss at washers. 2 days left.');
  end loop;
end $$;

revoke execute on function public.washer_ok(jsonb), public.washer_side(int), public.washer_note(text, text, bigint, text), public.washer_tick() from public, anon, authenticated;
revoke execute on function public.washer_solo(uuid, jsonb), public.washer_challenge(text, int), public.washer_toss(bigint, int, jsonb), public.washer_nudge(bigint), public.washer_cancel(bigint) from public, anon;
grant execute on function public.washer_solo(uuid, jsonb), public.washer_challenge(text, int), public.washer_toss(bigint, int, jsonb), public.washer_nudge(bigint), public.washer_cancel(bigint) to authenticated;
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'washer_matches') then alter publication supabase_realtime add table public.washer_matches; end if;
end $$;
select cron.unschedule(jobid) from cron.job where jobname = '440-washers';
select cron.schedule('440-washers', '27 * * * *', 'select public.washer_tick()');
notify pgrst, 'reload schema';
