-- 103: Beer pong (/pong/; owner, Dec 2026). One on one or two on two (a + a2 against b + b2), 6 or 10 cups a side, live or over days.
-- moves = every throw in order, [x0, vx, vy, vz, cup]: the first four are the throw, so the other phone flies the very same ball (src/lib/pong-core.js); cup = the one it went in,
--   -1 = none, -2 = a re-rack ([0,0,0,0,-2]). na / nb = the cups still standing in front of each side.
-- pong_state() = the rules, the same as step() in pong-core.js: two balls a turn, both in = they come back; both in the last cup = over; the last two back to back = one more hit ends it,
--   no redemption; one in the last cup = the other side shoots until a miss; clears them = overtime, 3 cups each. One re-rack a side (a fresh one each in overtime), at 4 cups or fewer.
-- Everybody can watch every match. One going per pair. Bell only (kind 'pong'), one unread notice per match, never an email.
--   7 days with no throw: never answered = it goes away, no result; otherwise a forfeit. A reminder at 5 days. Running it again is harmless.
create table if not exists public.pong_matches (
  id          bigint generated always as identity primary key,
  a           text not null references public.members(key),           -- challenger, shoots first
  a2          text references public.members(key),
  b           text not null references public.members(key),
  b2          text references public.members(key),
  size        int not null default 6 check (size in (6, 10)),
  moves       jsonb not null default '[]',
  na          int not null default 6,
  nb          int not null default 6,
  ot          int not null default 0,                                -- which overtime, 0 = none
  answered    boolean not null default false,                        -- the other side has thrown
  due         text references public.members(key),                   -- whose throw; null = over
  status      text not null default 'live' check (status in ('live', 'done', 'forfeit')),
  winner      text check (winner in ('a', 'b')),
  created_at  timestamptz not null default now(),
  last_at     timestamptz not null default now(),
  ended_at    timestamptz,
  nudged_at   timestamptz,
  reminded_at timestamptz,
  check ((a2 is null) = (b2 is null)),
  check (a <> b and a <> a2 and a <> b2 and b <> a2 and b <> b2 and a2 <> b2)
);
create unique index if not exists pong_one_live on public.pong_matches (least(a, b), greatest(a, b)) where status = 'live' and a2 is null;
alter table public.pong_matches enable row level security;
revoke all on public.pong_matches from public, anon, authenticated;
grant select on public.pong_matches to authenticated;
drop policy if exists "members see beer pong" on public.pong_matches;
create policy "members see beer pong" on public.pong_matches for select to authenticated using (public.my_key() is not null);

-- one move: five sane numbers, the last a cup (0-9), -1 or -2
create or replace function public.pong_ok(t jsonb) returns boolean language plpgsql immutable set search_path = public as $$
begin
  if jsonb_typeof(t) is distinct from 'array' or jsonb_array_length(t) <> 5 then return false; end if;
  for i in 0..4 loop if jsonb_typeof(t -> i) <> 'number' or abs((t ->> i)::numeric) > 60 then return false; end if; end loop;
  return (t ->> 4)::numeric in (-2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9);
end $$;
-- where a match stands after these moves. bad = a move that isn't allowed (a re-rack he doesn't have, a cup that's already gone)
create or replace function public.pong_state(ms jsonb, size int, out na int, out nb int, out side text, out man int, out ball int, out red boolean, out ot int, out winner text, out bad boolean)
language plpgsql immutable set search_path = public as $$
declare x jsonb; c int; hit boolean; he int; last boolean := false; got int := 0; ra int := 1; rb int := 1; up text; ga int[] := '{}'; gb int[] := '{}';    -- ga / gb = the cups gone in front of a / b
begin
  na := size; nb := size; side := 'a'; man := 0; ball := 0; red := false; ot := 0; bad := false;
  for x in select e from jsonb_array_elements(ms) with ordinality q(e, o) order by o loop
    if winner is not null then bad := true; return; end if;
    c := (x ->> 4)::int; up := side; he := case when up = 'a' then nb else na end;
    if c = -2 then
      if (case when up = 'a' then ra else rb end) < 1 or last or he > 4 or not (red or ball = 0) then bad := true; return; end if;
      if up = 'a' then ra := ra - 1; else rb := rb - 1; end if; continue;
    end if;
    hit := c >= 0;
    if hit then
      if c >= (case when ot > 0 then 3 else size end) or c = any(case when up = 'a' then gb else ga end) then bad := true; return; end if;
      if red or he > 1 then if up = 'a' then gb := gb || c; else ga := ga || c; end if; end if;
    end if;
    if red then
      if not hit then winner := case when up = 'a' then 'b' else 'a' end; return; end if;
      he := he - 1; man := 1 - man; if up = 'a' then nb := he; else na := he; end if;
      if he = 0 then ot := ot + 1; red := false; na := 3; nb := 3; ra := 1; rb := 1; ga := '{}'; gb := '{}'; side := case when up = 'a' then 'b' else 'a' end; ball := 0; got := 0; man := 0; last := false; end if;
      continue;
    end if;
    if hit then
      if he > 1 then he := he - 1; if up = 'a' then nb := he; else na := he; end if;
      elsif last then winner := up; return; else last := true; end if;
      got := got + 1;
    end if;
    if ball = 0 then ball := 1; man := 1; continue; end if;
    ball := 0; man := 0;
    if got = 2 then got := 0; continue; end if;                                    -- the balls come back
    got := 0; side := case when up = 'a' then 'b' else 'a' end;
    if last then if up = 'a' then nb := 0; else na := 0; end if; red := true; last := false; end if;
  end loop;
  if winner is not null then side := null; end if;
end $$;
create or replace function public.pong_man(m public.pong_matches, side text, man int) returns text language sql immutable set search_path = public as $$
  select case when side = 'a' then case when man = 1 then coalesce(m.a2, m.a) else m.a end when side = 'b' then case when man = 1 then coalesce(m.b2, m.b) else m.b end end $$;
create or replace function public.pong_guys(m public.pong_matches) returns text[] language sql immutable set search_path = public as $$
  select array_remove(array[m.a, m.a2, m.b, m.b2], null) $$;
create or replace function public.pong_cups(n int) returns text language sql immutable set search_path = public as $$ select n || case when n = 1 then ' cup' else ' cups' end $$;

-- a bell notice; it takes the place of an unread one about the same match
create or replace function public.pong_note(who text, actor text, mid bigint, body text) returns void
language plpgsql security definer set search_path = public as $$
declare l text := '/pong/#m-' || mid;
begin
  delete from public.notifications where member_key = who and kind = 'pong' and link = l and read_at is null;
  insert into public.notifications (member_key, kind, actor, body, link, emailed_at) values (who, 'pong', actor, body, l, now());
end $$;

create or replace function public.pong_challenge(opp text, opp2 text default null, mate text default null, cups int default 6) returns public.pong_matches
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); m public.pong_matches; l text[];
begin
  if me is null then raise exception 'Log in first.'; end if;
  if (opp2 is null) <> (mate is null) then raise exception 'Two on two takes four of you.'; end if;
  if cups is null or cups not in (6, 10) then raise exception 'It''s 6 cups or 10.'; end if;
  l := array_remove(array[opp, opp2, mate], null);
  if opp is null or me = any(l) or (select count(distinct key) from public.members where key = any(l) and active) <> cardinality(l) then raise exception 'Pick someone in the league.'; end if;
  perform pg_advisory_xact_lock(hashtext('pong'));
  select * into m from public.pong_matches w where w.status = 'live' and (w.a2 is null) = (mate is null) and (
    (array[me, coalesce(mate, me)] <@ array[w.a, coalesce(w.a2, w.a)] and array[opp, coalesce(opp2, opp)] <@ array[w.b, coalesce(w.b2, w.b)]) or
    (array[me, coalesce(mate, me)] <@ array[w.b, coalesce(w.b2, w.b)] and array[opp, coalesce(opp2, opp)] <@ array[w.a, coalesce(w.a2, w.a)])) limit 1;
  if found then return m; end if;
  insert into public.pong_matches (a, a2, b, b2, due, size, na, nb) values (me, mate, opp, opp2, me, cups, cups, cups) returning * into m;
  return m;
end $$;

-- Move number n (from 0). Sent twice = saved once.
create or replace function public.pong_throw(mid bigint, n int, t jsonb) returns public.pong_matches
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); m public.pong_matches; o public.pong_matches; z record; k int; g text; mine int; his int; how text;
begin
  select * into m from public.pong_matches where id = mid for update;
  if m.id is null or me is null or not me = any(public.pong_guys(m)) then raise exception 'That''s not your match.'; end if;
  k := jsonb_array_length(m.moves);
  if n is null or n < 0 or n > k then raise exception 'That didn''t save. Refresh and try again.'; end if;
  if n < k then return m; end if;
  if m.status <> 'live' then raise exception 'This match is over.'; end if;
  if m.due <> me then raise exception 'It''s not your turn yet.'; end if;
  if not public.pong_ok(t) then raise exception 'That didn''t save. Refresh and try again.'; end if;
  o := m; select * into z from public.pong_state(m.moves || jsonb_build_array(t), m.size);
  if z.bad then raise exception 'That didn''t save. Refresh and try again.'; end if;
  update public.pong_matches set moves = moves || jsonb_build_array(t), na = z.na, nb = z.nb, ot = z.ot, last_at = now(), reminded_at = null, answered = answered or me in (m.b, coalesce(m.b2, m.b)),
    due = case when z.winner is null then public.pong_man(m, z.side, z.man) end,
    status = case when z.winner is null then 'live' else 'done' end, winner = z.winner, ended_at = case when z.winner is not null then now() end
    where id = mid returning * into m;
  if m.winner is not null then
    how := case when (case when m.winner = 'a' then m.na else m.nb end) > 0 then ' with ' || public.pong_cups(case when m.winner = 'a' then m.na else m.nb end) || ' left' else '' end || case when m.ot > 0 then ' in overtime' else '' end || '.';
    foreach g in array public.pong_guys(m) loop
      if g <> me then perform public.pong_note(g, me, mid, case when (g in (m.a, coalesce(m.a2, m.a))) = (m.winner = 'a') then 'finished your beer pong match. You win' else 'finished your beer pong match. You lost' end || how); end if;
    end loop;
  elsif m.due <> me then
    select case when z.side = 'a' then m.na else m.nb end, case when z.side = 'a' then m.nb else m.na end into mine, his;
    if not o.answered and not exists (select 1 from public.notifications where kind = 'pong' and link = '/pong/#m-' || mid and member_key = m.due) then      -- his first turn
      perform public.pong_note(m.due, m.a, mid, case when m.due = m.a2 then 'teamed up with you at beer pong. You''re up.' else 'challenged you to beer pong' || case when m.a2 is null then '' else ', two on two' end || '. You''re up.' end);
    elsif z.red then perform public.pong_note(m.due, me, mid, 'hit your last cup. It''s redemption, shoot until you miss.');
    elsif m.ot > o.ot then perform public.pong_note(m.due, me, mid, 'cleared the table. Overtime, 3 cups each, and you''re up.');
    else perform public.pong_note(m.due, me, mid, 'shot. You''re up, ' || public.pong_cups(mine) || ' to ' || his || '.');
    end if;
  end if;
  return m;
end $$;

create or replace function public.pong_nudge(mid bigint) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); m public.pong_matches;
begin
  select * into m from public.pong_matches where id = mid for update;
  if m.id is null or me is null or not me = any(public.pong_guys(m)) or m.status <> 'live' then raise exception 'That''s not your match.'; end if;
  if m.due = me then raise exception 'It''s your turn.'; end if;
  if m.nudged_at > now() - interval '1 day' then raise exception 'One nudge a day.'; end if;
  update public.pong_matches set nudged_at = now() where id = mid;
  perform public.pong_note(m.due, me, mid, 'nudged you. The beer is getting warm.');
end $$;

-- the challenger can call it off until the other side has thrown
create or replace function public.pong_cancel(mid bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.pong_matches where id = mid and a = public.my_key() and status = 'live' and not answered;
  if not found then raise exception 'It''s too late to call this one off.'; end if;
  delete from public.notifications where kind = 'pong' and link = '/pong/#m-' || mid;
end $$;

create or replace function public.pong_tick() returns void
language plpgsql security definer set search_path = public as $$
declare m public.pong_matches; g text; w text;
begin
  for m in select * from public.pong_matches where status = 'live' and last_at < now() - interval '7 days' for update loop
    if not m.answered then
      delete from public.notifications where kind = 'pong' and link = '/pong/#m-' || m.id;
      delete from public.pong_matches where id = m.id; continue;
    end if;
    w := case when m.due in (m.a, coalesce(m.a2, m.a)) then 'b' else 'a' end;
    update public.pong_matches set status = 'forfeit', winner = w, due = null, ended_at = now() where id = m.id;
    foreach g in array public.pong_guys(m) loop
      if g = m.due then perform public.pong_note(g, case w when 'a' then m.a else m.b end, m.id, 'wins your beer pong match by forfeit. You didn''t throw for 7 days.');
      else perform public.pong_note(g, m.due, m.id, 'didn''t throw for 7 days, so your beer pong match is a forfeit. You ' || case when (g in (m.a, coalesce(m.a2, m.a))) = (w = 'a') then 'win.' else 'lose.' end); end if;
    end loop;
  end loop;
  for m in select * from public.pong_matches where status = 'live' and reminded_at is null and jsonb_array_length(moves) > 0 and last_at < now() - interval '5 days' for update loop
    update public.pong_matches set reminded_at = now() where id = m.id;
    perform public.pong_note(m.due, case when m.due in (m.a, coalesce(m.a2, m.a)) then m.b else m.a end, m.id, 'is still waiting on you at beer pong. 2 days left.');
  end loop;
end $$;

revoke execute on function public.pong_ok(jsonb), public.pong_state(jsonb, int), public.pong_man(public.pong_matches, text, int), public.pong_guys(public.pong_matches), public.pong_cups(int), public.pong_note(text, text, bigint, text), public.pong_tick() from public, anon, authenticated;
revoke execute on function public.pong_challenge(text, text, text, int), public.pong_throw(bigint, int, jsonb), public.pong_nudge(bigint), public.pong_cancel(bigint) from public, anon;
grant execute on function public.pong_challenge(text, text, text, int), public.pong_throw(bigint, int, jsonb), public.pong_nudge(bigint), public.pong_cancel(bigint) to authenticated;
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'pong_matches') then alter publication supabase_realtime add table public.pong_matches; end if;
end $$;
select cron.unschedule(jobid) from cron.job where jobname = '440-pong';
select cron.schedule('440-pong', '37 * * * *', 'select public.pong_tick()');
-- a member's games against the computer, never mixed with the matches (like washer_cpu, 101). Saved when one man, logged in, finishes one as himself on his own phone.
-- level = Easy / Good / Tough (PONG.levels in league.js), men = 1 on 1 or 2 on 2, cups = 6 or 10, ot = overtimes, made + shot = his own throws.
create table if not exists public.pong_cpu (
  id         uuid primary key,
  member_key text not null references public.members(key),
  level      text not null,
  men        int not null check (men in (1, 2)),
  cups       int not null check (cups in (6, 10)),
  won        boolean not null,
  ot         int not null default 0,
  made       int not null,
  shot       int not null,
  done_at    timestamptz not null default now()
);
alter table public.pong_cpu enable row level security;
revoke all on public.pong_cpu from public, anon, authenticated;
grant select on public.pong_cpu to authenticated;
drop policy if exists "members see beer pong against the computer" on public.pong_cpu;
create policy "members see beer pong against the computer" on public.pong_cpu for select to authenticated using (public.my_key() is not null);
create or replace function public.pong_cpu_save(i uuid, lv text, men int, cups int, w boolean, ov int, mk int, sh int) returns public.pong_cpu
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); r public.pong_cpu;
begin
  if me is null then raise exception 'Log in first.'; end if;
  if i is null or w is null or lv is null or length(lv) not between 1 and 12 or men is null or men not in (1, 2) or cups is null or cups not in (6, 10) or ov is null or ov not between 0 and 50
    or mk is null or sh is null or mk < 0 or sh not between mk and 2000 then raise exception 'That didn''t save.'; end if;
  insert into public.pong_cpu (id, member_key, level, men, cups, won, ot, made, shot) values (i, me, lv, men, cups, w, ov, mk, sh) on conflict do nothing;
  select * into r from public.pong_cpu c where c.id = i and c.member_key = me;
  return r;
end $$;
revoke execute on function public.pong_cpu_save(uuid, text, int, int, boolean, int, int, int) from public, anon;
grant execute on function public.pong_cpu_save(uuid, text, int, int, boolean, int, int, int) to authenticated;
notify pgrst, 'reload schema';
