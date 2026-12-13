-- 049: Hold'em gets two more games, picked per table in Table settings (poker_game):
--   * 'omaha'  = Pot-Limit Omaha: four hole cards, a hand uses EXACTLY two of them + three from the board
--                (poker_best -> poker_score_omaha); a raise can't be more than the pot.
--   * 'draw'   = Five-Card Draw: five hole cards, a betting round, then the draw (street 'draw': each player in
--                turn throws away up to 3 through poker_draw(), new cards come off the rest of the deck kept in
--                poker_hands.board, never shown), then a last betting round and the showdown.
-- Hold'em ('holdem') stays the default. A change starts with the next hand (each hand keeps its own game).
-- Run after 048. Running it again is harmless.

alter table public.poker_tables add column if not exists game text not null default 'holdem';
alter table public.poker_tables drop constraint if exists poker_tables_game_check;
alter table public.poker_tables add constraint poker_tables_game_check check (game in ('holdem', 'omaha', 'draw'));
alter table public.poker_hands add column if not exists game text not null default 'holdem';
alter table public.poker_hands add column if not exists drawn int not null default 0;      -- cards taken off the draw pile
alter table public.poker_hands drop constraint if exists poker_hands_street_check;
alter table public.poker_hands add constraint poker_hands_street_check check (street in ('preflop', 'flop', 'turn', 'river', 'draw', 'done'));

-- Omaha: the best hand from exactly two hole cards + three board cards
create or replace function public.poker_score_omaha(hole text[], board text[]) returns bigint
language plpgsql immutable as $$
declare best bigint := 0; a int; b int; x int; y int; z int; nb int := cardinality(board); s bigint;
begin
  if nb < 3 then return public.poker_score(hole[1:2] || board); end if;
  for a in 1 .. cardinality(hole) - 1 loop for b in a + 1 .. cardinality(hole) loop
    for x in 1 .. nb - 2 loop for y in x + 1 .. nb - 1 loop for z in y + 1 .. nb loop
      s := public.poker_score(array[hole[a], hole[b], board[x], board[y], board[z]]);
      if s > best then best := s; end if;
    end loop; end loop; end loop;
  end loop; end loop;
  return best;
end $$;

-- a player's best hand in this game (board = the cards turned so far; ignored for draw)
create or replace function public.poker_best(game text, hole text[], board text[]) returns bigint
language sql immutable as $$
  select case game when 'omaha' then public.poker_score_omaha(hole, board[1:5])
                   when 'draw'  then public.poker_score(hole)
                   else public.poker_score(hole || board[1:5]) end
$$;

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
      select max(public.poker_best(h.game, hole, h.board)) into best from public.poker_players where hand_id = hid and not folded and total >= lv;
      lastw := array(select seat from public.poker_players where hand_id = hid and not folded and total >= lv
                       and public.poker_best(h.game, hole, h.board) = best order by public.poker_after(seat, h.button, t.seats));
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
    shown = case when showdown and h.game <> 'draw' then 5 else shown end,
    result = jsonb_build_object('pot', pot, 'showdown', showdown, 'winners', (
      select coalesce(jsonb_agg(jsonb_build_object('seat', seat, 'key', member_key, 'amt', won,
               'hand', case when showdown then public.poker_hand_name(public.poker_best(h.game, hole, h.board)) end) order by won desc), '[]'::jsonb)
      from public.poker_players where hand_id = hid and won > 0))
    where id = hid;

  insert into public.poker_buyins (table_id, member_key, kind, amt)
    select t.id, member_key, 'cash', stack from public.poker_seats where table_id = t.id and leaving;
  delete from public.poker_seats where table_id = t.id and leaving;
end $$;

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
    if h.street = 'draw' then
      -- the draw: everyone still in (all-in too) swaps once, in order
      select p.seat, s.leaving into nxt, lv from public.poker_players p
        left join public.poker_seats s on s.table_id = t.id and s.seat = p.seat and s.member_key = p.member_key
        where p.hand_id = hid and not p.folded and not p.acted
        order by public.poker_after(p.seat, coalesce(h.to_act, h.button), t.seats) limit 1;
      if nxt is not null then
        if coalesce(lv, true) then
          update public.poker_players set acted = true, last = 'stands pat' where hand_id = hid and seat = nxt;
          update public.poker_hands set to_act = nxt where id = hid;
          continue;
        end if;
        update public.poker_hands set to_act = nxt, deadline = now() + make_interval(secs => t.turn_s) where id = hid;
        return;
      end if;
      -- draw done: the last betting round
      update public.poker_players set acted = false where hand_id = hid;
      if can <= 1 then perform public.poker_finish(hid); return; end if;
      update public.poker_hands set street = 'river', cur_bet = 0, min_raise = t.bb, to_act = button where id = hid;
      continue;
    elsif not (can <= 1 and owe = 0) then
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
    if h.game = 'draw' then      -- after the first round comes the draw (all-ins draw too)
      update public.poker_players set acted = false where hand_id = hid;
      update public.poker_hands set street = 'draw', cur_bet = 0, min_raise = t.bb, to_act = button where id = hid;
      continue;
    end if;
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

create or replace function public.poker_start(tid bigint) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  t public.poker_tables; ins int[]; cnt int; nh int; hole text[]; btn int; sbs int; bbs int; deck text[]; hid bigint; hn int; i int; s int; blind int;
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
  nh := case t.game when 'omaha' then 4 when 'draw' then 5 else 2 end;
  -- board = the five community cards; for draw it's the rest of the deck (the draw pile), never shown
  insert into public.poker_hands (table_id, n, game, board, button, sb_seat, bb_seat, cur_bet, min_raise, to_act)
    values (tid, hn, t.game, case when t.game = 'draw' then deck[nh * cnt + 1 : 52] else deck[nh * cnt + 1 : nh * cnt + 5] end,
            btn, sbs, bbs, t.bb, t.bb, bbs) returning id into hid;
  i := 0;
  foreach s in array ins loop
    i := i + 1;
    hole := array(select deck[i + g * cnt] from generate_series(0, nh - 1) g);
    insert into public.poker_players (hand_id, seat, member_key, hole, start_stack)
      select hid, s, member_key, hole, stack from public.poker_seats where table_id = tid and seat = s;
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
      if h.street = 'draw' then
        update public.poker_players set acted = true, last = 'stands pat' where hand_id = h.id and seat = p.seat;
      elsif p.bet >= h.cur_bet then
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

create or replace function public.poker_load(tid bigint) returns jsonb
language sql stable security definer set search_path = public as $$
  with me as (select public.my_key() k),
  t as (select * from public.poker_tables where id = tid),
  h as (select hh.* from public.poker_hands hh, t where hh.id = t.hand_id)
  select case when (select k from me) is null then null else jsonb_build_object(
    'now', now(), 'me', (select k from me),
    'table', (select jsonb_build_object('id', id, 'name', name, 'sb', sb, 'bb', bb, 'buy_in', buy_in, 'seats', seats,
                'turn_s', turn_s, 'game', game, 'felt', felt, 'back', back, 'ver', ver) from t),
    'seats', (select coalesce(jsonb_agg(jsonb_build_object('seat', seat, 'key', member_key, 'stack', stack,
                'away', away, 'leaving', leaving) order by seat), '[]'::jsonb) from public.poker_seats where table_id = tid),
    'hand', (select jsonb_build_object('id', h.id, 'n', h.n, 'game', h.game, 'street', h.street, 'button', h.button, 'sb', h.sb_seat, 'bb', h.bb_seat,
                'cur_bet', h.cur_bet, 'min_raise', h.min_raise, 'to_act', h.to_act, 'deadline', h.deadline, 'result', h.result,
                'board', case when h.game = 'draw' then '[]'::jsonb else to_jsonb(h.board[1 : h.shown]) end,
                'pot', (select coalesce(sum(total), 0) from public.poker_players where hand_id = h.id),
                'players', (select jsonb_agg(jsonb_build_object('seat', p.seat, 'key', p.member_key, 'bet', p.bet, 'total', p.total,
                   'folded', p.folded, 'all_in', p.all_in, 'last', p.last, 'won', p.won,
                   'cards', case when p.member_key = (select k from me)
                                   or (h.street = 'done' and (h.result ->> 'showdown')::boolean and not p.folded) then to_jsonb(p.hole) end,
                   'hand', case when h.street = 'done' and (h.result ->> 'showdown')::boolean and not p.folded
                                then public.poker_hand_name(public.poker_best(h.game, p.hole, h.board))
                                when p.member_key = (select k from me) and (h.game = 'draw' or h.shown >= 3)
                                then public.poker_hand_name(public.poker_best(h.game, p.hole, h.board[1 : h.shown])) end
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
  if h.street = 'draw' then raise exception 'Pick the cards to throw away first.'; end if;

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
    if h.game = 'omaha' then     -- pot limit: at most the pot after you call, on top of the call
      maxto := least(maxto, h.cur_bet + (select sum(total) from public.poker_players where hand_id = h.id) + (h.cur_bet - p.bet));
    end if;
    if amt is null then raise exception 'How much?'; end if;
    amt := least(amt, maxto);
    if amt <= h.cur_bet then raise exception 'A raise has to be more than %.', h.cur_bet; end if;
    if amt < h.cur_bet + h.min_raise and amt < p.bet + st then
      raise exception 'The smallest % is to %.', case when h.cur_bet = 0 then 'bet' else 'raise' end, h.cur_bet + h.min_raise;
    end if;
    inc := amt - h.cur_bet;
    x := amt - p.bet;
    lbl := case when amt = p.bet + st then 'all in' when h.cur_bet = 0 then 'bet ' || amt else 'raise to ' || amt end;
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

-- The draw: throw away up to 3 of your five (positions 1-5; none = stand pat), get new ones off the pile.
create or replace function public.poker_draw(tid bigint, idx int[]) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); t public.poker_tables; h public.poker_hands; p public.poker_players; nd int; i int; newh text[]; pile text[]; muck text[];
begin
  select * into t from public.poker_tables where id = tid for update;
  select * into h from public.poker_hands where id = t.hand_id;
  if me is null or h.id is null or h.street <> 'draw' then raise exception 'It''s not the draw.'; end if;
  select * into p from public.poker_players where hand_id = h.id and seat = h.to_act;
  if p.member_key is distinct from me then raise exception 'It''s not your turn.'; end if;
  idx := array(select distinct x from unnest(coalesce(idx, '{}'::int[])) x where x between 1 and cardinality(p.hole) order by x);
  nd := cardinality(idx);
  if nd > 3 then raise exception 'You can throw away up to 3.'; end if;
  newh := p.hole; pile := h.board;
  if h.drawn + nd > cardinality(pile) then
    -- out of cards: shuffle in everything thrown away or folded so far that isn't in anyone's hand
    muck := array(select c from unnest(string_to_array('2,3,4,5,6,7,8,9,T,J,Q,K,A', ',')) r cross join unnest(array['s','h','d','c']) su,
                    lateral (select r || su c) cc
                  where c <> all (pile[h.drawn + 1 : cardinality(pile)])
                    and not exists (select 1 from public.poker_players q where q.hand_id = h.id and not q.folded and c = any (q.hole))
                  order by random());
    pile := pile[1 : h.drawn] || pile[h.drawn + 1 : cardinality(pile)] || muck;
  end if;
  for i in 1 .. nd loop newh[idx[i]] := pile[h.drawn + i]; end loop;
  update public.poker_hands set board = pile, drawn = drawn + nd where id = h.id;
  update public.poker_players set hole = newh, acted = true, last = case nd when 0 then 'stands pat' else 'drew ' || nd end
    where hand_id = h.id and seat = p.seat;
  update public.poker_seats set away = false where table_id = tid and seat = p.seat;
  perform public.poker_advance(h.id);
  perform public.poker_bump(tid);
end $$;

-- Pick the game (next hand on). Same rule as the buy-in: the commish any time, anyone while nobody's sitting.
create or replace function public.poker_game(tid bigint, g text) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key();
begin
  perform 1 from public.poker_tables where id = tid for update;
  if me is null then raise exception 'Log in first.'; end if;
  if not public.is_commish() and exists (select 1 from public.poker_seats where table_id = tid) then
    raise exception 'Only the commish can change the game while guys are sitting.';
  end if;
  if g is null or g not in ('holdem', 'omaha', 'draw') then raise exception 'Pick Hold''em, Omaha or Draw.'; end if;
  update public.poker_tables set game = g where id = tid;
  perform public.poker_bump(tid);
end $$;

revoke execute on function public.poker_draw(bigint, int[]), public.poker_game(bigint, text) from public, anon;
grant execute on function public.poker_draw(bigint, int[]), public.poker_game(bigint, text) to authenticated;
