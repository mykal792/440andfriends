-- 062: Blackjack tournaments (owner, Dec 2026: "add both tournament and elimination mode, and an entry fee like poker").
--   * Anyone sitting opens one (bj_tourney_open): Tournament = a set number of hands, biggest stack wins; Elimination = the
--     lowest stack goes out every N hands, last one left wins. Everyone starts with the same tournament chips (never the
--     free-play chips in bj_chips), with the tournament's own min / max bet.
--   * Entry fee: comes out of the member's POKER BANK when he joins (poker_bal counts bj_tourney_players.fee); the winner gets
--     the whole pot back in his bank (prize). Ties split it. For fun = no fee. Leaving before it starts, or a called-off
--     tournament, gives the fee back (the row stops counting).
--   * Sign-up (state open): people sitting tap Join; no free-play hands meanwhile. Any entrant starts it once 2+ are in; anyone
--     sitting who didn't join is stood up. Running: only entrants play; every alive entrant plays every hand (no bet when the
--     betting clock runs out = the minimum bet). Broke (can't make the minimum) = out. Standing up = out.
--     Elimination: a tie at the bottom carries the cut to the next hand. A bust on a cut hand counts as that hand's cut.
--   * The dealer's reveal holds the result longer (owner: a slower, dramatic reveal with the total counting up).
-- Run after 061.

create table if not exists public.bj_tourneys (
  id          bigint generated always as identity primary key,
  table_id    bigint not null references public.bj_tables(id) on delete cascade,
  mode        text not null check (mode in ('tourney', 'elim')),
  start_chips int  not null check (start_chips between 100 and 100000),
  hands       int  not null default 30 check (hands between 3 and 200),     -- Tournament: how many hands
  every       int  not null default 5  check (every between 1 and 50),      -- Elimination: lowest out every N hands
  min_bet     int  not null check (min_bet > 0),
  max_bet     int  not null,
  fee         int  not null default 0 check (fee between 0 and 100000),     -- cents, from the poker bank
  fun         boolean not null default false,
  state       text not null default 'open' check (state in ('open', 'running', 'done', 'off')),
  played      int  not null default 0,
  next_cut    int  not null default 0,
  by_key      text not null references public.members(key),
  created_at  timestamptz not null default now(),
  started_at  timestamptz,
  ended_at    timestamptz
);
create index if not exists bj_tourneys_table on public.bj_tourneys (table_id, id desc);

create table if not exists public.bj_tourney_players (
  tourney_id bigint not null references public.bj_tourneys(id) on delete cascade,
  member_key text not null references public.members(key),
  chips      int  not null default 0 check (chips >= 0),
  fee        int  not null default 0,
  prize      int  not null default 0,
  bank       boolean not null default true,     -- counts in poker_bal (false: for fun, refunded, or reset)
  out_at     int,                               -- the hand he went out after
  how        text check (how in ('bust', 'cut', 'left')),
  place      int,
  joined_at  timestamptz not null default now(),
  primary key (tourney_id, member_key)
);
create index if not exists bj_tourney_players_who on public.bj_tourney_players (member_key);

alter table public.bj_tourneys enable row level security;
alter table public.bj_tourney_players enable row level security;
revoke all on public.bj_tourneys, public.bj_tourney_players from public, anon, authenticated;

alter table public.bj_tables add column if not exists tourney_id bigint;
alter table public.bj_rounds add column if not exists tourney_id bigint;

-- ---------------------------------------------------------------- the poker bank counts entry fees and prizes
create or replace function public.poker_bal(k text) returns int
language sql stable security definer set search_path = public as $$
  select (coalesce((select sum(case kind when 'add' then amt else -amt end) from public.poker_bank where member_key = k and kind <> 'ask'), 0)
        + coalesce((select sum(case kind when 'cash' then amt else -amt end) from public.poker_buyins where member_key = k and bank), 0)
        + coalesce((select sum(prize - fee) from public.bj_tourney_players where member_key = k and bank), 0))::int
$$;

create or replace function public.poker_reset(who text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_commish() then raise exception 'Only the banker can reset a bank.'; end if;
  if exists (select 1 from public.poker_seats where member_key = who) then raise exception 'He has to stand up first.'; end if;
  perform pg_advisory_xact_lock(hashtext('poker-bank-' || who));
  delete from public.poker_bank where member_key = who;
  delete from public.poker_buyins where member_key = who;
  delete from public.poker_stats where member_key = who;
  update public.bj_tourney_players set bank = false where member_key = who and bank;
  update public.poker_tables set ver = ver + 1 where id is not null;
end $$;

-- ---------------------------------------------------------------- helpers
create or replace function public.bj_live_tour(tid bigint) returns bigint
language sql stable security definer set search_path = public as $$
  select x.id from public.bj_tables t join public.bj_tourneys x on x.id = t.tourney_id where t.id = tid and x.state = 'running'
$$;

-- take chips (a negative amount gives them back) from the tournament stack when tour is set, else the free-play stack
create or replace function public.bj_take(tour bigint, who text, amt int) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if tour is null then
    insert into public.bj_chips (member_key) values (who) on conflict do nothing;
    update public.bj_chips set chips = chips - amt, updated_at = now() where member_key = who and chips >= amt;
  else
    update public.bj_tourney_players set chips = chips - amt where tourney_id = tour and member_key = who and chips >= amt;
  end if;
  return found;
end $$;

-- The end: bets still out go back to their stacks, places are handed out, the pot goes to first place (ties split).
create or replace function public.bj_tourney_end(tour bigint) returns void
language plpgsql security definer set search_path = public as $$
declare x public.bj_tourneys; pot int; nw int; each int; rem int;
begin
  select * into x from public.bj_tourneys where id = tour for update;
  if x.id is null or x.state <> 'running' then return; end if;
  update public.bj_tourney_players p set chips = p.chips + s.bet from public.bj_seats s
    where p.tourney_id = tour and s.table_id = x.table_id and s.member_key = p.member_key and s.bet > 0;
  update public.bj_seats set bet = 0 where table_id = x.table_id and bet > 0;
  update public.bj_tourney_players p set place = rk.place from (
    select member_key, rank() over (order by out_at is null desc, out_at desc, chips desc)::int place
    from public.bj_tourney_players where tourney_id = tour) rk
    where p.tourney_id = tour and p.member_key = rk.member_key;
  select coalesce(sum(fee), 0)::int into pot from public.bj_tourney_players where tourney_id = tour and bank;
  select count(*) into nw from public.bj_tourney_players where tourney_id = tour and place = 1;
  if pot > 0 and nw > 0 then
    each := pot / nw; rem := pot - each * nw;
    update public.bj_tourney_players set prize = each + case when member_key = (select min(member_key) from public.bj_tourney_players where tourney_id = tour and place = 1) then rem else 0 end
      where tourney_id = tour and place = 1;
  end if;
  update public.bj_tourneys set state = 'done', ended_at = now() where id = tour;
  update public.bj_tables set bet_until = null where id = x.table_id;
end $$;

-- Over? (one left standing, or the Tournament's hands are played)
create or replace function public.bj_tourney_check(tour bigint) returns boolean
language plpgsql security definer set search_path = public as $$
declare x public.bj_tourneys; alive int;
begin
  select * into x from public.bj_tourneys where id = tour;
  if x.id is null or x.state <> 'running' then return false; end if;
  select count(*) into alive from public.bj_tourney_players where tourney_id = tour and out_at is null;
  if alive <= 1 or (x.mode = 'tourney' and x.played >= x.hands) then perform public.bj_tourney_end(tour); return true; end if;
  return false;
end $$;

-- After each tournament hand: count it, put out whoever's broke, make the cut, end it or open the next betting clock.
create or replace function public.bj_tourney_after(tour bigint, hold numeric) returns void
language plpgsql security definer set search_path = public as $$
declare x public.bj_tourneys; busted int; alive int; lo int; nlo int; bs int;
begin
  select * into x from public.bj_tourneys where id = tour for update;
  if x.id is null or x.state <> 'running' then return; end if;
  update public.bj_tourneys set played = played + 1 where id = tour returning * into x;
  update public.bj_tourney_players set out_at = x.played, how = 'bust' where tourney_id = tour and out_at is null and chips < x.min_bet;
  get diagnostics busted = row_count;
  if x.mode = 'elim' and x.played >= x.next_cut then
    select count(*), min(chips) into alive, lo from public.bj_tourney_players where tourney_id = tour and out_at is null;
    if busted > 0 or alive <= 1 then
      update public.bj_tourneys set next_cut = x.played + x.every where id = tour;
    else
      select count(*) into nlo from public.bj_tourney_players where tourney_id = tour and out_at is null and chips = lo;
      if nlo = 1 then
        update public.bj_tourney_players set out_at = x.played, how = 'cut' where tourney_id = tour and out_at is null and chips = lo;
        update public.bj_tourneys set next_cut = x.played + x.every where id = tour;
      else
        update public.bj_tourneys set next_cut = x.played + 1 where id = tour;      -- tied at the bottom: next hand decides
      end if;
    end if;
  end if;
  if not public.bj_tourney_check(tour) then
    select bet_s into bs from public.bj_tables where id = x.table_id;
    update public.bj_tables set bet_until = now() + make_interval(secs => hold + bs) where id = x.table_id;
  end if;
end $$;

-- ---------------------------------------------------------------- the engine, tournament-aware
create or replace function public.bj_finish(rid bigint) returns void
language plpgsql security definer set search_path = public as $$
declare r public.bj_rounds; h public.bj_hands; dbj boolean; dv int; hv int; nat boolean; res text; pay int; prof int; n_live int; hold numeric;
begin
  select * into r from public.bj_rounds where id = rid for update;
  if r.id is null or r.phase = 'done' then return; end if;
  dbj := cardinality(r.dealer) = 2 and public.bj_val(r.dealer) = 21;
  select count(*) into n_live from public.bj_hands
    where round_id = rid and public.bj_val(cards) <= 21 and not (cardinality(cards) = 2 and public.bj_val(cards) = 21 and not split);
  if n_live > 0 and not dbj then
    while public.bj_val(r.dealer) < 17 loop r.dealer := r.dealer || public.bj_draw(r.table_id); end loop;
  end if;
  dv := public.bj_val(r.dealer);
  for h in select * from public.bj_hands where round_id = rid order by seat, idx loop
    hv := public.bj_val(h.cards);
    nat := cardinality(h.cards) = 2 and hv = 21 and not h.split;
    if hv > 21 then res := 'bust'; pay := 0;
    elsif nat and dbj then res := 'push'; pay := h.bet;
    elsif nat then res := 'bj'; pay := h.bet + (h.bet * 3) / 2;
    elsif dbj then res := 'lose'; pay := 0;
    elsif dv > 21 or hv > dv then res := 'win'; pay := h.bet * 2;
    elsif hv = dv then res := 'push'; pay := h.bet;
    else res := 'lose'; pay := 0; end if;
    update public.bj_hands set result = res, paid = pay, done = true where round_id = rid and seat = h.seat and idx = h.idx;
    if r.tourney_id is not null then
      update public.bj_tourney_players set chips = chips + pay where tourney_id = r.tourney_id and member_key = h.member_key;
    else
      prof := pay - h.bet;
      insert into public.bj_chips (member_key) values (h.member_key) on conflict do nothing;
      update public.bj_chips set chips = chips + pay, hands = hands + 1,
        wins = wins + (res in ('win', 'bj'))::int, losses = losses + (res in ('lose', 'bust'))::int, pushes = pushes + (res = 'push')::int,
        blackjacks = blackjacks + (res = 'bj')::int, best_win = greatest(best_win, prof),
        streak = case when res in ('win', 'bj') then streak + 1 when res = 'push' then streak else 0 end,
        best_streak = greatest(best_streak, case when res in ('win', 'bj') then streak + 1 else 0 end),
        best_chips = greatest(best_chips, chips + pay), updated_at = now()
        where member_key = h.member_key;
    end if;
  end loop;
  -- the page turns the dealer's cards one beat at a time (hole card, then each card he draws), then shows the results
  hold := 5 + 1.1 * greatest(cardinality(r.dealer) - 2, 0);
  update public.bj_rounds set dealer = r.dealer, phase = 'done', to_seat = null, to_idx = null, ended_at = now(),
    deadline = now() + make_interval(secs => hold) where id = rid;
  update public.bj_tables set bet_until = null where id = r.table_id;
  if r.tourney_id is not null then perform public.bj_tourney_after(r.tourney_id, hold); end if;
end $$;

create or replace function public.bj_deal(tid bigint) returns boolean
language plpgsql security definer set search_path = public as $$
declare rid bigint; rn int; s int; d text[];
begin
  if not exists (select 1 from public.bj_seats where table_id = tid and bet > 0) then return false; end if;
  if not exists (select 1 from public.bj_shoes where table_id = tid and pos < (cardinality(cards) * 3) / 4) then perform public.bj_shuffle(tid); end if;
  select coalesce(max(n), 0) + 1 into rn from public.bj_rounds where table_id = tid;
  insert into public.bj_rounds (table_id, n, tourney_id) values (tid, rn, public.bj_live_tour(tid)) returning id into rid;
  insert into public.bj_hands (round_id, seat, idx, member_key, bet)
    select rid, seat, 0, member_key, bet from public.bj_seats where table_id = tid and bet > 0;
  update public.bj_seats set last_bet = bet, bet = 0 where table_id = tid and bet > 0;
  for s in select seat from public.bj_hands where round_id = rid order by seat loop
    update public.bj_hands set cards = cards || public.bj_draw(tid) where round_id = rid and seat = s and idx = 0;
  end loop;
  d := array[public.bj_draw(tid)];
  for s in select seat from public.bj_hands where round_id = rid order by seat loop
    update public.bj_hands set cards = cards || public.bj_draw(tid) where round_id = rid and seat = s and idx = 0;
  end loop;
  d := d || public.bj_draw(tid);
  update public.bj_rounds set dealer = d where id = rid;
  update public.bj_hands set done = true where round_id = rid and public.bj_val(cards) = 21;
  update public.bj_tables set round_id = rid, bet_until = null where id = tid;
  if public.bj_val(d) = 21 then perform public.bj_finish(rid);
  else perform public.bj_next(rid); end if;
  return true;
end $$;

-- Deals if it's time. In a tournament only the players still in count, and when the betting clock runs out everyone
-- still in who hasn't bet puts out the minimum.
create or replace function public.bj_try(tid bigint) returns boolean
language plpgsql security definer set search_path = public as $$
declare t public.bj_tables; r public.bj_rounds; x public.bj_tourneys; tour bigint;
begin
  select * into t from public.bj_tables where id = tid;
  select * into r from public.bj_rounds where id = t.round_id;
  if r.id is not null and (r.phase = 'play' or r.deadline > now()) then return false; end if;
  select * into x from public.bj_tourneys where id = t.tourney_id;
  if x.state = 'open' then return false; end if;
  tour := case when x.state = 'running' then x.id end;
  if tour is not null then
    if t.bet_until is not null and t.bet_until <= now() then
      update public.bj_tourney_players p set chips = p.chips - least(p.chips, x.min_bet) from public.bj_seats s
        where p.tourney_id = tour and p.out_at is null and s.table_id = tid and s.member_key = p.member_key and s.bet = 0;
      update public.bj_seats s set bet = x.min_bet from public.bj_tourney_players p
        where s.table_id = tid and s.bet = 0 and p.tourney_id = tour and p.member_key = s.member_key and p.out_at is null;
    end if;
    if not exists (select 1 from public.bj_seats where table_id = tid and bet > 0) then return false; end if;
    if exists (select 1 from public.bj_seats s join public.bj_tourney_players p on p.tourney_id = tour and p.member_key = s.member_key and p.out_at is null
               where s.table_id = tid and s.bet = 0) and (t.bet_until is null or t.bet_until > now()) then return false; end if;
    return public.bj_deal(tid);
  end if;
  if not exists (select 1 from public.bj_seats where table_id = tid and bet > 0) then return false; end if;
  if exists (select 1 from public.bj_seats where table_id = tid and bet = 0) and (t.bet_until is null or t.bet_until > now()) then return false; end if;
  return public.bj_deal(tid);
end $$;

create or replace function public.bj_sit(tid bigint, s int) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); t public.bj_tables;
begin
  select * into t from public.bj_tables where id = tid for update;
  if me is null or t.id is null then raise exception 'Log in to play.'; end if;
  if public.bj_live_tour(tid) is not null then raise exception 'A tournament is on. Watch from here; the table opens again when it ends.'; end if;
  if s is null or s < 0 or s >= t.seats then raise exception 'Pick a seat.'; end if;
  if exists (select 1 from public.bj_seats where table_id = tid and member_key = me) then raise exception 'You''re already sitting.'; end if;
  if exists (select 1 from public.bj_seats where table_id = tid and seat = s) then raise exception 'Someone just took that seat.'; end if;
  insert into public.bj_chips (member_key) values (me) on conflict do nothing;
  insert into public.bj_seats (table_id, seat, member_key) values (tid, s, me);
  perform public.bj_bump(tid);
end $$;

-- Stand up. In a tournament's sign-up you leave the sign-up (fee back); while it runs you're out.
create or replace function public.bj_leave(tid bigint) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); t public.bj_tables; st public.bj_seats; r public.bj_rounds; x public.bj_tourneys; tour bigint;
begin
  select * into t from public.bj_tables where id = tid for update;
  select * into st from public.bj_seats where table_id = tid and member_key = me;
  if st.member_key is null then return; end if;
  select * into x from public.bj_tourneys where id = t.tourney_id;
  tour := case when x.state = 'running' and exists (select 1 from public.bj_tourney_players where tourney_id = x.id and member_key = me) then x.id end;
  if st.bet > 0 then perform public.bj_take(tour, me, -st.bet); end if;
  delete from public.bj_seats where table_id = tid and member_key = me;
  if x.state = 'open' then
    delete from public.bj_tourney_players where tourney_id = x.id and member_key = me;
    if not exists (select 1 from public.bj_tourney_players where tourney_id = x.id) then
      update public.bj_tourneys set state = 'off', ended_at = now() where id = x.id;
    end if;
  end if;
  if tour is not null then
    update public.bj_tourney_players set out_at = x.played, how = 'left' where tourney_id = tour and member_key = me and out_at is null;
  end if;
  select * into r from public.bj_rounds where id = t.round_id;
  if r.id is not null and r.phase = 'play' then
    update public.bj_hands set done = true where round_id = r.id and member_key = me and not done;
    if exists (select 1 from public.bj_hands where round_id = r.id and seat = r.to_seat and idx = r.to_idx and done) then perform public.bj_next(r.id); end if;
  end if;
  if tour is not null and (r.id is null or r.phase = 'done') then perform public.bj_tourney_check(tour); end if;
  perform public.bj_try(tid);
  perform public.bj_bump(tid);
end $$;

create or replace function public.bj_bet(tid bigint, amt int) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); t public.bj_tables; st public.bj_seats; r public.bj_rounds; x public.bj_tourneys; tour bigint; diff int; lo int; hi int;
begin
  select * into t from public.bj_tables where id = tid for update;
  select * into st from public.bj_seats where table_id = tid and member_key = me;
  if st.member_key is null then raise exception 'Sit down first.'; end if;
  select * into r from public.bj_rounds where id = t.round_id;
  if r.id is not null and r.phase = 'play' then raise exception 'Wait for this hand to finish.'; end if;
  select * into x from public.bj_tourneys where id = t.tourney_id;
  if x.state = 'open' then raise exception 'Sign-up is open. Join the tournament or wait for it to start.'; end if;
  lo := t.min_bet; hi := t.max_bet;
  if x.state = 'running' then
    tour := x.id; lo := x.min_bet; hi := x.max_bet;
    if not exists (select 1 from public.bj_tourney_players where tourney_id = tour and member_key = me and out_at is null) then
      raise exception 'You''re out of this tournament.';
    end if;
  end if;
  amt := coalesce(amt, 0);
  if amt <> 0 and (amt < lo or amt > hi) then raise exception 'Bets are % to % chips.', lo, hi; end if;
  diff := amt - st.bet;
  if not public.bj_take(tour, me, diff) then raise exception 'Not enough chips.'; end if;
  update public.bj_seats set bet = amt where table_id = tid and member_key = me;
  if amt > 0 and t.bet_until is null then
    update public.bj_tables set bet_until = now() + make_interval(secs => t.bet_s) where id = tid;
  end if;
  perform public.bj_try(tid);
  perform public.bj_bump(tid);
end $$;

create or replace function public.bj_act(tid bigint, act text) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); t public.bj_tables; r public.bj_rounds; h public.bj_hands; ni int; aces boolean;
begin
  select * into t from public.bj_tables where id = tid for update;
  select * into r from public.bj_rounds where id = t.round_id;
  if r.id is null or r.phase <> 'play' then raise exception 'No hand in play.'; end if;
  select * into h from public.bj_hands where round_id = r.id and seat = r.to_seat and idx = r.to_idx;
  if h.member_key is distinct from me then raise exception 'It''s not your turn.'; end if;
  if act = 'hit' then
    update public.bj_hands set cards = cards || public.bj_draw(tid) where round_id = r.id and seat = h.seat and idx = h.idx returning * into h;
    if public.bj_val(h.cards) >= 21 then update public.bj_hands set done = true where round_id = r.id and seat = h.seat and idx = h.idx; end if;
  elsif act = 'stand' then
    update public.bj_hands set done = true where round_id = r.id and seat = h.seat and idx = h.idx;
  elsif act = 'double' then
    if cardinality(h.cards) <> 2 or (h.split and left(h.cards[1], 1) = 'A') then raise exception 'You can only double on your first two cards.'; end if;
    if not public.bj_take(r.tourney_id, me, h.bet) then raise exception 'Not enough chips to double.'; end if;
    update public.bj_hands set bet = bet * 2, doubled = true, cards = cards || public.bj_draw(tid), done = true
      where round_id = r.id and seat = h.seat and idx = h.idx;
  elsif act = 'split' then
    if cardinality(h.cards) <> 2 or public.bj_cv(h.cards[1]) <> public.bj_cv(h.cards[2]) then raise exception 'Only a pair can be split.'; end if;
    if (select count(*) from public.bj_hands where round_id = r.id and seat = h.seat) >= 4 then raise exception 'Four hands is the most.'; end if;
    if not public.bj_take(r.tourney_id, me, h.bet) then raise exception 'Not enough chips to split.'; end if;
    aces := left(h.cards[1], 1) = 'A';
    select max(idx) + 1 into ni from public.bj_hands where round_id = r.id and seat = h.seat;
    insert into public.bj_hands (round_id, seat, idx, member_key, cards, bet, split)
      values (r.id, h.seat, ni, me, array[h.cards[2], public.bj_draw(tid)], h.bet, true);
    update public.bj_hands set cards = array[h.cards[1], public.bj_draw(tid)], split = true where round_id = r.id and seat = h.seat and idx = h.idx;
    update public.bj_hands set done = true where round_id = r.id and seat = h.seat and idx in (h.idx, ni) and (aces or public.bj_val(cards) = 21);
  else raise exception 'Unknown move.';
  end if;
  if (select done from public.bj_hands where round_id = r.id and seat = r.to_seat and idx = r.to_idx) then perform public.bj_next(r.id);
  else update public.bj_rounds set deadline = now() + make_interval(secs => t.turn_s) where id = r.id;
  end if;
  perform public.bj_bump(tid);
end $$;

create or replace function public.bj_reload(tid bigint) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); t public.bj_tables; c public.bj_chips;
begin
  select * into t from public.bj_tables where id = tid for update;
  if me is null then raise exception 'Log in to play.'; end if;
  if public.bj_live_tour(tid) is not null then raise exception 'No reloads during a tournament.'; end if;
  insert into public.bj_chips (member_key) values (me) on conflict do nothing;
  select * into c from public.bj_chips where member_key = me for update;
  if c.chips >= t.min_bet then raise exception 'You still have chips.'; end if;
  if exists (select 1 from public.bj_seats where table_id = tid and member_key = me and bet > 0)
     or exists (select 1 from public.bj_hands h join public.bj_rounds r on r.id = h.round_id
                where r.id = t.round_id and r.phase = 'play' and h.member_key = me) then
    raise exception 'Wait for this hand to finish.';
  end if;
  update public.bj_chips set chips = chips + 1000, reloads = reloads + 1, updated_at = now() where member_key = me;
  perform public.bj_bump(tid);
end $$;

-- ---------------------------------------------------------------- tournaments: open, join, start, call off
create or replace function public.bj_tourney_open(tid bigint, mode text, start_chips int, n int, min_bet int, max_bet int, fee int, fun boolean)
returns void language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); t public.bj_tables; r public.bj_rounds; x public.bj_tourneys; xid bigint;
begin
  select * into t from public.bj_tables where id = tid for update;
  if me is null or t.id is null then raise exception 'Log in to play.'; end if;
  if not exists (select 1 from public.bj_seats where table_id = tid and member_key = me) then raise exception 'Sit down first.'; end if;
  select * into x from public.bj_tourneys where id = t.tourney_id;
  if x.state in ('open', 'running') then raise exception 'There''s already a tournament at this table.'; end if;
  select * into r from public.bj_rounds where id = t.round_id;
  if r.id is not null and r.phase = 'play' then raise exception 'Wait for this hand to finish.'; end if;
  if mode not in ('tourney', 'elim') then raise exception 'Pick Tournament or Elimination.'; end if;
  if start_chips is null or start_chips < 100 or start_chips > 100000 then raise exception 'Starting chips: 100 to 100,000.'; end if;
  if min_bet is null or min_bet < 1 or max_bet is null or max_bet < min_bet or max_bet > start_chips then
    raise exception 'The max bet has to be at least the min bet and no more than the starting chips.';
  end if;
  if mode = 'tourney' and (n is null or n < 3 or n > 200) then raise exception 'Hands: 3 to 200.'; end if;
  if mode = 'elim' and (n is null or n < 1 or n > 50) then raise exception 'Knock someone out every 1 to 50 hands.'; end if;
  fee := case when coalesce(fun, false) then 0 else coalesce(fee, 0) end;
  if fee < 0 or fee > 100000 or fee % 100 <> 0 then raise exception 'The entry fee is whole dollars, up to $1,000.'; end if;
  -- free-play bets out go back
  update public.bj_chips c set chips = c.chips + s.bet from public.bj_seats s where s.table_id = tid and s.bet > 0 and s.member_key = c.member_key;
  update public.bj_seats set bet = 0 where table_id = tid and bet > 0;
  insert into public.bj_tourneys (table_id, mode, start_chips, hands, every, min_bet, max_bet, fee, fun, by_key)
    values (tid, mode, start_chips, case when mode = 'tourney' then n else 30 end, case when mode = 'elim' then n else 5 end,
            min_bet, max_bet, fee, coalesce(fun, false) or fee = 0, me) returning id into xid;
  update public.bj_tables set tourney_id = xid, bet_until = null where id = tid;
  perform public.bj_tourney_join(tid, true);
end $$;

create or replace function public.bj_tourney_join(tid bigint, on_off boolean) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); t public.bj_tables; x public.bj_tourneys; b int;
begin
  select * into t from public.bj_tables where id = tid;
  select * into x from public.bj_tourneys where id = t.tourney_id for update;
  if me is null then raise exception 'Log in to play.'; end if;
  if x.id is null or x.state <> 'open' then raise exception 'Sign-up is closed.'; end if;
  if coalesce(on_off, true) then
    if not exists (select 1 from public.bj_seats where table_id = tid and member_key = me) then raise exception 'Sit down first.'; end if;
    if exists (select 1 from public.bj_tourney_players where tourney_id = x.id and member_key = me) then return; end if;
    if x.fee > 0 and not x.fun then
      perform pg_advisory_xact_lock(hashtext('poker-bank-' || me));
      b := public.poker_bal(me);
      if b < x.fee then raise exception 'Your poker bank has %. Add money to join (the entry fee is %).', public.poker_usd(b), public.poker_usd(x.fee); end if;
    end if;
    insert into public.bj_tourney_players (tourney_id, member_key, chips, fee, bank)
      values (x.id, me, x.start_chips, case when x.fun then 0 else x.fee end, not x.fun);
  else
    delete from public.bj_tourney_players where tourney_id = x.id and member_key = me;
    if not exists (select 1 from public.bj_tourney_players where tourney_id = x.id) then
      update public.bj_tourneys set state = 'off', ended_at = now() where id = x.id;
    end if;
  end if;
  perform public.bj_bump(tid);
end $$;

create or replace function public.bj_tourney_start(tid bigint) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); t public.bj_tables; x public.bj_tourneys;
begin
  select * into t from public.bj_tables where id = tid for update;
  select * into x from public.bj_tourneys where id = t.tourney_id for update;
  if x.id is null or x.state <> 'open' then raise exception 'There''s no sign-up to start.'; end if;
  if not exists (select 1 from public.bj_tourney_players where tourney_id = x.id and member_key = me) and not public.is_commish() then
    raise exception 'Join first.';
  end if;
  if (select count(*) from public.bj_tourney_players where tourney_id = x.id) < 2 then raise exception 'It takes two. Get someone to join.'; end if;
  -- anyone sitting who didn't join stands up; entrants who stood up are out of it
  delete from public.bj_seats s where s.table_id = tid
    and not exists (select 1 from public.bj_tourney_players p where p.tourney_id = x.id and p.member_key = s.member_key);
  delete from public.bj_tourney_players p where p.tourney_id = x.id
    and not exists (select 1 from public.bj_seats s where s.table_id = tid and s.member_key = p.member_key);
  if (select count(*) from public.bj_tourney_players where tourney_id = x.id) < 2 then raise exception 'It takes two. Get someone to join.'; end if;
  update public.bj_tourney_players set chips = x.start_chips where tourney_id = x.id;
  update public.bj_tourneys set state = 'running', started_at = now(), played = 0, next_cut = x.every where id = x.id;
  update public.bj_tables set bet_until = now() + make_interval(secs => t.bet_s + 3) where id = tid;
  perform public.bj_bump(tid);
end $$;

-- Call it off (whoever opened it, or the commish): every fee goes back.
create or replace function public.bj_tourney_cancel(tid bigint) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); t public.bj_tables; x public.bj_tourneys;
begin
  select * into t from public.bj_tables where id = tid for update;
  select * into x from public.bj_tourneys where id = t.tourney_id for update;
  if x.id is null or x.state not in ('open', 'running') then return; end if;
  if x.by_key <> me and not public.is_commish() then raise exception 'Only % or the commish can call it off.', initcap(x.by_key); end if;
  update public.bj_tourney_players set bank = false where tourney_id = x.id;
  if x.state = 'running' then update public.bj_seats set bet = 0 where table_id = tid and bet > 0; end if;
  update public.bj_tourneys set state = 'off', ended_at = now() where id = x.id;
  update public.bj_tables set bet_until = null where id = tid;
  perform public.bj_bump(tid);
end $$;

-- ---------------------------------------------------------------- what the page sees
create or replace function public.bj_load(tid bigint) returns jsonb
language sql stable security definer set search_path = public as $$
  with me as (select public.my_key() k),
  t as (select * from public.bj_tables where id = tid),
  r as (select rr.* from public.bj_rounds rr, t where rr.id = t.round_id),
  x as (select xx.* from public.bj_tourneys xx, t where xx.id = t.tourney_id
          and (xx.state in ('open', 'running') or (xx.state = 'done' and xx.ended_at > now() - interval '3 hours'))),
  mt as (select p.* from public.bj_tourney_players p, x where p.tourney_id = x.id and x.state = 'running' and p.member_key = (select k from me))
  select case when (select k from me) is null then null else jsonb_build_object(
    'now', now(), 'me', (select k from me), 'commish', public.is_commish(),
    'table', (select jsonb_build_object('id', t.id, 'name', t.name, 'seats', t.seats,
                'min_bet', coalesce((select min_bet from x where state = 'running'), t.min_bet),
                'max_bet', coalesce((select max_bet from x where state = 'running'), t.max_bet),
                'turn_s', t.turn_s, 'bet_s', t.bet_s, 'bet_until', t.bet_until, 'ver', t.ver) from t),
    'seats', (select coalesce(jsonb_agg(jsonb_build_object('seat', s.seat, 'key', s.member_key, 'bet', s.bet, 'last_bet', s.last_bet, 'chip', cc.color) order by s.seat), '[]'::jsonb)
              from public.bj_seats s left join public.card_chips cc on cc.member_key = s.member_key where s.table_id = tid),
    'round', (select jsonb_build_object('id', r.id, 'n', r.n, 'phase', r.phase, 'to_seat', r.to_seat, 'to_idx', r.to_idx, 'deadline', r.deadline,
                'tourney', r.tourney_id,
                'dealer', case when r.phase = 'done' then to_jsonb(r.dealer) else jsonb_build_array(r.dealer[1], null) end,
                'dealer_total', case when r.phase = 'done' then public.bj_val(r.dealer) else public.bj_val(r.dealer[1:1]) end,
                'dealer_soft', case when r.phase = 'done' then public.bj_soft(r.dealer) else public.bj_soft(r.dealer[1:1]) end,
                'hands', (select coalesce(jsonb_agg(jsonb_build_object('seat', h.seat, 'idx', h.idx, 'key', h.member_key, 'cards', to_jsonb(h.cards),
                   'bet', h.bet, 'doubled', h.doubled, 'split', h.split, 'done', h.done, 'result', h.result, 'paid', h.paid,
                   'total', public.bj_val(h.cards), 'soft', public.bj_soft(h.cards)) order by h.seat, h.idx), '[]'::jsonb)
                 from public.bj_hands h where h.round_id = r.id))
              from r),
    'chips', coalesce((select chips from mt), (select chips from public.bj_chips where member_key = (select k from me))),
    'bank', public.poker_bal((select k from me)),
    'tourney', (select jsonb_build_object('id', x.id, 'mode', x.mode, 'state', x.state, 'start_chips', x.start_chips, 'hands', x.hands,
                'every', x.every, 'min_bet', x.min_bet, 'max_bet', x.max_bet, 'fee', x.fee, 'fun', x.fun, 'played', x.played,
                'next_cut', x.next_cut, 'by', x.by_key, 'ended_at', x.ended_at,
                'pot', (select coalesce(sum(fee), 0) from public.bj_tourney_players where tourney_id = x.id and bank),
                'players', (select coalesce(jsonb_agg(jsonb_build_object('key', p.member_key, 'out_at', p.out_at, 'how', p.how, 'place', p.place,
                    'prize', p.prize, 'fee', p.fee,
                    'chips', p.chips + coalesce((select bet from public.bj_seats s where s.table_id = tid and s.member_key = p.member_key), 0)
                      + coalesce((select sum(h.bet) from public.bj_hands h join r on h.round_id = r.id
                                  where r.phase = 'play' and r.tourney_id = x.id and h.member_key = p.member_key), 0))
                    order by p.out_at is null desc, p.place nulls last, p.out_at desc, p.chips desc), '[]'::jsonb)
                  from public.bj_tourney_players p where p.tourney_id = x.id))
              from x),
    'board', (select coalesce(jsonb_agg(jsonb_build_object('key', c.member_key, 'chips', c.chips, 'reloads', c.reloads,
                'net', c.chips + coalesce(st.bet, 0) + coalesce(lv.bet, 0) - 1000 * (1 + c.reloads),
                'hands', c.hands, 'wins', c.wins, 'losses', c.losses, 'pushes', c.pushes, 'blackjacks', c.blackjacks,
                'best_win', c.best_win, 'best_chips', c.best_chips, 'best_streak', c.best_streak)
                order by c.chips + coalesce(st.bet, 0) + coalesce(lv.bet, 0) - 1000 * (1 + c.reloads) desc), '[]'::jsonb)
              from public.bj_chips c
              left join public.bj_seats st on st.table_id = tid and st.member_key = c.member_key
                and not exists (select 1 from x where x.state = 'running')
              left join (select h.member_key, sum(h.bet) bet from public.bj_hands h join r on h.round_id = r.id
                         where r.phase = 'play' and r.tourney_id is null group by 1) lv
                on lv.member_key = c.member_key
              where c.hands > 0 or c.member_key = (select k from me))
  ) end
$$;

revoke execute on function public.bj_live_tour(bigint), public.bj_take(bigint, text, int), public.bj_tourney_end(bigint),
  public.bj_tourney_check(bigint), public.bj_tourney_after(bigint, numeric) from public, anon, authenticated;
revoke execute on function public.bj_tourney_open(bigint, text, int, int, int, int, int, boolean), public.bj_tourney_join(bigint, boolean),
  public.bj_tourney_start(bigint), public.bj_tourney_cancel(bigint) from public, anon;
grant execute on function public.bj_tourney_open(bigint, text, int, int, int, int, int, boolean), public.bj_tourney_join(bigint, boolean),
  public.bj_tourney_start(bigint), public.bj_tourney_cancel(bigint) to authenticated;
