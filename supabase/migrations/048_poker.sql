-- 048: Texas Hold'em. A live no-limit table for the league. Chips are counted in dollars
-- (CENTS in every column: buy_in 2000 = $20) so the guys can settle up on Venmo on their
-- own; the site never takes or holds money. It only keeps the score: poker_buyins logs every
-- buy-in and cash-out, and poker_load() gives each night's and all-time money.
--
--   * Everything runs here, in the database: the deck is shuffled and dealt by
--     poker_start(), bets go in through poker_act(), and nobody can read the deck or
--     another player's cards. poker_hands / poker_players have no grants at all; the
--     page reads through poker_load(), which shows your own two cards, the board cards
--     turned so far, and other players' cards only when they're shown down.
--   * Sit at an empty seat with the table's buy-in ($20). Run out of chips = Rebuy (another $20).
--     Stand up = cash out what's in front of you. A night runs 8 AM to 8 AM Eastern (poker_night).
--     Hands start on their own while 2+ players with chips are sitting in.
--   * Each turn has a clock (turn_s). Time runs out = check if you can, else fold, and
--     you're set to "away" (dealt out) until you tap I'm back. Nothing runs on a timer
--     here: every open page calls poker_tick() when a clock runs out, and the first
--     call does the work (the table row is locked, so it happens once).
--   * Realtime: poker_tables.ver goes up on every change, and the pages reload.
--   * poker_stats keeps hands played, hands won, net chips and the biggest pot won.
-- Run after 047. Running it again is harmless.

create table if not exists public.poker_tables (
  id         bigint generated always as identity primary key,
  name       text not null,
  sb         int  not null default 10  check (sb > 0),       -- cents: $0.10
  bb         int  not null default 20  check (bb >= sb),     -- $0.20
  buy_in     int  not null default 2000 check (buy_in >= bb * 10),  -- $20 = 100 big blinds
  seats      int  not null default 10  check (seats between 2 and 10),
  turn_s     int  not null default 30  check (turn_s between 10 and 300),
  felt       text not null default 'green' check (felt ~ '^[a-z0-9-]{1,24}$'),  -- table color (POKER.felts in league.js)
  back       text not null default 'flag'  check (back ~ '^[a-z0-9-]{1,40}$'),  -- card back (src/components/poker-backs/)
  hand_id    bigint,                    -- the hand being played, or the last one
  button     int,                       -- the dealer seat of that hand
  ver        bigint not null default 0, -- bumped on every change (Realtime)
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table if not exists public.poker_seats (
  table_id   bigint not null references public.poker_tables(id) on delete cascade,
  seat       int  not null check (seat between 0 and 9),
  member_key text not null references public.members(key),
  stack      int  not null check (stack >= 0),
  away       boolean not null default false,   -- dealt out until "I'm back"
  leaving    boolean not null default false,   -- stood up mid-hand: folds on his turn, gone when the hand ends
  sat_at     timestamptz not null default now(),
  primary key (table_id, seat),
  unique (table_id, member_key)
);

create table if not exists public.poker_hands (
  id         bigint generated always as identity primary key,
  table_id   bigint not null references public.poker_tables(id) on delete cascade,
  n          int  not null,
  board      text[] not null,             -- all five, dealt up front; poker_load shows the first `shown`
  shown      int  not null default 0,
  button     int  not null,
  sb_seat    int  not null,
  bb_seat    int  not null,
  street     text not null default 'preflop' check (street in ('preflop', 'flop', 'turn', 'river', 'done')),
  cur_bet    int  not null default 0,       -- the bet to match this street
  min_raise  int  not null default 0,       -- the smallest raise on top of it
  to_act     int,                           -- seat
  deadline   timestamptz,                   -- turn clock; once done, when the next hand starts
  result     jsonb,
  started_at timestamptz not null default now(),
  ended_at   timestamptz
);
create index if not exists poker_hands_table on public.poker_hands (table_id, id desc);

create table if not exists public.poker_players (
  hand_id    bigint not null references public.poker_hands(id) on delete cascade,
  seat       int  not null,
  member_key text not null references public.members(key),
  hole       text[] not null,
  start_stack int not null,
  bet        int  not null default 0,       -- in front of him this street
  total      int  not null default 0,       -- in the pot this hand
  folded     boolean not null default false,
  all_in     boolean not null default false,
  acted      boolean not null default false,
  last       text,                          -- 'check', 'call 20', 'raise to 80', ...
  won        int  not null default 0,
  primary key (hand_id, seat)
);

create table if not exists public.poker_stats (
  member_key text primary key references public.members(key),
  hands      int    not null default 0,
  won        int    not null default 0,
  net        bigint not null default 0,
  best_pot   int    not null default 0,
  updated_at timestamptz not null default now()
);

-- the money: every buy-in ('buy') and every cash-out ('cash'), in cents
create table if not exists public.poker_buyins (
  id         bigint generated always as identity primary key,
  table_id   bigint not null references public.poker_tables(id) on delete cascade,
  member_key text not null references public.members(key),
  kind       text not null check (kind in ('buy', 'cash')),
  amt        int  not null check (amt >= 0),
  at         timestamptz not null default now()
);
create index if not exists poker_buyins_at on public.poker_buyins (table_id, at);
alter table public.poker_buyins enable row level security;
revoke all on public.poker_buyins from public, anon, authenticated;

-- which night a moment belongs to: 8 AM to 8 AM Eastern, so a game past midnight stays one night
create or replace function public.poker_night(ts timestamptz) returns date
language sql immutable as $$ select ((ts at time zone 'America/New_York') - interval '8 hours')::date $$;

alter table public.poker_tables  enable row level security;
alter table public.poker_seats   enable row level security;
alter table public.poker_hands   enable row level security;
alter table public.poker_players enable row level security;
alter table public.poker_stats   enable row level security;
revoke all on public.poker_tables, public.poker_seats, public.poker_hands, public.poker_players, public.poker_stats
  from public, anon, authenticated;
grant select on public.poker_tables to authenticated;                 -- for Realtime only; nothing secret in it
drop policy if exists "members see tables" on public.poker_tables;
create policy "members see tables" on public.poker_tables for select to authenticated using (public.my_key() is not null);

-- ---------------------------------------------------------------- hand ranking
-- A card is two letters: rank 23456789TJQKA, suit s h d c ('As', 'Td').
create or replace function public.poker_rv(c text) returns int
language sql immutable as $$ select position(left(c, 1) in '23456789TJQKA') + 1 $$;

-- the high card of the best straight in a set of ranks, or 0
create or replace function public.poker_straight(rs int[]) returns int
language plpgsql immutable as $$
declare hi int; run int := 0; prev int := 0; r int;
begin
  for r in select distinct x from unnest(rs || case when 14 = any(rs) then array[1] else '{}'::int[] end) x order by x desc loop
    if prev - r = 1 then run := run + 1; else run := 1; hi := r; end if;
    if run = 5 then return hi; end if;
    prev := r;
  end loop;
  return 0;
end $$;

-- Best five of up to seven cards as one number: bigger wins, equal splits.
-- category * 15^5 + up to five tie-breakers (8 straight flush ... 0 high card).
create or replace function public.poker_score(cards text[]) returns bigint
language plpgsql immutable as $$
declare
  fs text; fr int[]; sh int; g int[]; gc int[]; rs int[]; k int[];
  b constant bigint := 15;
begin
  rs := array(select public.poker_rv(c) from unnest(cards) c order by 1 desc);
  select right(c, 1) into fs from unnest(cards) c group by right(c, 1) having count(*) >= 5;
  if fs is not null then
    fr := array(select public.poker_rv(c) from unnest(cards) c where right(c, 1) = fs order by 1 desc);
    sh := public.poker_straight(fr);
    if sh > 0 then return 8 * b^5 + sh * b^4; end if;
  end if;
  select array_agg(r order by n desc, r desc), array_agg(n order by n desc, r desc) into g, gc
    from (select x r, count(*)::int n from unnest(rs) x group by x) q;
  if gc[1] = 4 then
    k := array(select x from unnest(rs) x where x <> g[1] order by x desc limit 1);
    return 7 * b^5 + g[1] * b^4 + coalesce(k[1], 0) * b^3;
  end if;
  if gc[1] = 3 and gc[2] >= 2 then return 6 * b^5 + g[1] * b^4 + g[2] * b^3; end if;
  if fs is not null then
    return 5 * b^5 + fr[1] * b^4 + fr[2] * b^3 + fr[3] * b^2 + fr[4] * b + fr[5];
  end if;
  sh := public.poker_straight(rs);
  if sh > 0 then return 4 * b^5 + sh * b^4; end if;
  if gc[1] = 3 then
    k := array(select x from unnest(rs) x where x <> g[1] order by x desc limit 2);
    return 3 * b^5 + g[1] * b^4 + coalesce(k[1], 0) * b^3 + coalesce(k[2], 0) * b^2;
  end if;
  if gc[1] = 2 and gc[2] = 2 then
    k := array(select x from unnest(rs) x where x not in (g[1], g[2]) order by x desc limit 1);
    return 2 * b^5 + g[1] * b^4 + g[2] * b^3 + coalesce(k[1], 0) * b^2;
  end if;
  if gc[1] = 2 then
    k := array(select x from unnest(rs) x where x <> g[1] order by x desc limit 3);
    return 1 * b^5 + g[1] * b^4 + coalesce(k[1], 0) * b^3 + coalesce(k[2], 0) * b^2 + coalesce(k[3], 0) * b;
  end if;
  return rs[1] * b^4 + coalesce(rs[2], 0) * b^3 + coalesce(rs[3], 0) * b^2 + coalesce(rs[4], 0) * b + coalesce(rs[5], 0);
end $$;

-- "Full house, 7s full of kings"
create or replace function public.poker_hand_name(s bigint) returns text
language plpgsql immutable as $$
declare
  cat int := (s / 759375)::int;
  a int := ((s / 50625) % 15)::int; c int := ((s / 3375) % 15)::int;
  one text[] := array['', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'jack', 'queen', 'king', 'ace'];
  many text[] := array['', '2s', '3s', '4s', '5s', '6s', '7s', '8s', '9s', '10s', 'jacks', 'queens', 'kings', 'aces'];
begin
  return case cat
    when 8 then case when a = 14 then 'Royal flush' else 'Straight flush, ' || one[a] || ' high' end
    when 7 then 'Four ' || many[a]
    when 6 then 'Full house, ' || many[a] || ' full of ' || many[c]
    when 5 then 'Flush, ' || one[a] || ' high'
    when 4 then 'Straight, ' || one[a] || ' high'
    when 3 then 'Three ' || many[a]
    when 2 then 'Two pair, ' || many[a] || ' and ' || many[c]
    when 1 then 'Pair of ' || many[a]
    else initcap(one[a]) || ' high' end;
end $$;

-- ---------------------------------------------------------------- the engine (internal)
create or replace function public.poker_bump(tid bigint) returns void
language sql security definer set search_path = public as $$
  update public.poker_tables set ver = ver + 1, updated_at = now() where id = tid
$$;

-- ((seat - from - 1) mod n): 0 for the seat right after `from`, n-1 for `from` itself
create or replace function public.poker_after(seat int, frm int, n int) returns int
language sql immutable as $$ select (((seat - frm - 1) % n) + n) % n $$;

-- Pay out a finished hand, keep the stats, clear leavers, set when the next hand starts.
create or replace function public.poker_finish(hid bigint) returns void
language plpgsql security definer set search_path = public as $$
declare
  h public.poker_hands; t public.poker_tables;
  top int; second int; topseat int; lv int; prev int := 0; amt int; best bigint; nw int; share int; rem int;
  pot int; paid int := 0; lastw int[]; live int; showdown boolean; w record; i int;
begin
  select * into h from public.poker_hands where id = hid for update;
  select * into t from public.poker_tables where id = h.table_id;

  -- a bet nobody matched goes back
  select total, seat into top, topseat from public.poker_players where hand_id = hid order by total desc limit 1;
  select coalesce(max(total), 0) into second from public.poker_players where hand_id = hid and seat <> topseat;
  if top > second then
    update public.poker_players set total = total - (top - second), bet = greatest(0, bet - (top - second)) where hand_id = hid and seat = topseat;
    update public.poker_seats set stack = stack + (top - second) where table_id = t.id and seat = topseat;
  end if;

  select coalesce(sum(total), 0), count(*) filter (where not folded) into pot, live from public.poker_players where hand_id = hid;
  showdown := live > 1;

  if not showdown then
    update public.poker_players set won = pot where hand_id = hid and not folded;
  else
    -- side pots: one per all-in level, each to the best hand that put in that much
    for lv in select distinct total from public.poker_players where hand_id = hid and not folded and total > 0 order by total loop
      select coalesce(sum(least(total, lv) - least(total, prev)), 0) into amt from public.poker_players where hand_id = hid;
      select max(public.poker_score(hole || h.board)) into best from public.poker_players where hand_id = hid and not folded and total >= lv;
      lastw := array(select seat from public.poker_players where hand_id = hid and not folded and total >= lv
                       and public.poker_score(hole || h.board) = best order by public.poker_after(seat, h.button, t.seats));
      nw := cardinality(lastw); share := amt / nw; rem := amt % nw;
      for i in 1 .. nw loop
        update public.poker_players set won = won + share + case when i <= rem then 1 else 0 end where hand_id = hid and seat = lastw[i];
      end loop;
      paid := paid + amt; prev := lv;
    end loop;
    if pot > paid and lastw is not null then   -- folded money above the last level
      update public.poker_players set won = won + (pot - paid) where hand_id = hid and seat = lastw[1];
    end if;
  end if;

  update public.poker_seats s set stack = s.stack + p.won from public.poker_players p
    where p.hand_id = hid and s.table_id = t.id and s.seat = p.seat and p.won > 0;

  insert into public.poker_stats (member_key, hands, won, net, best_pot)
    select member_key, 1, (won > 0)::int, won - total, case when won > total then won else 0 end from public.poker_players where hand_id = hid
  on conflict (member_key) do update set hands = poker_stats.hands + 1, won = poker_stats.won + excluded.won,
    net = poker_stats.net + excluded.net, best_pot = greatest(poker_stats.best_pot, excluded.best_pot), updated_at = now();

  update public.poker_hands set street = 'done', to_act = null, ended_at = now(),
    deadline = now() + case when showdown then interval '7 seconds' else interval '3 seconds' end,
    shown = case when showdown then 5 else shown end,
    result = jsonb_build_object('pot', pot, 'showdown', showdown, 'winners', (
      select coalesce(jsonb_agg(jsonb_build_object('seat', seat, 'key', member_key, 'amt', won,
               'hand', case when showdown then public.poker_hand_name(public.poker_score(hole || h.board)) end) order by won desc), '[]'::jsonb)
      from public.poker_players where hand_id = hid and won > 0))
    where id = hid;

  insert into public.poker_buyins (table_id, member_key, kind, amt)
    select t.id, member_key, 'cash', stack from public.poker_seats where table_id = t.id and leaving;
  delete from public.poker_seats where table_id = t.id and leaving;
end $$;

-- After any move: whose turn it is now, or the next street, or the end of the hand.
create or replace function public.poker_advance(hid bigint) returns void
language plpgsql security definer set search_path = public as $$
declare h public.poker_hands; t public.poker_tables; live int; can int; owe int; nxt int; lv boolean;
begin
  loop
    select * into h from public.poker_hands where id = hid;
    select * into t from public.poker_tables where id = h.table_id;
    select count(*) filter (where not folded), count(*) filter (where not folded and not all_in),
           count(*) filter (where not folded and not all_in and bet < h.cur_bet)
      into live, can, owe from public.poker_players where hand_id = hid;
    if live <= 1 then perform public.poker_finish(hid); return; end if;

    nxt := null;
    if not (can <= 1 and owe = 0) then
      select p.seat, s.leaving into nxt, lv from public.poker_players p
        left join public.poker_seats s on s.table_id = t.id and s.seat = p.seat and s.member_key = p.member_key
        where p.hand_id = hid and not p.folded and not p.all_in and (not p.acted or p.bet < h.cur_bet)
        order by public.poker_after(p.seat, coalesce(h.to_act, h.button), t.seats) limit 1;
    end if;

    if nxt is not null then
      if coalesce(lv, true) then     -- he stood up: fold for him and look again
        update public.poker_players set folded = true, acted = true, last = 'fold' where hand_id = hid and seat = nxt;
        update public.poker_hands set to_act = nxt where id = hid;
        continue;
      end if;
      update public.poker_hands set to_act = nxt, deadline = now() + make_interval(secs => t.turn_s) where id = hid;
      return;
    end if;

    -- the street is over
    if h.street = 'river' then perform public.poker_finish(hid); return; end if;
    update public.poker_players set bet = 0, acted = false, last = case when folded or all_in then last end where hand_id = hid;
    if can <= 1 then     -- everyone's all in: turn the rest over
      update public.poker_hands set street = 'river', shown = 5, cur_bet = 0, to_act = null where id = hid;
      perform public.poker_finish(hid); return;
    end if;
    update public.poker_hands set
      street = case street when 'preflop' then 'flop' when 'flop' then 'turn' else 'river' end,
      shown  = case street when 'preflop' then 3 when 'flop' then 4 else 5 end,
      cur_bet = 0, min_raise = t.bb, to_act = button        -- first to act is the first one after the button
      where id = hid;
  end loop;
end $$;

-- Deal a new hand if 2+ players with chips are sitting in. Returns true if it dealt.
create or replace function public.poker_start(tid bigint) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  t public.poker_tables; ins int[]; cnt int; btn int; sbs int; bbs int; deck text[]; hid bigint; hn int; i int; s int; blind int;
begin
  select * into t from public.poker_tables where id = tid;
  ins := array(select seat from public.poker_seats where table_id = tid and stack > 0 and not away and not leaving order by seat);
  cnt := cardinality(ins);
  if cnt < 2 then return false; end if;
  -- the button moves to the next seat in
  btn := coalesce((select x from unnest(ins) x order by public.poker_after(x, coalesce(t.button, -1), 10) limit 1), ins[1]);
  if cnt = 2 then sbs := btn; bbs := (select x from unnest(ins) x where x <> btn);
  else
    sbs := (select x from unnest(ins) x order by public.poker_after(x, btn, 10) limit 1);
    bbs := (select x from unnest(ins) x order by public.poker_after(x, sbs, 10) limit 1);
  end if;
  deck := array(select r || su from unnest(string_to_array('2,3,4,5,6,7,8,9,T,J,Q,K,A', ',')) r
                  cross join unnest(array['s', 'h', 'd', 'c']) su order by random());
  select coalesce(max(n), 0) + 1 into hn from public.poker_hands where table_id = tid;
  insert into public.poker_hands (table_id, n, board, button, sb_seat, bb_seat, cur_bet, min_raise, to_act)
    values (tid, hn, deck[2 * cnt + 1 : 2 * cnt + 5], btn, sbs, bbs, t.bb, t.bb, bbs) returning id into hid;
  i := 0;
  foreach s in array ins loop
    i := i + 1;
    insert into public.poker_players (hand_id, seat, member_key, hole, start_stack)
      select hid, s, member_key, array[deck[i], deck[i + cnt]], stack from public.poker_seats where table_id = tid and seat = s;
  end loop;
  -- blinds (a short stack posts what he has)
  foreach s in array array[sbs, bbs] loop
    select least(stack, case when s = sbs then t.sb else t.bb end) into blind from public.poker_seats where table_id = tid and seat = s;
    update public.poker_seats set stack = stack - blind where table_id = tid and seat = s;
    update public.poker_players p set bet = blind, total = blind, last = case when s = sbs then 'small blind' else 'big blind' end,
      all_in = (select stack = 0 from public.poker_seats where table_id = tid and seat = s)
      where hand_id = hid and seat = s;
  end loop;
  update public.poker_tables set hand_id = hid, button = btn where id = tid;
  perform public.poker_advance(hid);      -- first to act: the one after the big blind
  return true;
end $$;

-- ---------------------------------------------------------------- what the page calls
-- Runs out clocks and deals the next hand when it's time. Any open page calls it.
create or replace function public.poker_tick(tid bigint) returns void
language plpgsql security definer set search_path = public as $$
declare t public.poker_tables; h public.poker_hands; p public.poker_players; moved boolean := false; i int := 0;
begin
  if public.my_key() is null then return; end if;
  select * into t from public.poker_tables where id = tid for update;
  if t.id is null then return; end if;
  loop
    i := i + 1; exit when i > 25;
    select * into h from public.poker_hands where id = t.hand_id;
    if h.id is not null and h.street <> 'done' then
      exit when h.deadline is null or h.deadline > now() or h.to_act is null;
      -- his clock ran out: check if he can, else fold; he's away until he's back
      select * into p from public.poker_players where hand_id = h.id and seat = h.to_act;
      if p.bet >= h.cur_bet then
        update public.poker_players set acted = true, last = 'check' where hand_id = h.id and seat = p.seat;
      else
        update public.poker_players set folded = true, acted = true, last = 'fold' where hand_id = h.id and seat = p.seat;
      end if;
      update public.poker_seats set away = true where table_id = tid and seat = p.seat and member_key = p.member_key;
      perform public.poker_advance(h.id);
      moved := true;
    else
      exit when h.id is not null and h.deadline > now();
      exit when not public.poker_start(tid);
      moved := true;
      exit;
    end if;
  end loop;
  if moved then perform public.poker_bump(tid); end if;
end $$;

-- Everything the page shows. Your own cards; others' only at a showdown.
create or replace function public.poker_load(tid bigint) returns jsonb
language sql stable security definer set search_path = public as $$
  with me as (select public.my_key() k),
  t as (select * from public.poker_tables where id = tid),
  h as (select hh.* from public.poker_hands hh, t where hh.id = t.hand_id)
  select case when (select k from me) is null then null else jsonb_build_object(
    'now', now(), 'me', (select k from me),
    'table', (select jsonb_build_object('id', id, 'name', name, 'sb', sb, 'bb', bb, 'buy_in', buy_in, 'seats', seats,
                'turn_s', turn_s, 'felt', felt, 'back', back, 'ver', ver) from t),
    'seats', (select coalesce(jsonb_agg(jsonb_build_object('seat', seat, 'key', member_key, 'stack', stack,
                'away', away, 'leaving', leaving) order by seat), '[]'::jsonb) from public.poker_seats where table_id = tid),
    'hand', (select jsonb_build_object('id', h.id, 'n', h.n, 'street', h.street, 'button', h.button, 'sb', h.sb_seat, 'bb', h.bb_seat,
                'cur_bet', h.cur_bet, 'min_raise', h.min_raise, 'to_act', h.to_act, 'deadline', h.deadline, 'result', h.result,
                'board', to_jsonb(h.board[1 : h.shown]),
                'pot', (select coalesce(sum(total), 0) from public.poker_players where hand_id = h.id),
                'players', (select jsonb_agg(jsonb_build_object('seat', p.seat, 'key', p.member_key, 'bet', p.bet, 'total', p.total,
                   'folded', p.folded, 'all_in', p.all_in, 'last', p.last, 'won', p.won,
                   'cards', case when p.member_key = (select k from me)
                                   or (h.street = 'done' and (h.result ->> 'showdown')::boolean and not p.folded) then to_jsonb(p.hole) end,
                   'hand', case when h.street = 'done' and (h.result ->> 'showdown')::boolean and not p.folded
                                then public.poker_hand_name(public.poker_score(p.hole || h.board))
                                when p.member_key = (select k from me) and h.shown >= 3
                                then public.poker_hand_name(public.poker_score(p.hole || h.board[1 : h.shown])) end
                 ) order by p.seat) from public.poker_players p where p.hand_id = h.id))
              from h),
    'night', (select coalesce(max(public.poker_night(at)), public.poker_night(now())) from public.poker_buyins where table_id = tid),
    'money', (select coalesce(jsonb_agg(jsonb_build_object('key', k, 'night', night, 'in', bought, 'out', cashed + coalesce(
                 case when night = public.poker_night(now()) then (select stack from public.poker_seats where table_id = tid and member_key = k) end, 0))
                 order by night desc, k), '[]'::jsonb)
              from (select member_key k, public.poker_night(at) night,
                      coalesce(sum(amt) filter (where kind = 'buy'), 0) bought, coalesce(sum(amt) filter (where kind = 'cash'), 0) cashed
                    from public.poker_buyins where table_id = tid group by 1, 2) m),
    'stats', (select coalesce(jsonb_agg(jsonb_build_object('key', member_key, 'hands', hands, 'won', won, 'net', net, 'best', best_pot)
                order by net desc), '[]'::jsonb) from public.poker_stats where hands > 0)
  ) end
$$;

-- Your move: fold, check, call, or raise (amt = your whole bet this street after it).
create or replace function public.poker_act(tid bigint, act text, amt int default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  me text := public.my_key(); t public.poker_tables; h public.poker_hands; p public.poker_players; st int; x int := 0;
  lbl text; maxto int; inc int;
begin
  select * into t from public.poker_tables where id = tid for update;
  select * into h from public.poker_hands where id = t.hand_id;
  if me is null or h.id is null or h.street = 'done' then raise exception 'No hand going.'; end if;
  select * into p from public.poker_players where hand_id = h.id and seat = h.to_act;
  if p.member_key is distinct from me then raise exception 'It''s not your turn.'; end if;
  select stack into st from public.poker_seats where table_id = tid and seat = p.seat;

  if act = 'fold' then
    update public.poker_players set folded = true, acted = true, last = 'fold' where hand_id = h.id and seat = p.seat;
  elsif act = 'check' then
    if p.bet < h.cur_bet then raise exception 'You can''t check. It''s % to call.', h.cur_bet - p.bet; end if;
    lbl := 'check';
  elsif act = 'call' then
    x := least(h.cur_bet - p.bet, st);
    if x <= 0 then lbl := 'check'; else lbl := case when x = st then 'all in' else 'call ' || x end; end if;
  elsif act = 'raise' then
    maxto := p.bet + st;
    if amt is null then raise exception 'How much?'; end if;
    amt := least(amt, maxto);
    if amt <= h.cur_bet then raise exception 'A raise has to be more than %.', h.cur_bet; end if;
    if amt < h.cur_bet + h.min_raise and amt < maxto then
      raise exception 'The smallest % is to %.', case when h.cur_bet = 0 then 'bet' else 'raise' end, h.cur_bet + h.min_raise;
    end if;
    inc := amt - h.cur_bet;
    x := amt - p.bet;
    lbl := case when amt = maxto then 'all in' when h.cur_bet = 0 then 'bet ' || amt else 'raise to ' || amt end;
    update public.poker_hands set cur_bet = amt, min_raise = greatest(min_raise, inc) where id = h.id;
    update public.poker_players set acted = false where hand_id = h.id and seat <> p.seat and not folded and not all_in;
  else
    raise exception 'Fold, check, call or raise.';
  end if;

  if act <> 'fold' then
    update public.poker_seats set stack = stack - x where table_id = tid and seat = p.seat;
    update public.poker_players set bet = bet + x, total = total + x, acted = true, last = lbl, all_in = (st - x = 0)
      where hand_id = h.id and seat = p.seat;
  end if;
  update public.poker_seats set away = false where table_id = tid and seat = p.seat;
  perform public.poker_advance(h.id);
  perform public.poker_bump(tid);
end $$;

-- Take a seat with the buy-in.
create or replace function public.poker_sit(tid bigint, s int) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); t public.poker_tables;
begin
  select * into t from public.poker_tables where id = tid for update;
  if me is null or t.id is null then raise exception 'Log in to play.'; end if;
  if s is null or s < 0 or s >= t.seats then raise exception 'Pick a seat.'; end if;
  if exists (select 1 from public.poker_seats where table_id = tid and member_key = me) then raise exception 'You''re already sitting.'; end if;
  if exists (select 1 from public.poker_seats where table_id = tid and seat = s) then raise exception 'Someone just took that seat.'; end if;
  insert into public.poker_seats (table_id, seat, member_key, stack) values (tid, s, me, t.buy_in);
  insert into public.poker_buyins (table_id, member_key, kind, amt) values (tid, me, 'buy', t.buy_in);
  perform public.poker_bump(tid);
end $$;

-- Stand up. In a hand you're still in, you fold when your turn comes (now, if it's your turn).
create or replace function public.poker_leave(tid bigint) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); t public.poker_tables; h public.poker_hands; mine int;
begin
  select * into t from public.poker_tables where id = tid for update;
  select * into h from public.poker_hands where id = t.hand_id;
  select seat into mine from public.poker_seats where table_id = tid and member_key = me;
  if mine is null then return; end if;
  if h.id is not null and h.street <> 'done'
     and exists (select 1 from public.poker_players where hand_id = h.id and seat = mine and member_key = me and not folded) then
    update public.poker_seats set leaving = true where table_id = tid and seat = mine;
    if h.to_act = mine then
      update public.poker_players set folded = true, acted = true, last = 'fold' where hand_id = h.id and seat = mine;
      perform public.poker_advance(h.id);
    end if;
  else
    insert into public.poker_buyins (table_id, member_key, kind, amt)
      select tid, me, 'cash', stack from public.poker_seats where table_id = tid and seat = mine;
    delete from public.poker_seats where table_id = tid and seat = mine;
  end if;
  perform public.poker_bump(tid);
end $$;

-- Away / back (dealt out of the next hands, or in again).
create or replace function public.poker_away(tid bigint, on_off boolean) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key();
begin
  perform 1 from public.poker_tables where id = tid for update;
  update public.poker_seats set away = coalesce(on_off, false) where table_id = tid and member_key = me;
  perform public.poker_bump(tid);
end $$;

-- Out of chips (less than a big blind, between hands or folded): another buy-in on top of what's left.
create or replace function public.poker_rebuy(tid bigint) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); t public.poker_tables; h public.poker_hands; mine public.poker_seats;
begin
  select * into t from public.poker_tables where id = tid for update;
  select * into h from public.poker_hands where id = t.hand_id;
  select * into mine from public.poker_seats where table_id = tid and member_key = me;
  if mine.seat is null then raise exception 'Take a seat first.'; end if;
  if mine.stack >= t.bb then raise exception 'You still have chips.'; end if;
  if h.id is not null and h.street <> 'done'
     and exists (select 1 from public.poker_players where hand_id = h.id and seat = mine.seat and member_key = me and not folded) then
    raise exception 'Wait for this hand to finish.';
  end if;
  update public.poker_seats set stack = stack + t.buy_in, away = false where table_id = tid and seat = mine.seat;
  insert into public.poker_buyins (table_id, member_key, kind, amt) values (tid, me, 'buy', t.buy_in);
  perform public.poker_bump(tid);
end $$;

-- Change the buy-in (cents). Blinds follow it: big blind = 1/100 of the buy-in, small = half.
-- The commish any time (takes effect next hand); anyone while nobody is sitting.
create or replace function public.poker_stakes(tid bigint, cents int) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); bbv int;
begin
  perform 1 from public.poker_tables where id = tid for update;
  if me is null then raise exception 'Log in first.'; end if;
  if not public.is_commish() and exists (select 1 from public.poker_seats where table_id = tid) then
    raise exception 'Only the commish can change the buy-in while guys are sitting.';
  end if;
  if cents is null or cents < 100 or cents > 1000000 then raise exception 'Pick a buy-in from $1 to $10,000.'; end if;
  bbv := greatest(2, round(cents / 100.0)::int);
  update public.poker_tables set buy_in = cents, bb = bbv, sb = greatest(1, bbv / 2) where id = tid;
  perform public.poker_bump(tid);
end $$;

-- The table's look: felt color and card back (keys the page knows; anything unknown draws the defaults).
-- Same rule as the buy-in: the commish any time, anyone while nobody is sitting.
create or replace function public.poker_look(tid bigint, felt_key text, back_key text) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key();
begin
  perform 1 from public.poker_tables where id = tid for update;
  if me is null then raise exception 'Log in first.'; end if;
  if not public.is_commish() and exists (select 1 from public.poker_seats where table_id = tid) then
    raise exception 'Only the commish can change the table while guys are sitting.';
  end if;
  update public.poker_tables set felt = coalesce(nullif(felt_key, ''), felt), back = coalesce(nullif(back_key, ''), back) where id = tid;
  perform public.poker_bump(tid);
end $$;

-- the league's table
insert into public.poker_tables (name) select 'The 440 Room' where not exists (select 1 from public.poker_tables);

revoke execute on function public.poker_bump(bigint), public.poker_finish(bigint), public.poker_advance(bigint),
  public.poker_start(bigint) from public, anon, authenticated;
revoke execute on function public.poker_tick(bigint), public.poker_load(bigint), public.poker_act(bigint, text, int),
  public.poker_sit(bigint, int), public.poker_leave(bigint), public.poker_away(bigint, boolean), public.poker_rebuy(bigint), public.poker_stakes(bigint, int), public.poker_look(bigint, text, text)
  from public, anon;
grant execute on function public.poker_tick(bigint), public.poker_load(bigint), public.poker_act(bigint, text, int),
  public.poker_sit(bigint, int), public.poker_leave(bigint), public.poker_away(bigint, boolean), public.poker_rebuy(bigint), public.poker_stakes(bigint, int), public.poker_look(bigint, text, text)
  to authenticated;

do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'poker_tables') then
    alter publication supabase_realtime add table public.poker_tables;
  end if;
end $$;
