-- 050: Hold'em table set-up, Mixed games and a scheduled game time.
-- * poker_open: whoever sits down first at an empty table sets it up (game, buy-in, felt, card back) and sits, in one go.
-- * game 'mixed' = Hold'em, Omaha, 5-Card Draw in turn, each for one trip of the button around the table
--   (mix_i = the game now, mix_left = hands left in it). Each hand still keeps its own game.
-- * next_at: the next poker night, set by any member (poker_schedule), shown on the page and in the invite. No emails.

alter table public.poker_tables drop constraint if exists poker_tables_game_check;
alter table public.poker_tables add constraint poker_tables_game_check check (game in ('holdem', 'omaha', 'draw', 'mixed'));
alter table public.poker_tables add column if not exists mix_i int not null default -1;
alter table public.poker_tables add column if not exists mix_left int not null default 0;
alter table public.poker_tables add column if not exists next_at timestamptz;
alter table public.poker_tables add column if not exists next_by text;

create or replace function public.poker_start(tid bigint) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  t public.poker_tables; ins int[]; cnt int; nh int; hole text[]; btn int; sbs int; bbs int; deck text[]; hid bigint; hn int; i int; s int; blind int; gm text;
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
  -- Mixed: Hold'em, Omaha, Draw in turn, each for one trip of the button round the table (as many hands as guys dealt in)
  gm := t.game;
  if gm = 'mixed' then
    if t.mix_left <= 0 then t.mix_i := (t.mix_i + 1) % 3; t.mix_left := cnt; end if;
    gm := (array['holdem', 'omaha', 'draw'])[t.mix_i + 1];
    update public.poker_tables set mix_i = t.mix_i, mix_left = t.mix_left - 1 where id = tid;
  end if;
  deck := array(select r || su from unnest(string_to_array('2,3,4,5,6,7,8,9,T,J,Q,K,A', ',')) r
                  cross join unnest(array['s', 'h', 'd', 'c']) su order by random());
  select coalesce(max(n), 0) + 1 into hn from public.poker_hands where table_id = tid;
  nh := case gm when 'omaha' then 4 when 'draw' then 5 else 2 end;
  -- board = the five community cards; for draw it's the rest of the deck (the draw pile), never shown
  insert into public.poker_hands (table_id, n, game, board, button, sb_seat, bb_seat, cur_bet, min_raise, to_act)
    values (tid, hn, gm, case when gm = 'draw' then deck[nh * cnt + 1 : 52] else deck[nh * cnt + 1 : nh * cnt + 5] end,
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

create or replace function public.poker_load(tid bigint) returns jsonb
language sql stable security definer set search_path = public as $$
  with me as (select public.my_key() k),
  t as (select * from public.poker_tables where id = tid),
  h as (select hh.* from public.poker_hands hh, t where hh.id = t.hand_id)
  select case when (select k from me) is null then null else jsonb_build_object(
    'now', now(), 'me', (select k from me),
    'table', (select jsonb_build_object('id', id, 'name', name, 'sb', sb, 'bb', bb, 'buy_in', buy_in, 'seats', seats,
                'turn_s', turn_s, 'game', game, 'felt', felt, 'back', back, 'ver', ver,
                'mix_i', mix_i, 'mix_left', mix_left, 'next_at', next_at, 'next_by', next_by) from t),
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

-- Pick the game (next hand on); 'mixed' starts the rotation over at Hold'em.
create or replace function public.poker_game(tid bigint, g text) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key();
begin
  perform 1 from public.poker_tables where id = tid for update;
  if me is null then raise exception 'Log in first.'; end if;
  if not public.is_commish() and exists (select 1 from public.poker_seats where table_id = tid) then
    raise exception 'Only the commish can change the game while guys are sitting.';
  end if;
  if g is null or g not in ('holdem', 'omaha', 'draw', 'mixed') then raise exception 'Pick a game.'; end if;
  update public.poker_tables set game = g, mix_i = -1, mix_left = 0 where id = tid;
  perform public.poker_bump(tid);
end $$;

-- The first one in sets up the table and sits down. If someone beat him to it, nothing changes.
create or replace function public.poker_open(tid bigint, g text, cents int, felt_key text, back_key text, s int) returns void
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
  bbv := greatest(2, round(cents / 100.0)::int);
  update public.poker_tables set game = g, mix_i = -1, mix_left = 0, buy_in = cents, bb = bbv, sb = greatest(1, bbv / 2),
    felt = coalesce(nullif(felt_key, ''), felt), back = coalesce(nullif(back_key, ''), back) where id = tid;
  insert into public.poker_seats (table_id, seat, member_key, stack) values (tid, s, me, cents);
  insert into public.poker_buyins (table_id, member_key, kind, amt) values (tid, me, 'buy', cents);
  perform public.poker_bump(tid);
end $$;

-- The next poker night (any member; null clears it). Only shown on the page and in the invite text.
create or replace function public.poker_schedule(tid bigint, at timestamptz) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key();
begin
  perform 1 from public.poker_tables where id = tid for update;
  if me is null then raise exception 'Log in first.'; end if;
  if at is not null and (at < now() - interval '1 hour' or at > now() + interval '120 days') then
    raise exception 'Pick a time in the next few months.';
  end if;
  update public.poker_tables set next_at = at, next_by = case when at is null then null else me end where id = tid;
  perform public.poker_bump(tid);
end $$;

revoke execute on function public.poker_open(bigint, text, int, text, text, int), public.poker_schedule(bigint, timestamptz) from public, anon;
grant execute on function public.poker_open(bigint, text, int, text, text, int), public.poker_schedule(bigint, timestamptz) to authenticated;
