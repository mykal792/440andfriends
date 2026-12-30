-- 095: The practice poker table, shared by the league (owner, Dec 2026: "it'd be cool if someone could casually sit down with
-- another person and join them ... even if it's just for practice", "kick out one of the NFL players and just take their seat").
--
--   * ONE practice table (prac_tables). The first member in sets it up with 1-5 computer players (NFL players from the 440-data
--     library, keys bot1-bot5; names + faces in prac_tables.bots, so everybody sees the same guys). Anyone else takes an open
--     seat, or takes a computer player's seat (prac_sit kicks him out; his cards are folded).
--   * Play chips only, and walled off on purpose: its own tables and its own copy of the engine (049 / 050 / 092). Nothing here
--     reads or writes poker_tables, the bank, buy-ins, nights or stats. Only the pure card functions are shared (poker_best,
--     poker_score, poker_hand_name, poker_after, poker_rv). A rule change in the live engine or poker-practice.js goes here too.
--   * The computer players move here (prac_bot_move): each looks only at his own cards + the board, the same play as
--     poker-practice.js. Like the live table there's no timer: every open page calls prac_tick when a clock runs out.
--   * No hand starts unless a member is sitting in and on the page. Off the page 2 minutes = away, 10 = stood up (prac_sweep,
--     run by the open pages through prac_here). The last member out clears the table.
--   * prac_who() = who's practicing now (seen in the last 3 minutes), for the home page and the Card Table lobby.
-- Run after 094. Running it again is harmless.

create table if not exists public.prac_tables (
  id bigint primary key, name text not null default 'Practice table',
  sb int not null default 10, bb int not null default 20, buy_in int not null default 2000, seats int not null default 10,
  turn_s int not null default 30 check (turn_s between 10 and 300 or turn_s = 86400),
  felt text not null default 'green' check (felt ~ '^[a-z0-9-]{1,24}$'),
  back text not null default 'flag' check (back ~ '^[a-z0-9-]{1,40}$'),
  game text not null default 'holdem' check (game in ('holdem', 'omaha', 'draw', 'mixed')),
  mix_i int not null default -1, mix_left int not null default 0,
  bots jsonb not null default '{}'::jsonb,        -- {"bot1": {"name", "file"}, ...}
  hand_id bigint, button int, ver bigint not null default 0, updated_at timestamptz not null default now()
);
create table if not exists public.prac_seats (
  table_id bigint not null references public.prac_tables(id) on delete cascade,
  seat int not null check (seat between 0 and 9),
  member_key text not null,                       -- a member, or bot1-bot5 (so no foreign key)
  stack int not null check (stack >= 0),
  away boolean not null default false, gone boolean not null default false, away_at timestamptz,
  leaving boolean not null default false, seen_at timestamptz not null default now(),
  primary key (table_id, seat), unique (table_id, member_key)
);
create table if not exists public.prac_hands (
  id bigint generated always as identity primary key,
  table_id bigint not null references public.prac_tables(id) on delete cascade,
  n int not null, game text not null default 'holdem', board text[] not null, shown int not null default 0, drawn int not null default 0,
  button int not null, sb_seat int not null, bb_seat int not null,
  street text not null default 'preflop' check (street in ('preflop', 'flop', 'turn', 'river', 'draw', 'done')),
  cur_bet int not null default 0, min_raise int not null default 0, to_act int, deadline timestamptz, result jsonb
);
create table if not exists public.prac_players (
  hand_id bigint not null references public.prac_hands(id) on delete cascade,
  seat int not null, member_key text not null, hole text[] not null,
  bet int not null default 0, total int not null default 0, folded boolean not null default false, all_in boolean not null default false,
  acted boolean not null default false, last text, won int not null default 0,
  primary key (hand_id, seat)
);
create table if not exists public.prac_stats (    -- "This session": cleared when the last member leaves
  table_id bigint not null references public.prac_tables(id) on delete cascade, member_key text not null,
  hands int not null default 0, won int not null default 0, net bigint not null default 0, best int not null default 0,
  primary key (table_id, member_key)
);
alter table public.prac_tables enable row level security;
alter table public.prac_seats enable row level security;
alter table public.prac_hands enable row level security;
alter table public.prac_players enable row level security;
alter table public.prac_stats enable row level security;
revoke all on public.prac_tables, public.prac_seats, public.prac_hands, public.prac_players, public.prac_stats from public, anon, authenticated;
grant select on public.prac_tables to authenticated;       -- for Realtime only; nothing secret in it
drop policy if exists "members see the practice table" on public.prac_tables;
create policy "members see the practice table" on public.prac_tables for select to authenticated using (public.my_key() is not null);
insert into public.prac_tables (id) values (1) on conflict do nothing;

create or replace function public.prac_isbot(k text) returns boolean language sql immutable as $$ select k ~ '^bot[1-5]$' $$;
create or replace function public.prac_bump(tid bigint) returns void
language sql security definer set search_path = public as $$ update public.prac_tables set ver = ver + 1, updated_at = now() where id = tid $$;

-- ---------------------------------------------------------------- the engine (internal)
create or replace function public.prac_finish(hid bigint) returns void
language plpgsql security definer set search_path = public as $$
declare
  h public.prac_hands; t public.prac_tables; top int; second int; topseat int; lv int; prev int := 0; amt int; best bigint;
  nw int; share int; rem int; pot int; paid int := 0; lastw int[]; live int; showdown boolean; i int;
begin
  select * into h from public.prac_hands where id = hid for update;
  select * into t from public.prac_tables where id = h.table_id;
  -- a bet nobody matched goes back
  select total, seat into top, topseat from public.prac_players where hand_id = hid order by total desc, seat limit 1;
  select coalesce(max(total), 0) into second from public.prac_players where hand_id = hid and seat <> topseat;
  if top > second then
    update public.prac_players set total = total - (top - second), bet = greatest(0, bet - (top - second)) where hand_id = hid and seat = topseat;
    update public.prac_seats s set stack = s.stack + (top - second) from public.prac_players p
      where p.hand_id = hid and p.seat = topseat and s.table_id = t.id and s.seat = topseat and s.member_key = p.member_key;
  end if;
  select coalesce(sum(total), 0), count(*) filter (where not folded) into pot, live from public.prac_players where hand_id = hid;
  showdown := live > 1;
  if not showdown then
    update public.prac_players set won = pot where hand_id = hid and not folded;
  else
    for lv in select distinct total from public.prac_players where hand_id = hid and not folded and total > 0 order by total loop
      select coalesce(sum(least(total, lv) - least(total, prev)), 0) into amt from public.prac_players where hand_id = hid;
      select max(public.poker_best(h.game, hole, h.board)) into best from public.prac_players where hand_id = hid and not folded and total >= lv;
      lastw := array(select seat from public.prac_players where hand_id = hid and not folded and total >= lv
                       and public.poker_best(h.game, hole, h.board) = best order by public.poker_after(seat, h.button, t.seats));
      nw := cardinality(lastw); share := amt / nw; rem := amt % nw;
      for i in 1 .. nw loop
        update public.prac_players set won = won + share + case when i <= rem then 1 else 0 end where hand_id = hid and seat = lastw[i];
      end loop;
      paid := paid + amt; prev := lv;
    end loop;
    if pot > paid and lastw is not null then
      update public.prac_players set won = won + (pot - paid) where hand_id = hid and seat = lastw[1];
    end if;
  end if;
  update public.prac_seats s set stack = s.stack + p.won from public.prac_players p
    where p.hand_id = hid and s.table_id = t.id and s.seat = p.seat and s.member_key = p.member_key and p.won > 0;
  insert into public.prac_stats (table_id, member_key, hands, won, net, best)
    select t.id, member_key, 1, (won > 0)::int, won - total, case when won > total then won else 0 end from public.prac_players where hand_id = hid
  on conflict (table_id, member_key) do update set hands = prac_stats.hands + 1, won = prac_stats.won + excluded.won,
    net = prac_stats.net + excluded.net, best = greatest(prac_stats.best, excluded.best);
  update public.prac_hands set street = 'done', to_act = null,
    deadline = now() + case when showdown then interval '10 seconds' else interval '5 seconds' end,
    shown = case when showdown and h.game <> 'draw' then 5 else shown end,
    result = jsonb_build_object('pot', pot, 'showdown', showdown, 'winners', (
      select coalesce(jsonb_agg(jsonb_build_object('seat', seat, 'key', member_key, 'amt', won,
               'hand', case when showdown then public.poker_hand_name(public.poker_best(h.game, hole, h.board)) end) order by won desc), '[]'::jsonb)
      from public.prac_players where hand_id = hid and won > 0))
    where id = hid;
  delete from public.prac_seats where table_id = t.id and leaving;
  update public.prac_seats set stack = t.buy_in where table_id = t.id and public.prac_isbot(member_key) and stack < t.bb;   -- they always rebuy
end $$;

create or replace function public.prac_advance(hid bigint) returns void
language plpgsql security definer set search_path = public as $$
declare h public.prac_hands; t public.prac_tables; live int; can int; owe int; nxt int; k text;
begin
  loop
    select * into h from public.prac_hands where id = hid;
    select * into t from public.prac_tables where id = h.table_id;
    select count(*) filter (where not folded), count(*) filter (where not folded and not all_in),
           count(*) filter (where not folded and not all_in and bet < h.cur_bet)
      into live, can, owe from public.prac_players where hand_id = hid;
    if live <= 1 then perform public.prac_finish(hid); return; end if;
    nxt := null;
    if h.street = 'draw' then
      select seat, member_key into nxt, k from public.prac_players where hand_id = hid and not folded and not acted
        order by public.poker_after(seat, coalesce(h.to_act, h.button), t.seats) limit 1;
      if nxt is null then       -- draw done: the last betting round
        update public.prac_players set acted = false where hand_id = hid;
        if can <= 1 then perform public.prac_finish(hid); return; end if;
        update public.prac_hands set street = 'river', cur_bet = 0, min_raise = t.bb, to_act = button where id = hid;
        continue;
      end if;
    elsif not (can <= 1 and owe = 0) then
      select seat, member_key into nxt, k from public.prac_players
        where hand_id = hid and not folded and not all_in and (not acted or bet < h.cur_bet)
        order by public.poker_after(seat, coalesce(h.to_act, h.button), t.seats) limit 1;
    end if;
    if nxt is not null then     -- a computer player thinks 1.2 to 2.4 s (the page adds a little)
      update public.prac_hands set to_act = nxt, deadline = now() + make_interval(secs => case when public.prac_isbot(k) then 1.2 + random() * 1.2 else t.turn_s end)
        where id = hid;
      return;
    end if;
    if h.street = 'river' then perform public.prac_finish(hid); return; end if;
    update public.prac_players set bet = 0, acted = false, last = case when folded or all_in then last end where hand_id = hid;
    if h.game = 'draw' then
      update public.prac_hands set street = 'draw', cur_bet = 0, min_raise = t.bb, to_act = button where id = hid;
      continue;
    end if;
    if can <= 1 then            -- everyone's all in: turn the rest over
      update public.prac_hands set street = 'river', shown = 5, cur_bet = 0, to_act = null where id = hid;
      perform public.prac_finish(hid); return;
    end if;
    update public.prac_hands set street = case street when 'preflop' then 'flop' when 'flop' then 'turn' else 'river' end,
      shown = case street when 'preflop' then 3 when 'flop' then 4 else 5 end, cur_bet = 0, min_raise = t.bb, to_act = button where id = hid;
  end loop;
end $$;

-- a new hand: 2+ sitting in with chips, and at least one of them a member (they never play each other alone)
create or replace function public.prac_start(tid bigint) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  t public.prac_tables; ins int[]; cnt int; nh int; hole text[]; btn int; sbs int; bbs int; deck text[]; hid bigint; hn int; i int; s int; blind int; gm text;
begin
  select * into t from public.prac_tables where id = tid;
  ins := array(select seat from public.prac_seats where table_id = tid and stack > 0 and not away and not leaving order by seat);
  cnt := cardinality(ins);
  if cnt < 2 or not exists (select 1 from public.prac_seats where table_id = tid and stack > 0 and not away and not leaving and not public.prac_isbot(member_key)) then return false; end if;
  btn := (select x from unnest(ins) x order by public.poker_after(x, coalesce(t.button, -1), 10) limit 1);
  if cnt = 2 then sbs := btn; bbs := (select x from unnest(ins) x where x <> btn);
  else
    sbs := (select x from unnest(ins) x order by public.poker_after(x, btn, 10) limit 1);
    bbs := (select x from unnest(ins) x order by public.poker_after(x, sbs, 10) limit 1);
  end if;
  gm := t.game;
  if gm = 'mixed' then
    if t.mix_left <= 0 then t.mix_i := (t.mix_i + 1) % 3; t.mix_left := cnt; end if;
    gm := (array['holdem', 'omaha', 'draw'])[t.mix_i + 1];
    update public.prac_tables set mix_i = t.mix_i, mix_left = t.mix_left - 1 where id = tid;
  end if;
  deck := array(select r || su from unnest(string_to_array('2,3,4,5,6,7,8,9,T,J,Q,K,A', ',')) r cross join unnest(array['s', 'h', 'd', 'c']) su order by random());
  select coalesce(max(n), 0) + 1 into hn from public.prac_hands where table_id = tid;
  nh := case gm when 'omaha' then 4 when 'draw' then 5 else 2 end;
  insert into public.prac_hands (table_id, n, game, board, button, sb_seat, bb_seat, cur_bet, min_raise, to_act)
    values (tid, hn, gm, case when gm = 'draw' then deck[nh * cnt + 1 : 52] else deck[nh * cnt + 1 : nh * cnt + 5] end, btn, sbs, bbs, t.bb, t.bb, bbs) returning id into hid;
  i := 0;
  foreach s in array ins loop
    i := i + 1;
    hole := array(select deck[i + g * cnt] from generate_series(0, nh - 1) g);
    insert into public.prac_players (hand_id, seat, member_key, hole) select hid, s, member_key, hole from public.prac_seats where table_id = tid and seat = s;
  end loop;
  foreach s in array array[sbs, bbs] loop
    select least(stack, case when s = sbs then t.sb else t.bb end) into blind from public.prac_seats where table_id = tid and seat = s;
    update public.prac_seats set stack = stack - blind where table_id = tid and seat = s;
    update public.prac_players set bet = blind, total = blind, last = case when s = sbs then 'small blind' else 'big blind' end,
      all_in = (select stack = 0 from public.prac_seats where table_id = tid and seat = s) where hand_id = hid and seat = s;
  end loop;
  update public.prac_tables set hand_id = hid, button = btn where id = tid;
  delete from public.prac_hands where table_id = tid and id < hid - 5;      -- nothing here is kept
  perform public.prac_advance(hid);
  return true;
end $$;

-- the player up makes a move (a member through prac_act, a computer player through prac_bot_move)
create or replace function public.prac_do(hid bigint, act text, amt int) returns void
language plpgsql security definer set search_path = public as $$
declare h public.prac_hands; p public.prac_players; st int; x int := 0; lbl text; maxto int; inc int;
begin
  select * into h from public.prac_hands where id = hid;
  select * into p from public.prac_players where hand_id = hid and seat = h.to_act;
  select stack into st from public.prac_seats where table_id = h.table_id and seat = p.seat and member_key = p.member_key;
  if h.street = 'draw' then raise exception 'Pick the cards to throw away first.'; end if;
  if act = 'fold' then
    update public.prac_players set folded = true, acted = true, last = 'fold' where hand_id = hid and seat = p.seat;
  elsif act = 'check' then
    if p.bet < h.cur_bet then raise exception 'You can''t check. It''s % to call.', public.poker_usd(h.cur_bet - p.bet); end if;
    lbl := 'check';
  elsif act = 'call' then
    x := least(h.cur_bet - p.bet, st);
    lbl := case when x <= 0 then 'check' when x = st then 'all in' else 'call ' || x end;
  elsif act = 'raise' then
    maxto := p.bet + st;
    if h.game = 'omaha' then maxto := least(maxto, h.cur_bet + (select sum(total) from public.prac_players where hand_id = hid) + (h.cur_bet - p.bet)); end if;
    if amt is null then raise exception 'How much?'; end if;
    amt := least(amt, maxto);
    if amt <= h.cur_bet then raise exception 'A raise has to be more than %.', public.poker_usd(h.cur_bet); end if;
    if amt < h.cur_bet + h.min_raise and amt < p.bet + st then
      raise exception 'The smallest % is to %.', case when h.cur_bet = 0 then 'bet' else 'raise' end, public.poker_usd(h.cur_bet + h.min_raise);
    end if;
    inc := amt - h.cur_bet; x := amt - p.bet;
    lbl := case when amt = p.bet + st then 'all in' when h.cur_bet = 0 then 'bet ' || amt else 'raise to ' || amt end;
    update public.prac_hands set cur_bet = amt, min_raise = greatest(min_raise, inc) where id = hid;
    update public.prac_players set acted = false where hand_id = hid and seat <> p.seat and not folded and not all_in;
  else raise exception 'Fold, check, call or raise.'; end if;
  if act <> 'fold' then
    x := greatest(x, 0);
    update public.prac_seats set stack = stack - x where table_id = h.table_id and seat = p.seat;
    update public.prac_players set bet = bet + x, total = total + x, acted = true, last = lbl, all_in = (st - x = 0) where hand_id = hid and seat = p.seat;
  end if;
  perform public.prac_advance(hid);
end $$;

create or replace function public.prac_swap(hid bigint, idx int[]) returns void
language plpgsql security definer set search_path = public as $$
declare h public.prac_hands; p public.prac_players; nd int; i int; newh text[]; pile text[]; muck text[];
begin
  select * into h from public.prac_hands where id = hid;
  select * into p from public.prac_players where hand_id = hid and seat = h.to_act;
  idx := array(select distinct x from unnest(coalesce(idx, '{}'::int[])) x where x between 1 and cardinality(p.hole) order by x);
  nd := cardinality(idx);
  if nd > 3 then raise exception 'You can throw away up to 3.'; end if;
  newh := p.hole; pile := h.board;
  if h.drawn + nd > cardinality(pile) then      -- out of cards: shuffle in what's been thrown away or folded
    muck := array(select r || su from unnest(string_to_array('2,3,4,5,6,7,8,9,T,J,Q,K,A', ',')) r cross join unnest(array['s','h','d','c']) su
                  where r || su <> all (pile[h.drawn + 1 : cardinality(pile)])
                    and not exists (select 1 from public.prac_players q where q.hand_id = hid and not q.folded and r || su = any (q.hole)) order by random());
    pile := pile || muck;
  end if;
  for i in 1 .. nd loop newh[idx[i]] := pile[h.drawn + i]; end loop;
  update public.prac_hands set board = pile, drawn = drawn + nd where id = hid;
  update public.prac_players set hole = newh, acted = true, last = case nd when 0 then 'stands pat' else 'drew ' || nd end where hand_id = hid and seat = p.seat;
  perform public.prac_advance(hid);
end $$;

-- how often this hand wins, from his own cards + the board only (Monte Carlo; Omaha scores 60 hands a time, so fewer and one rival at a time)
create or replace function public.prac_equity(game text, hole text[], board text[], opp int) returns numeric
language plpgsql volatile set search_path = public as $$
declare rest text[]; c text[]; b text[]; nh int := cardinality(hole); nb int := case when game = 'draw' then 0 else 5 - cardinality(board) end;
  o int := case when game = 'omaha' then 1 else opp end; sims int := case when game = 'omaha' then 14 else 48 end;
  i int; j int; mine bigint; s bigint; best bigint; ties int; win numeric := 0;
begin
  rest := array(select r || su from unnest(string_to_array('2,3,4,5,6,7,8,9,T,J,Q,K,A', ',')) r cross join unnest(array['s','h','d','c']) su where r || su <> all (hole || board));
  for i in 1 .. sims loop
    c := array(select x from unnest(rest) x order by random() limit nb + nh * o);
    b := board || c[1 : nb];
    mine := public.poker_best(game, hole, b); best := 0; ties := 0;
    for j in 0 .. o - 1 loop
      s := public.poker_best(game, c[nb + j * nh + 1 : nb + (j + 1) * nh], b);
      if s > mine then best := s; exit; elsif s = mine then ties := ties + 1; end if;
    end loop;
    if best <= mine then win := win + 1.0 / (ties + 1); end if;
  end loop;
  return case when game = 'omaha' then power(win / sims, opp) else win / sims end;
end $$;

create or replace function public.prac_bot_move(hid bigint) returns void
language plpgsql security definer set search_path = public as $$
declare h public.prac_hands; t public.prac_tables; p public.prac_players; st int; tocall int; pot int; opp int; e numeric; edge numeric;
  r float := random(); canraise boolean; odd int; n int; frac float := null; want int;
begin
  select * into h from public.prac_hands where id = hid;
  select * into t from public.prac_tables where id = h.table_id;
  select * into p from public.prac_players where hand_id = hid and seat = h.to_act;
  if h.street = 'draw' then      -- keep pairs and better, or four to a flush; else throw the 3 lowest loose cards
    n := (public.poker_score(p.hole) / 759375)::int;
    if n >= 4 then perform public.prac_swap(hid, '{}'); return; end if;
    if n < 2 then
      select i into odd from generate_series(1, 5) i where (select count(*) from unnest(p.hole) c where right(c, 1) = right(p.hole[i], 1)) = 1
        and exists (select 1 from unnest(p.hole) c group by right(c, 1) having count(*) = 4);
      if odd is not null then perform public.prac_swap(hid, array[odd]); return; end if;
    end if;
    perform public.prac_swap(hid, array(select i from generate_series(1, 5) i where (select count(*) from unnest(p.hole) c where left(c, 1) = left(p.hole[i], 1)) = 1
      order by public.poker_rv(p.hole[i]) limit 3));
    return;
  end if;
  select stack into st from public.prac_seats where table_id = t.id and seat = p.seat and member_key = p.member_key;
  tocall := least(h.cur_bet - p.bet, st);
  select sum(total), count(*) filter (where not folded and seat <> p.seat), bool_or(not folded and not all_in and seat <> p.seat) and st > tocall
    into pot, opp, canraise from public.prac_players where hand_id = hid;
  e := public.prac_equity(h.game, p.hole, case when h.game = 'draw' then '{}'::text[] else h.board[1 : h.shown] end, greatest(opp, 1));
  edge := e * (opp + 1);          -- 1 = an average hand
  if edge > 1.9 and canraise and r < 0.8 then frac := 0.6 + random() * 0.5;
  elsif edge > 1.35 and canraise and r < 0.35 then frac := 0.5;
  elsif tocall = 0 then
    if canraise and r < 0.07 then frac := 0.5; else perform public.prac_do(hid, 'check', null); return; end if;     -- a little bluff now and then
  end if;
  if frac is not null then
    want := h.cur_bet + greatest(h.min_raise, round((pot + tocall) * frac / t.sb)::int * t.sb);
    perform public.prac_do(hid, 'raise', least(want, p.bet + st));
  elsif e > tocall::numeric / (pot + tocall) * 1.1 or (tocall <= t.bb and edge > 0.7) or r < 0.04 then perform public.prac_do(hid, 'call', null);
  else perform public.prac_do(hid, 'fold', null); end if;
end $$;

-- his seat opens up now. In a live hand his cards fold first; all in = he stays until it ends (a computer player just goes).
create or replace function public.prac_out(tid bigint, k text) returns void
language plpgsql security definer set search_path = public as $$
declare h public.prac_hands; p public.prac_players; live int;
begin
  select hh.* into h from public.prac_hands hh join public.prac_tables t on t.hand_id = hh.id where t.id = tid;
  if h.id is not null and h.street <> 'done' then
    select * into p from public.prac_players where hand_id = h.id and member_key = k and not folded;
    if p.seat is not null then
      if p.all_in and not public.prac_isbot(k) then update public.prac_seats set leaving = true where table_id = tid and member_key = k; return; end if;
      update public.prac_players set folded = true, acted = true, last = 'fold' where hand_id = h.id and seat = p.seat;
    end if;
  end if;
  delete from public.prac_seats where table_id = tid and member_key = k;
  if p.seat is not null then
    select count(*) into live from public.prac_players where hand_id = h.id and not folded;
    if live <= 1 or h.to_act = p.seat then perform public.prac_advance(h.id); end if;
  end if;
end $$;

-- nobody from the league left: clear it for the next guy
create or replace function public.prac_clear(tid bigint) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.prac_seats where table_id = tid and not public.prac_isbot(member_key)) then return false; end if;
  update public.prac_tables set hand_id = null, button = null, mix_i = -1, mix_left = 0 where id = tid;
  delete from public.prac_seats where table_id = tid;
  delete from public.prac_hands where table_id = tid;
  delete from public.prac_stats where table_id = tid;
  return true;
end $$;

create or replace function public.prac_sweep(tid bigint) returns void
language plpgsql security definer set search_path = public as $$
declare s record; moved boolean := false;
begin
  perform 1 from public.prac_tables where id = tid for update;
  update public.prac_seats set away = true, gone = true where table_id = tid and not public.prac_isbot(member_key) and not away and not leaving and seen_at < now() - interval '2 minutes';
  moved := found;
  update public.prac_seats set away_at = now() where table_id = tid and away and away_at is null;
  update public.prac_seats set away_at = null, gone = false where table_id = tid and not away and (away_at is not null or gone);
  -- a table with no clock doesn't wait on a guy who shut the page
  update public.prac_hands h set deadline = now() from public.prac_tables t, public.prac_seats st, public.prac_players p
    where t.id = tid and h.id = t.hand_id and h.street <> 'done' and p.hand_id = h.id and p.seat = h.to_act
      and st.table_id = tid and st.member_key = p.member_key and st.gone and h.deadline > now();
  for s in select member_key from public.prac_seats where table_id = tid and not public.prac_isbot(member_key) and not leaving
             and (away_at < now() - interval '10 minutes' or seen_at < now() - interval '10 minutes') loop
    perform public.prac_out(tid, s.member_key); moved := true;
  end loop;
  if moved then perform public.prac_clear(tid); perform public.prac_bump(tid); end if;
end $$;

-- ---------------------------------------------------------------- what the page calls
create or replace function public.prac_tick(tid bigint) returns void
language plpgsql security definer set search_path = public as $$
declare t public.prac_tables; h public.prac_hands; p public.prac_players; moved boolean := false; i int := 0;
begin
  if public.my_key() is null then return; end if;
  select * into t from public.prac_tables where id = tid for update;
  if t.id is null then return; end if;
  loop
    i := i + 1; exit when i > 12;
    select * into h from public.prac_hands where id = t.hand_id;
    if h.id is not null and h.street <> 'done' then
      exit when h.deadline is null or h.deadline > now() or h.to_act is null;
      select * into p from public.prac_players where hand_id = h.id and seat = h.to_act;
      if public.prac_isbot(p.member_key) then perform public.prac_bot_move(h.id); moved := true; continue; end if;
      if h.street = 'draw' then update public.prac_players set acted = true, last = 'stands pat' where hand_id = h.id and seat = p.seat;
      elsif p.bet >= h.cur_bet then update public.prac_players set acted = true, last = 'check' where hand_id = h.id and seat = p.seat;
      else update public.prac_players set folded = true, acted = true, last = 'fold' where hand_id = h.id and seat = p.seat; end if;
      update public.prac_seats set away = true where table_id = tid and seat = p.seat and member_key = p.member_key;
      perform public.prac_advance(h.id);
      moved := true;
    else
      exit when h.id is not null and h.deadline > now();
      if public.prac_clear(tid) then moved := moved or h.id is not null; exit; end if;      -- the last member was all in and leaving
      exit when not public.prac_start(tid);
      moved := true;
      exit;
    end if;
  end loop;
  if moved then perform public.prac_bump(tid); end if;
end $$;

-- "still here" from every open practice page, sitting or not: runs the idle sweep too
create or replace function public.prac_here(tid bigint) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); back boolean;
begin
  if me is null then return; end if;
  update public.prac_seats set seen_at = now() where table_id = tid and member_key = me;
  update public.prac_seats set away = false, gone = false, away_at = null where table_id = tid and member_key = me and away and gone returning true into back;
  perform public.prac_sweep(tid);
  if back then perform public.prac_bump(tid); end if;
end $$;

create or replace function public.prac_who() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.my_key() is null then null else (
    select jsonb_build_object('game', t.game, 'buy_in', t.buy_in,
      'keys', coalesce((select jsonb_agg(member_key order by seat) from public.prac_seats where table_id = t.id and not public.prac_isbot(member_key)
                          and seen_at > now() - interval '3 minutes'), '[]'::jsonb),
      'bots', (select count(*) from public.prac_seats where table_id = t.id and public.prac_isbot(member_key)))
    from public.prac_tables t where t.id = 1) end
$$;

create or replace function public.prac_load(tid bigint) returns jsonb
language sql stable security definer set search_path = public as $$
  with me as (select public.my_key() k), t as (select * from public.prac_tables where id = tid),
  h as (select hh.* from public.prac_hands hh, t where hh.id = t.hand_id)
  select case when (select k from me) is null then null else jsonb_build_object(
    'now', now(), 'me', (select k from me), 'practice', true,
    'table', (select jsonb_build_object('id', id, 'name', name, 'sb', sb, 'bb', bb, 'buy_in', buy_in, 'seats', seats, 'turn_s', turn_s, 'game', game,
                'felt', felt, 'back', back, 'ver', ver, 'mix_i', mix_i, 'mix_left', mix_left, 'fun', true) from t),
    'bots', (select bots from t),
    'seats', (select coalesce(jsonb_agg(jsonb_build_object('seat', seat, 'key', member_key, 'stack', stack, 'away', away, 'leaving', leaving) order by seat), '[]'::jsonb)
                from public.prac_seats where table_id = tid),
    'hand', (select jsonb_build_object('id', h.id, 'n', h.n, 'game', h.game, 'street', h.street, 'button', h.button, 'sb', h.sb_seat, 'bb', h.bb_seat,
                'cur_bet', h.cur_bet, 'min_raise', h.min_raise, 'to_act', h.to_act, 'deadline', h.deadline, 'result', h.result,
                'board', case when h.game = 'draw' then '[]'::jsonb else to_jsonb(h.board[1 : h.shown]) end,
                'pot', (select coalesce(sum(total), 0) from public.prac_players where hand_id = h.id),
                'players', (select jsonb_agg(jsonb_build_object('seat', p.seat, 'key', p.member_key, 'bet', p.bet, 'total', p.total,
                   'folded', p.folded, 'all_in', p.all_in, 'last', p.last, 'won', p.won,
                   'cards', case when p.member_key = (select k from me) or (h.street = 'done' and (h.result ->> 'showdown')::boolean and not p.folded) then to_jsonb(p.hole) end,
                   'hand', case when h.street = 'done' and (h.result ->> 'showdown')::boolean and not p.folded then public.poker_hand_name(public.poker_best(h.game, p.hole, h.board))
                                when p.member_key = (select k from me) and (h.game = 'draw' or h.shown >= 3) then public.poker_hand_name(public.poker_best(h.game, p.hole, h.board[1 : h.shown])) end
                 ) order by p.seat) from public.prac_players p where p.hand_id = h.id)) from h),
    'night', '', 'money', '[]'::jsonb, 'bank', '[]'::jsonb, 'moves', '[]'::jsonb,
    'stats', (select coalesce(jsonb_agg(jsonb_build_object('key', member_key, 'hands', hands, 'won', won, 'net', net, 'best', best) order by net desc), '[]'::jsonb)
                from public.prac_stats where table_id = tid)
  ) end
$$;

-- locks the table and checks it's this member's turn; returns the hand
create or replace function public.prac_my_turn(tid bigint) returns bigint
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); h public.prac_hands;
begin
  perform 1 from public.prac_tables where id = tid for update;
  select hh.* into h from public.prac_hands hh join public.prac_tables t on t.hand_id = hh.id where t.id = tid;
  if me is null or h.id is null or h.street = 'done' then raise exception 'No hand going.'; end if;
  if not exists (select 1 from public.prac_players where hand_id = h.id and seat = h.to_act and member_key = me) then raise exception 'It''s not your turn.'; end if;
  update public.prac_seats set away = false, gone = false, away_at = null, seen_at = now() where table_id = tid and member_key = me;
  return h.id;
end $$;
create or replace function public.prac_act(tid bigint, act text, amt int default null) returns void
language plpgsql security definer set search_path = public as $$
begin perform public.prac_do(public.prac_my_turn(tid), act, amt); perform public.prac_bump(tid); end $$;
create or replace function public.prac_draw(tid bigint, idx int[]) returns void
language plpgsql security definer set search_path = public as $$
declare hid bigint := public.prac_my_turn(tid);
begin
  if (select street from public.prac_hands where id = hid) <> 'draw' then raise exception 'It''s not the draw.'; end if;
  perform public.prac_swap(hid, idx); perform public.prac_bump(tid);
end $$;

-- a computer player pulls up a chair, spread round the table
create or replace function public.prac_bot_in(tid bigint) returns boolean
language plpgsql security definer set search_path = public as $$
declare s int; k text;
begin
  select x into s from unnest(array[2, 8, 5, 3, 7, 1, 9, 4, 6, 0]) with ordinality q(x, o)
    where not exists (select 1 from public.prac_seats where table_id = tid and seat = x) order by o limit 1;
  select 'bot' || i into k from generate_series(1, 5) i where not exists (select 1 from public.prac_seats where table_id = tid and member_key = 'bot' || i) order by i limit 1;
  if s is null or k is null then return false; end if;
  insert into public.prac_seats (table_id, seat, member_key, stack) select tid, s, k, buy_in from public.prac_tables where id = tid;
  return true;
end $$;

create or replace function public.prac_open(tid bigint, g text, cents int, bb_cents int, felt_key text, back_key text, turn int, bots int, faces jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); bbv int; f jsonb;
begin
  if me is null then raise exception 'Log in to play.'; end if;
  perform public.prac_sweep(tid);
  if not public.prac_clear(tid) then raise exception 'Someone just sat down. Pull up a chair.'; end if;
  if g is null or g not in ('holdem', 'omaha', 'draw', 'mixed') then raise exception 'Pick a game.'; end if;
  if cents is null or cents < 100 or cents > 1000000 then raise exception 'Pick a buy-in from $1 to $10,000.'; end if;
  if turn is null or not (turn between 10 and 300 or turn = 86400) then raise exception 'Pick a clock from 10 seconds to 5 minutes, or no clock.'; end if;
  -- only plain names and library file names are kept
  select coalesce(jsonb_object_agg(k, jsonb_build_object('name', left(v ->> 'name', 40), 'file', v ->> 'file')), '{}'::jsonb) into f
    from jsonb_each(case when jsonb_typeof(faces) = 'object' then faces else '{}'::jsonb end) e(k, v)
    where public.prac_isbot(k) and v ->> 'name' is not null and v ->> 'file' ~ '^[A-Za-z0-9_-]+(/[A-Za-z0-9_-]+)*\.svg$' and length(v ->> 'file') < 120;
  bbv := public.poker_bb_ok(cents, coalesce(bb_cents, round(cents / 100.0)::int));
  update public.prac_tables set game = g, buy_in = cents, bb = bbv, sb = greatest(1, bbv / 2), turn_s = turn, bots = f,
    felt = coalesce(nullif(felt_key, ''), felt), back = coalesce(nullif(back_key, ''), back) where id = tid;
  insert into public.prac_seats (table_id, seat, member_key, stack) values (tid, 0, me, cents);
  for i in 1 .. least(greatest(coalesce(prac_open.bots, 3), 1), 5) loop perform public.prac_bot_in(tid); end loop;
  perform public.prac_bump(tid);
end $$;

-- an open seat, or a computer player's: he's out and it's yours (dealt in next hand)
create or replace function public.prac_sit(tid bigint, s int) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); t public.prac_tables; k text;
begin
  select * into t from public.prac_tables where id = tid for update;
  if me is null or t.id is null then raise exception 'Log in to play.'; end if;
  if s is null or s < 0 or s >= t.seats then raise exception 'Pick a seat.'; end if;
  if exists (select 1 from public.prac_seats where table_id = tid and member_key = me) then raise exception 'You''re already sitting.'; end if;
  if not exists (select 1 from public.prac_seats where table_id = tid and not public.prac_isbot(member_key)) then raise exception 'That game just ended. Set up a new one.'; end if;
  select member_key into k from public.prac_seats where table_id = tid and seat = s;
  if k is not null then
    if not public.prac_isbot(k) then raise exception 'That seat is taken.'; end if;
    perform public.prac_out(tid, k);
  end if;
  insert into public.prac_seats (table_id, seat, member_key, stack) values (tid, s, me, t.buy_in);
  perform public.prac_bump(tid);
end $$;

create or replace function public.prac_leave(tid bigint) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key();
begin
  perform 1 from public.prac_tables where id = tid for update;
  if not exists (select 1 from public.prac_seats where table_id = tid and member_key = me) then return; end if;
  -- the last member out doesn't wait for the computer players to finish the hand
  if not exists (select 1 from public.prac_seats where table_id = tid and member_key <> me and not public.prac_isbot(member_key)) then
    delete from public.prac_seats where table_id = tid and member_key = me;
  else perform public.prac_out(tid, me); end if;
  perform public.prac_clear(tid);
  perform public.prac_bump(tid);
end $$;

create or replace function public.prac_away(tid bigint, on_off boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform 1 from public.prac_tables where id = tid for update;
  update public.prac_seats set away = coalesce(on_off, true), gone = false, away_at = case when coalesce(on_off, true) then now() end, seen_at = now()
    where table_id = tid and member_key = public.my_key();
  perform public.prac_bump(tid);
end $$;

create or replace function public.prac_rebuy(tid bigint) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); t public.prac_tables; st int;
begin
  select * into t from public.prac_tables where id = tid for update;
  select stack into st from public.prac_seats where table_id = tid and member_key = me;
  if st is null then raise exception 'Take a seat first.'; end if;
  if st >= t.bb then raise exception 'You still have chips.'; end if;
  if exists (select 1 from public.prac_hands h join public.prac_players p on p.hand_id = h.id where h.id = t.hand_id and h.street <> 'done' and p.member_key = me and not p.folded) then
    raise exception 'Wait for this hand to finish.'; end if;
  update public.prac_seats set stack = stack + t.buy_in, away = false, gone = false, away_at = null where table_id = tid and member_key = me;
  perform public.prac_bump(tid);
end $$;

-- the settings: anyone sitting there can change them (it's practice), from the next hand on
create or replace function public.prac_mine(tid bigint) returns public.prac_tables
language plpgsql security definer set search_path = public as $$
declare t public.prac_tables;
begin
  select * into t from public.prac_tables where id = tid for update;
  if not exists (select 1 from public.prac_seats where table_id = tid and member_key = public.my_key()) then raise exception 'Take a seat first.'; end if;
  return t;
end $$;
create or replace function public.prac_game(tid bigint, g text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.prac_mine(tid);
  if g is null or g not in ('holdem', 'omaha', 'draw', 'mixed') then raise exception 'Pick a game.'; end if;
  update public.prac_tables set game = g, mix_i = -1, mix_left = 0 where id = tid; perform public.prac_bump(tid);
end $$;
create or replace function public.prac_look(tid bigint, felt_key text, back_key text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.prac_mine(tid);
  update public.prac_tables set felt = coalesce(nullif(felt_key, ''), felt), back = coalesce(nullif(back_key, ''), back) where id = tid; perform public.prac_bump(tid);
end $$;
create or replace function public.prac_stakes(tid bigint, cents int) returns void
language plpgsql security definer set search_path = public as $$
declare t public.prac_tables := public.prac_mine(tid); bbv int;
begin
  if cents is null or cents < 100 or cents > 1000000 then raise exception 'Pick a buy-in from $1 to $10,000.'; end if;
  bbv := public.poker_bb_ok(cents, round(cents * t.bb::numeric / t.buy_in)::int);
  update public.prac_tables set buy_in = cents, bb = bbv, sb = greatest(1, bbv / 2) where id = tid; perform public.prac_bump(tid);
end $$;
create or replace function public.prac_blinds(tid bigint, bb_cents int) returns void
language plpgsql security definer set search_path = public as $$
declare t public.prac_tables := public.prac_mine(tid); bbv int := public.poker_bb_ok(t.buy_in, coalesce(bb_cents, t.bb));
begin
  update public.prac_tables set bb = bbv, sb = greatest(1, bbv / 2) where id = tid; perform public.prac_bump(tid);
end $$;
create or replace function public.prac_clock(tid bigint, secs int) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.prac_mine(tid);
  if secs is null or not (secs between 10 and 300 or secs = 86400) then raise exception 'Pick a clock from 10 seconds to 5 minutes, or no clock.'; end if;
  update public.prac_tables set turn_s = secs where id = tid; perform public.prac_bump(tid);
end $$;
create or replace function public.prac_bot_add(tid bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.prac_mine(tid);
  if not public.prac_bot_in(tid) then raise exception 'No room for another one.'; end if;
  perform public.prac_bump(tid);
end $$;
create or replace function public.prac_bot_drop(tid bigint) returns void
language plpgsql security definer set search_path = public as $$
declare k text;
begin
  perform public.prac_mine(tid);
  select member_key into k from public.prac_seats where table_id = tid and public.prac_isbot(member_key) order by member_key desc limit 1;
  if k is not null then perform public.prac_out(tid, k); perform public.prac_bump(tid); end if;
end $$;

-- nobody calls the inside pieces from the site; members call the rest
do $$ declare f record; begin
  for f in select p.oid::regprocedure::text sig, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'prac\_%' loop
    execute 'revoke execute on function ' || f.sig || ' from public, anon, authenticated';
    if f.proname in ('prac_tick', 'prac_here', 'prac_who', 'prac_load', 'prac_act', 'prac_draw', 'prac_open', 'prac_sit', 'prac_leave', 'prac_away', 'prac_rebuy',
                     'prac_game', 'prac_look', 'prac_stakes', 'prac_blinds', 'prac_clock', 'prac_bot_add', 'prac_bot_drop') then
      execute 'grant execute on function ' || f.sig || ' to authenticated';
    end if;
  end loop;
end $$;
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'prac_tables') then
    alter publication supabase_realtime add table public.prac_tables;
  end if;
end $$;
