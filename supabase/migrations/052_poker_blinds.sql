-- Hold'em: pick the blinds (owner, Dec 2026). Standard stays big blind = 1/100 of the buy-in (100 big blinds deep);
-- the table can go smaller, bigger or any amount. The small blind is always half the big blind.
-- * poker_blinds: set the big blind (same rule as the buy-in: the commish any time, anyone while nobody is sitting).
-- * poker_stakes: changing the buy-in keeps the table's depth (buy-in / big blind), so "Bigger" stays bigger.
-- * poker_open: the set-up card sends the big blind too (null = standard).

create or replace function public.poker_bb_ok(cents int, bbv int) returns int
language sql immutable as $$ select least(greatest(2, bbv), cents / 10) $$;

create or replace function public.poker_blinds(tid bigint, bb_cents int) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); t public.poker_tables;
begin
  select * into t from public.poker_tables where id = tid for update;
  if me is null or t.id is null then raise exception 'Log in first.'; end if;
  if not public.is_commish() and exists (select 1 from public.poker_seats where table_id = tid) then
    raise exception 'Only the commish can change the blinds while guys are sitting.';
  end if;
  if bb_cents is null or bb_cents < 2 then raise exception 'Pick a big blind of at least $0.02.'; end if;
  if bb_cents > t.buy_in / 10 then raise exception 'The big blind can be at most a tenth of the buy-in (%).', public.poker_usd(t.buy_in / 10); end if;
  update public.poker_tables set bb = bb_cents, sb = greatest(1, bb_cents / 2) where id = tid;
  perform public.poker_bump(tid);
end $$;

create or replace function public.poker_stakes(tid bigint, cents int) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); t public.poker_tables; bbv int;
begin
  select * into t from public.poker_tables where id = tid for update;
  if me is null then raise exception 'Log in first.'; end if;
  if not public.is_commish() and exists (select 1 from public.poker_seats where table_id = tid) then
    raise exception 'Only the commish can change the buy-in while guys are sitting.';
  end if;
  if cents is null or cents < 100 or cents > 1000000 then raise exception 'Pick a buy-in from $1 to $10,000.'; end if;
  bbv := public.poker_bb_ok(cents, round(cents * t.bb::numeric / t.buy_in)::int);     -- same depth as before
  update public.poker_tables set buy_in = cents, bb = bbv, sb = greatest(1, bbv / 2) where id = tid;
  perform public.poker_bump(tid);
end $$;

drop function if exists public.poker_open(bigint, text, int, text, text, int);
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
  update public.poker_tables set game = g, mix_i = -1, mix_left = 0, buy_in = cents, bb = bbv, sb = greatest(1, bbv / 2),
    felt = coalesce(nullif(felt_key, ''), felt), back = coalesce(nullif(back_key, ''), back) where id = tid;
  insert into public.poker_seats (table_id, seat, member_key, stack) values (tid, s, me, cents);
  insert into public.poker_buyins (table_id, member_key, kind, amt) values (tid, me, 'buy', cents);
  perform public.poker_bump(tid);
end $$;

revoke execute on function public.poker_blinds(bigint, int), public.poker_open(bigint, text, int, text, text, int, int) from public, anon;
grant execute on function public.poker_blinds(bigint, int), public.poker_open(bigint, text, int, text, text, int, int) to authenticated;
