-- 106: the 10 cup beer pong table is a little longer (owner, Jan 2027). long = a match on that table (src/lib/pong-core.js, LONG). Matches from before this stay on the short one, so their
--   throws still play back the same. The free re-rack at 6 cups is worked out by the page from the throws, so nothing else changes here. Running it again is harmless.
alter table public.pong_matches add column if not exists long boolean not null default false;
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
  insert into public.pong_matches (a, a2, b, b2, due, size, na, nb, long) values (me, mate, opp, opp2, me, cups, cups, cups, cups = 10) returning * into m;
  return m;
end $$;
notify pgrst, 'reload schema';
