-- 099 (owner, Dec 2026: "why would you hop off with $60 and come back with $20?"): get up from the poker table (couch, Leave table,
-- or stood up for being away) and sit back down in the same game = the chips you left with, not a new buy-in.
--  * Same game = that table, that poker night, and nobody has set up a new game on an empty table since (poker_tables.opened_at).
--  * A cash game takes them from his bank, where they went when he got up; if some was paid out since, he gets what's left.
--  * Left with less than a big blind (or it's a new game) = the normal buy-in.

alter table public.poker_tables add column if not exists opened_at timestamptz;

create or replace function public.poker_back_as(tid bigint, k text) returns int
language plpgsql stable security definer set search_path = public as $$
declare t public.poker_tables; b public.poker_buyins; c int;
begin
  select * into t from public.poker_tables where id = tid;
  select * into b from public.poker_buyins where table_id = tid and member_key = k order by id desc limit 1;
  if b.id is null or b.kind <> 'cash' or b.fun is distinct from t.fun
     or public.poker_night(b.at) <> public.poker_night(now()) or b.at < coalesce(t.opened_at, '-infinity') then
    return t.buy_in;
  end if;
  c := case when t.fun then b.amt else least(b.amt, public.poker_bal(k)) end;
  return case when c >= t.bb then c else t.buy_in end;
end $$;
revoke execute on function public.poker_back_as(bigint, text) from public, anon, authenticated;

-- what sitting down would give you right now, in cents (the page's Sit down line)
create or replace function public.poker_back(tid bigint) returns int
language sql stable security definer set search_path = public as $$
  select case when public.my_key() is null then null else public.poker_back_as(tid, public.my_key()) end
$$;
revoke execute on function public.poker_back(bigint) from public, anon;
grant execute on function public.poker_back(bigint) to authenticated;

create or replace function public.poker_sit(tid bigint, s int) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); t public.poker_tables; c int;
begin
  select * into t from public.poker_tables where id = tid for update;
  if me is null or t.id is null then raise exception 'Log in to play.'; end if;
  if s is null or s < 0 or s >= t.seats then raise exception 'Pick a seat.'; end if;
  if exists (select 1 from public.poker_seats where table_id = tid and member_key = me) then raise exception 'You''re already sitting.'; end if;
  if exists (select 1 from public.poker_seats where table_id = tid and seat = s) then raise exception 'Someone just took that seat.'; end if;
  c := public.poker_back_as(tid, me);
  insert into public.poker_seats (table_id, seat, member_key, stack) values (tid, s, me, c);
  insert into public.poker_buyins (table_id, member_key, kind, amt) values (tid, me, 'buy', c);
  perform public.poker_bump(tid);
end $$;

-- 052's poker_open, plus opened_at: a new game starts everyone on the buy-in
create or replace function public.poker_open(tid bigint, g text, cents int, felt_key text, back_key text, s int, bb_cents int default null) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); t public.poker_tables; bbv int;
begin
  select * into t from public.poker_tables where id = tid for update;
  if me is null or t.id is null then raise exception 'Log in to play.'; end if;
  if exists (select 1 from public.poker_seats where table_id = tid) then
    raise exception 'Someone just set up the table. Pick a seat.';
  end if;
  if g is null or g not in ('holdem', 'omaha', 'draw', 'mixed') then raise exception 'Pick a game.'; end if;
  if cents is null or cents < 100 or cents > 1000000 then raise exception 'Pick a buy-in from $1 to $10,000.'; end if;
  if s is null or s < 0 or s >= t.seats then raise exception 'Pick a seat.'; end if;
  bbv := public.poker_bb_ok(cents, coalesce(bb_cents, round(cents / 100.0)::int));
  update public.poker_tables set game = g, mix_i = -1, mix_left = 0, buy_in = cents, bb = bbv, sb = greatest(1, bbv / 2), opened_at = now(),
    felt = coalesce(nullif(felt_key, ''), felt), back = coalesce(nullif(back_key, ''), back) where id = tid;
  insert into public.poker_seats (table_id, seat, member_key, stack) values (tid, s, me, cents);
  insert into public.poker_buyins (table_id, member_key, kind, amt) values (tid, me, 'buy', cents);
  perform public.poker_bump(tid);
end $$;
