-- 054: Blackjack (the Card Room's second table). Everyone at the table plays against the dealer, never against
-- each other, so it's just for fun: PLAY CHIPS ONLY, nothing to do with the poker bank (owner, Dec 2026).
--
--   * Every member has a chip stack in bj_chips: 1,000 to start. Broke = Reload (another 1,000), and the reload is
--     counted, so the chip count board stays honest: net = chips - 1,000 x (1 + reloads).
--   * Up to 5 seats. Between hands the seated players put a bet out (bj_bet). The cards come as soon as everyone
--     sitting has a bet out, or bet_s seconds after the first bet (whoever hasn't bet sits that hand out).
--   * Six decks, shuffled again once 3/4 of the shoe is used. Dealer stands on soft 17. Blackjack pays 3 to 2.
--     Double on any first two cards; split any pair (two ten-cards count), up to four hands; split aces get
--     one card each. A blackjack after a split is just 21. No insurance, no surrender.
--     With an ace or a ten-card showing, the dealer checks for blackjack right away (bj_deal).
--   * Each turn has a clock (turn_s); time runs out = stand. Nothing runs on a timer here: every open page calls
--     bj_tick() when a clock runs out or the cards are due, and the first call does the work (row lock = once).
--   * The shoe (bj_shoes) and the dealer's face-down card are never readable: no grants, and bj_load shows the
--     hole card only once the hand is over.
--   * Realtime: bj_tables.ver goes up on every change.
-- Run after 053. Running it again is harmless.

create table if not exists public.bj_tables (
  id         bigint generated always as identity primary key,
  name       text not null default 'Blackjack',
  seats      int  not null default 5   check (seats between 1 and 7),
  min_bet    int  not null default 10  check (min_bet > 0),
  max_bet    int  not null default 500 check (max_bet >= min_bet),
  turn_s     int  not null default 30  check (turn_s between 10 and 300),
  bet_s      int  not null default 12  check (bet_s between 3 and 120),   -- after the first bet, the cards come this many seconds later
  decks      int  not null default 6   check (decks between 1 and 8),
  round_id   bigint,                     -- the hand being played, or the last one
  bet_until  timestamptz,                -- set by the first bet of a hand
  ver        bigint not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists public.bj_shoes (
  table_id bigint primary key references public.bj_tables(id) on delete cascade,
  cards    text[] not null default '{}',
  pos      int not null default 0
);

create table if not exists public.bj_seats (
  table_id   bigint not null references public.bj_tables(id) on delete cascade,
  seat       int  not null check (seat between 0 and 6),
  member_key text not null references public.members(key),
  bet        int  not null default 0 check (bet >= 0),   -- out for the next hand (already taken from his chips)
  last_bet   int  not null default 0,                    -- for "Same bet"
  sat_at     timestamptz not null default now(),
  primary key (table_id, seat),
  unique (table_id, member_key)
);

create table if not exists public.bj_chips (
  member_key  text primary key references public.members(key),
  chips       int not null default 1000 check (chips >= 0),
  reloads     int not null default 0,
  hands       int not null default 0,
  wins        int not null default 0,
  losses      int not null default 0,
  pushes      int not null default 0,
  blackjacks  int not null default 0,
  best_win    int not null default 0,      -- most won on one hand (profit)
  best_chips  int not null default 1000,   -- biggest stack
  streak      int not null default 0,      -- hands won in a row (a push keeps it going)
  best_streak int not null default 0,
  updated_at  timestamptz not null default now()
);

create table if not exists public.bj_rounds (
  id         bigint generated always as identity primary key,
  table_id   bigint not null references public.bj_tables(id) on delete cascade,
  n          int  not null,
  phase      text not null default 'play' check (phase in ('play', 'done')),
  dealer     text[] not null default '{}',
  to_seat    int,
  to_idx     int,
  deadline   timestamptz,     -- turn clock; once done, when the next cards may come (time to see the result)
  started_at timestamptz not null default now(),
  ended_at   timestamptz
);
create index if not exists bj_rounds_table on public.bj_rounds (table_id, id desc);

create table if not exists public.bj_hands (
  round_id   bigint not null references public.bj_rounds(id) on delete cascade,
  seat       int  not null,
  idx        int  not null default 0,     -- 0, then 1-3 for split hands
  member_key text not null references public.members(key),
  cards      text[] not null default '{}',
  bet        int  not null,
  doubled    boolean not null default false,
  split      boolean not null default false,
  done       boolean not null default false,
  result     text check (result in ('win', 'lose', 'push', 'bj', 'bust')),
  paid       int,                          -- what came back (bet included)
  primary key (round_id, seat, idx)
);

-- chip colors for both tables (card_chip / card_chips_all, below)
create table if not exists public.card_chips (
  member_key text primary key references public.members(key),
  color      text not null check (color ~ '^[a-z0-9-]{1,24}$'),
  updated_at timestamptz not null default now()
);
alter table public.card_chips enable row level security;
revoke all on public.card_chips from public, anon, authenticated;

alter table public.bj_tables enable row level security;
alter table public.bj_shoes  enable row level security;
alter table public.bj_seats  enable row level security;
alter table public.bj_chips  enable row level security;
alter table public.bj_rounds enable row level security;
alter table public.bj_hands  enable row level security;
revoke all on public.bj_tables, public.bj_shoes, public.bj_seats, public.bj_chips, public.bj_rounds, public.bj_hands
  from public, anon, authenticated;
grant select on public.bj_tables to authenticated;                     -- for Realtime only; nothing secret in it
drop policy if exists "members see bj tables" on public.bj_tables;
create policy "members see bj tables" on public.bj_tables for select to authenticated using (public.my_key() is not null);

insert into public.bj_tables (name) select 'Blackjack' where not exists (select 1 from public.bj_tables);

-- ---------------------------------------------------------------- cards
-- A card is two letters: rank 23456789TJQKA, suit s h d c. Value: aces 1 or 11, faces 10.
create or replace function public.bj_cv(c text) returns int
language sql immutable as $$ select case left(c, 1) when 'A' then 1 when 'T' then 10 when 'J' then 10 when 'Q' then 10 when 'K' then 10 else left(c, 1)::int end $$;

create or replace function public.bj_val(cs text[]) returns int
language sql immutable as $$
  select case when s.aces > 0 and s.hard + 10 <= 21 then s.hard + 10 else s.hard end
  from (select coalesce(sum(public.bj_cv(x)), 0)::int hard, count(*) filter (where left(x, 1) = 'A') aces from unnest(cs) x where x is not null) s
$$;

create or replace function public.bj_soft(cs text[]) returns boolean
language sql immutable as $$
  select s.aces > 0 and s.hard + 10 <= 21
  from (select coalesce(sum(public.bj_cv(x)), 0)::int hard, count(*) filter (where left(x, 1) = 'A') aces from unnest(cs) x where x is not null) s
$$;

create or replace function public.bj_bump(tid bigint) returns void
language sql security definer set search_path = public as $$
  update public.bj_tables set ver = ver + 1, updated_at = now() where id = tid
$$;

create or replace function public.bj_shuffle(tid bigint) returns void
language plpgsql security definer set search_path = public as $$
declare nd int; deck text[];
begin
  select decks into nd from public.bj_tables where id = tid;
  deck := array(select r || su from unnest(string_to_array('2,3,4,5,6,7,8,9,T,J,Q,K,A', ',')) r
                  cross join unnest(array['s', 'h', 'd', 'c']) su cross join generate_series(1, coalesce(nd, 6)) g order by random());
  insert into public.bj_shoes (table_id, cards, pos) values (tid, deck, 0)
    on conflict (table_id) do update set cards = excluded.cards, pos = 0;
end $$;

create or replace function public.bj_draw(tid bigint) returns text
language plpgsql security definer set search_path = public as $$
declare sh public.bj_shoes;
begin
  select * into sh from public.bj_shoes where table_id = tid for update;
  if sh.table_id is null or sh.pos >= cardinality(sh.cards) then
    perform public.bj_shuffle(tid);
    select * into sh from public.bj_shoes where table_id = tid for update;
  end if;
  update public.bj_shoes set pos = pos + 1 where table_id = tid;
  return sh.cards[sh.pos + 1];
end $$;

-- ---------------------------------------------------------------- the hand
-- Settles the hand: the dealer draws to 17 (stands on soft 17) unless every hand is already decided, then pays.
create or replace function public.bj_finish(rid bigint) returns void
language plpgsql security definer set search_path = public as $$
declare r public.bj_rounds; h public.bj_hands; dbj boolean; dv int; hv int; nat boolean; res text; pay int; prof int; n_live int;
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
    prof := pay - h.bet;
    insert into public.bj_chips (member_key) values (h.member_key) on conflict do nothing;
    update public.bj_chips set chips = chips + pay, hands = hands + 1,
      wins = wins + (res in ('win', 'bj'))::int, losses = losses + (res in ('lose', 'bust'))::int, pushes = pushes + (res = 'push')::int,
      blackjacks = blackjacks + (res = 'bj')::int, best_win = greatest(best_win, prof),
      streak = case when res in ('win', 'bj') then streak + 1 when res = 'push' then streak else 0 end,
      best_streak = greatest(best_streak, case when res in ('win', 'bj') then streak + 1 else 0 end),
      best_chips = greatest(best_chips, chips + pay), updated_at = now()
      where member_key = h.member_key;
  end loop;
  -- the result stays up a moment (longer when the dealer drew, so the page can turn his cards one by one)
  update public.bj_rounds set dealer = r.dealer, phase = 'done', to_seat = null, to_idx = null, ended_at = now(),
    deadline = now() + make_interval(secs => 4 + 0.7 * greatest(cardinality(r.dealer) - 2, 0)) where id = rid;
  update public.bj_tables set bet_until = null where id = r.table_id;
end $$;

-- Whose turn: the first hand not done, seat by seat (a split hand right after its own). None left = the dealer plays.
create or replace function public.bj_next(rid bigint) returns void
language plpgsql security definer set search_path = public as $$
declare h public.bj_hands; ts int;
begin
  select * into h from public.bj_hands where round_id = rid and not done order by seat, idx limit 1;
  if h.round_id is null then perform public.bj_finish(rid); return; end if;
  select t.turn_s into ts from public.bj_tables t join public.bj_rounds r on r.table_id = t.id where r.id = rid;
  update public.bj_rounds set to_seat = h.seat, to_idx = h.idx, deadline = now() + make_interval(secs => ts) where id = rid;
end $$;

-- Deals a hand to every seat with a bet out: a card each, the dealer's up card, a second card each, his hole card.
create or replace function public.bj_deal(tid bigint) returns boolean
language plpgsql security definer set search_path = public as $$
declare rid bigint; rn int; s int; d text[];
begin
  if not exists (select 1 from public.bj_seats where table_id = tid and bet > 0) then return false; end if;
  if not exists (select 1 from public.bj_shoes where table_id = tid and pos < (cardinality(cards) * 3) / 4) then perform public.bj_shuffle(tid); end if;
  select coalesce(max(n), 0) + 1 into rn from public.bj_rounds where table_id = tid;
  insert into public.bj_rounds (table_id, n) values (tid, rn) returning id into rid;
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
  if public.bj_val(d) = 21 then perform public.bj_finish(rid);    -- the dealer looks: blackjack ends it at once
  else perform public.bj_next(rid); end if;
  return true;
end $$;

-- Deals if it's time: no hand in play, the last result has had its moment, someone has a bet out,
-- and either everyone sitting has bet or the betting clock has run out.
create or replace function public.bj_try(tid bigint) returns boolean
language plpgsql security definer set search_path = public as $$
declare t public.bj_tables; r public.bj_rounds;
begin
  select * into t from public.bj_tables where id = tid;
  select * into r from public.bj_rounds where id = t.round_id;
  if r.id is not null and (r.phase = 'play' or r.deadline > now()) then return false; end if;
  if not exists (select 1 from public.bj_seats where table_id = tid and bet > 0) then return false; end if;
  if exists (select 1 from public.bj_seats where table_id = tid and bet = 0) and (t.bet_until is null or t.bet_until > now()) then return false; end if;
  return public.bj_deal(tid);
end $$;

-- ---------------------------------------------------------------- what the page calls
create or replace function public.bj_tick(tid bigint) returns void
language plpgsql security definer set search_path = public as $$
declare t public.bj_tables; r public.bj_rounds; moved boolean := false;
begin
  if public.my_key() is null then return; end if;
  select * into t from public.bj_tables where id = tid for update;
  if t.id is null then return; end if;
  select * into r from public.bj_rounds where id = t.round_id;
  if r.id is not null and r.phase = 'play' and r.deadline <= now() then
    -- his clock ran out: he stands
    update public.bj_hands set done = true where round_id = r.id and seat = r.to_seat and idx = r.to_idx;
    perform public.bj_next(r.id);
    moved := true;
  elsif public.bj_try(tid) then moved := true;
  end if;
  if moved then perform public.bj_bump(tid); end if;
end $$;

-- Everything the page shows. The dealer's hole card only once the hand is over.
create or replace function public.bj_load(tid bigint) returns jsonb
language sql stable security definer set search_path = public as $$
  with me as (select public.my_key() k),
  t as (select * from public.bj_tables where id = tid),
  r as (select rr.* from public.bj_rounds rr, t where rr.id = t.round_id)
  select case when (select k from me) is null then null else jsonb_build_object(
    'now', now(), 'me', (select k from me),
    'table', (select jsonb_build_object('id', id, 'name', name, 'seats', seats, 'min_bet', min_bet, 'max_bet', max_bet,
                'turn_s', turn_s, 'bet_s', bet_s, 'bet_until', bet_until, 'ver', ver) from t),
    'seats', (select coalesce(jsonb_agg(jsonb_build_object('seat', s.seat, 'key', s.member_key, 'bet', s.bet, 'last_bet', s.last_bet, 'chip', cc.color) order by s.seat), '[]'::jsonb)
              from public.bj_seats s left join public.card_chips cc on cc.member_key = s.member_key where s.table_id = tid),
    'round', (select jsonb_build_object('id', r.id, 'n', r.n, 'phase', r.phase, 'to_seat', r.to_seat, 'to_idx', r.to_idx, 'deadline', r.deadline,
                'dealer', case when r.phase = 'done' then to_jsonb(r.dealer) else jsonb_build_array(r.dealer[1], null) end,
                'dealer_total', case when r.phase = 'done' then public.bj_val(r.dealer) else public.bj_val(r.dealer[1:1]) end,
                'dealer_soft', case when r.phase = 'done' then public.bj_soft(r.dealer) else public.bj_soft(r.dealer[1:1]) end,
                'hands', (select coalesce(jsonb_agg(jsonb_build_object('seat', h.seat, 'idx', h.idx, 'key', h.member_key, 'cards', to_jsonb(h.cards),
                   'bet', h.bet, 'doubled', h.doubled, 'split', h.split, 'done', h.done, 'result', h.result, 'paid', h.paid,
                   'total', public.bj_val(h.cards), 'soft', public.bj_soft(h.cards)) order by h.seat, h.idx), '[]'::jsonb)
                 from public.bj_hands h where h.round_id = r.id))
              from r),
    'chips', (select chips from public.bj_chips where member_key = (select k from me)),
    'board', (select coalesce(jsonb_agg(jsonb_build_object('key', c.member_key, 'chips', c.chips, 'reloads', c.reloads,
                'net', c.chips + coalesce(st.bet, 0) + coalesce(lv.bet, 0) - 1000 * (1 + c.reloads),
                'hands', c.hands, 'wins', c.wins, 'losses', c.losses, 'pushes', c.pushes, 'blackjacks', c.blackjacks,
                'best_win', c.best_win, 'best_chips', c.best_chips, 'best_streak', c.best_streak)
                order by c.chips + coalesce(st.bet, 0) + coalesce(lv.bet, 0) - 1000 * (1 + c.reloads) desc), '[]'::jsonb)
              from public.bj_chips c
              left join public.bj_seats st on st.table_id = tid and st.member_key = c.member_key
              left join (select h.member_key, sum(h.bet) bet from public.bj_hands h join r on h.round_id = r.id where r.phase = 'play' group by 1) lv
                on lv.member_key = c.member_key
              where c.hands > 0 or c.member_key = (select k from me))
  ) end
$$;

create or replace function public.bj_sit(tid bigint, s int) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); t public.bj_tables;
begin
  select * into t from public.bj_tables where id = tid for update;
  if me is null or t.id is null then raise exception 'Log in to play.'; end if;
  if s is null or s < 0 or s >= t.seats then raise exception 'Pick a seat.'; end if;
  if exists (select 1 from public.bj_seats where table_id = tid and member_key = me) then raise exception 'You''re already sitting.'; end if;
  if exists (select 1 from public.bj_seats where table_id = tid and seat = s) then raise exception 'Someone just took that seat.'; end if;
  insert into public.bj_chips (member_key) values (me) on conflict do nothing;
  insert into public.bj_seats (table_id, seat, member_key) values (tid, s, me);
  perform public.bj_bump(tid);
end $$;

-- Stand up: a bet that's out comes back; hands still being played stand.
create or replace function public.bj_leave(tid bigint) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); t public.bj_tables; st public.bj_seats; r public.bj_rounds;
begin
  select * into t from public.bj_tables where id = tid for update;
  select * into st from public.bj_seats where table_id = tid and member_key = me;
  if st.member_key is null then return; end if;
  if st.bet > 0 then update public.bj_chips set chips = chips + st.bet where member_key = me; end if;
  delete from public.bj_seats where table_id = tid and member_key = me;
  select * into r from public.bj_rounds where id = t.round_id;
  if r.id is not null and r.phase = 'play' then
    update public.bj_hands set done = true where round_id = r.id and member_key = me and not done;
    if exists (select 1 from public.bj_hands where round_id = r.id and seat = r.to_seat and idx = r.to_idx and done) then perform public.bj_next(r.id); end if;
  end if;
  perform public.bj_try(tid);
  perform public.bj_bump(tid);
end $$;

-- Put a bet out for the next hand (amt = the whole bet; 0 takes it back). Comes out of your chips now.
create or replace function public.bj_bet(tid bigint, amt int) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); t public.bj_tables; st public.bj_seats; r public.bj_rounds; diff int;
begin
  select * into t from public.bj_tables where id = tid for update;
  select * into st from public.bj_seats where table_id = tid and member_key = me;
  if st.member_key is null then raise exception 'Sit down first.'; end if;
  select * into r from public.bj_rounds where id = t.round_id;
  if r.id is not null and r.phase = 'play' then raise exception 'Wait for this hand to finish.'; end if;
  amt := coalesce(amt, 0);
  if amt <> 0 and (amt < t.min_bet or amt > t.max_bet) then raise exception 'Bets are % to % chips.', t.min_bet, t.max_bet; end if;
  insert into public.bj_chips (member_key) values (me) on conflict do nothing;
  diff := amt - st.bet;
  update public.bj_chips set chips = chips - diff, updated_at = now() where member_key = me and chips >= diff;
  if not found then raise exception 'Not enough chips.'; end if;
  update public.bj_seats set bet = amt where table_id = tid and member_key = me;
  if amt > 0 and t.bet_until is null then
    update public.bj_tables set bet_until = now() + make_interval(secs => t.bet_s) where id = tid;
  end if;
  perform public.bj_try(tid);
  perform public.bj_bump(tid);
end $$;

-- Your move on the hand whose turn it is: hit, stand, double, split.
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
    update public.bj_chips set chips = chips - h.bet where member_key = me and chips >= h.bet;
    if not found then raise exception 'Not enough chips to double.'; end if;
    update public.bj_hands set bet = bet * 2, doubled = true, cards = cards || public.bj_draw(tid), done = true
      where round_id = r.id and seat = h.seat and idx = h.idx;
  elsif act = 'split' then
    if cardinality(h.cards) <> 2 or public.bj_cv(h.cards[1]) <> public.bj_cv(h.cards[2]) then raise exception 'Only a pair can be split.'; end if;
    if (select count(*) from public.bj_hands where round_id = r.id and seat = h.seat) >= 4 then raise exception 'Four hands is the most.'; end if;
    update public.bj_chips set chips = chips - h.bet where member_key = me and chips >= h.bet;
    if not found then raise exception 'Not enough chips to split.'; end if;
    aces := left(h.cards[1], 1) = 'A';
    select max(idx) + 1 into ni from public.bj_hands where round_id = r.id and seat = h.seat;
    insert into public.bj_hands (round_id, seat, idx, member_key, cards, bet, split)
      values (r.id, h.seat, ni, me, array[h.cards[2], public.bj_draw(tid)], h.bet, true);
    update public.bj_hands set cards = array[h.cards[1], public.bj_draw(tid)], split = true where round_id = r.id and seat = h.seat and idx = h.idx;
    -- split aces get one card each; any split hand on 21 is done
    update public.bj_hands set done = true where round_id = r.id and seat = h.seat and idx in (h.idx, ni) and (aces or public.bj_val(cards) = 21);
  else raise exception 'Unknown move.';
  end if;
  if (select done from public.bj_hands where round_id = r.id and seat = r.to_seat and idx = r.to_idx) then perform public.bj_next(r.id);
  else update public.bj_rounds set deadline = now() + make_interval(secs => t.turn_s) where id = r.id;
  end if;
  perform public.bj_bump(tid);
end $$;

-- Broke: another 1,000 (counted on the board). Only when you can't make the smallest bet and nothing is out.
create or replace function public.bj_reload(tid bigint) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); t public.bj_tables; c public.bj_chips;
begin
  select * into t from public.bj_tables where id = tid for update;
  if me is null then raise exception 'Log in to play.'; end if;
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

-- ---------------------------------------------------------------- chip colors (both tables)
-- Each member picks the color of his chips (owner: striped casino chips, your color, stacking in front of you).
-- The keys are the page's CHIPS list in league.js; anything else is refused.
-- (card_chips is made with the other tables, above)

create or replace function public.card_chip(c text) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key();
begin
  if me is null then raise exception 'Log in to pick your chips.'; end if;
  if c is null or c !~ '^[a-z0-9-]{1,24}$' then raise exception 'Pick a chip color.'; end if;
  insert into public.card_chips (member_key, color) values (me, c)
    on conflict (member_key) do update set color = excluded.color, updated_at = now();
  update public.bj_tables set ver = ver + 1 where id in (select table_id from public.bj_seats where member_key = me);
end $$;

-- everyone's color: { key: color }
create or replace function public.card_chips_all() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.my_key() is null then null else coalesce(jsonb_object_agg(member_key, color), '{}'::jsonb) end from public.card_chips
$$;
revoke execute on function public.card_chip(text), public.card_chips_all() from public, anon;
grant execute on function public.card_chip(text), public.card_chips_all() to authenticated;

revoke execute on function public.bj_bump(bigint), public.bj_shuffle(bigint), public.bj_draw(bigint), public.bj_finish(bigint),
  public.bj_next(bigint), public.bj_deal(bigint), public.bj_try(bigint) from public, anon, authenticated;
revoke execute on function public.bj_tick(bigint), public.bj_load(bigint), public.bj_sit(bigint, int), public.bj_leave(bigint),
  public.bj_bet(bigint, int), public.bj_act(bigint, text), public.bj_reload(bigint) from public, anon;
grant execute on function public.bj_tick(bigint), public.bj_load(bigint), public.bj_sit(bigint, int), public.bj_leave(bigint),
  public.bj_bet(bigint, int), public.bj_act(bigint, text), public.bj_reload(bigint) to authenticated;

do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'bj_tables') then
    alter publication supabase_realtime add table public.bj_tables;
  end if;
end $$;
