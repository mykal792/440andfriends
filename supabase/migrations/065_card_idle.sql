-- 065: idle players leave the card tables by themselves (owner, Dec 2026: Scarpitti sat at blackjack all night with the page shut).
--   Every open table page says "still here" (card_here) every 15 s while it's on screen. seen_at on each seat.
--   Off the page 2 minutes = AWAY: poker deals him out (and deals him back in the moment he's back on the page);
--     blackjack shows Away on his plate.
--   Stood up for him (stack back to the bank at poker, bet back at blackjack):
--     poker: 10 minutes away, for any reason (off the page, or timed out and never tapped I'm back);
--     blackjack: 10 minutes off the page, or 15 minutes without a bet.
--     Never a blackjack tournament player while it runs (his clock already plays the min bet for him).
--   pg_cron runs card_sweep() every minute, so it happens with nobody watching too.
--   bj_leave / poker_leave now hand off to bj_leave_as / poker_leave_as (same steps, any player).

alter table public.poker_seats add column if not exists seen_at timestamptz not null default now();
alter table public.poker_seats add column if not exists away_at timestamptz;
alter table public.poker_seats add column if not exists gone boolean not null default false;   -- away because the page was shut
alter table public.bj_seats add column if not exists seen_at timestamptz not null default now();
alter table public.bj_seats add column if not exists acted_at timestamptz not null default now();

-- a blackjack bet going UP = he's playing (the deal moving it into the hand takes it down, so that doesn't count)
create or replace function public.bj_seat_acted() returns trigger
language plpgsql as $$
begin
  if new.bet > old.bet then new.acted_at := now(); end if;
  return new;
end $$;
drop trigger if exists bj_seat_acted on public.bj_seats;
create trigger bj_seat_acted before update of bet on public.bj_seats for each row execute function public.bj_seat_acted();

-- "I'm still here", from the open page. A poker player set away only because his page was shut is dealt back in.
create or replace function public.card_here(game text, tid bigint) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); back boolean;
begin
  if me is null then return; end if;
  if game = 'poker' then
    update public.poker_seats set seen_at = now() where table_id = tid and member_key = me;
    update public.poker_seats set away = false, gone = false, away_at = null
      where table_id = tid and member_key = me and away and gone returning true into back;
    if back then perform public.poker_bump(tid); end if;
  elsif game = 'bj' then
    update public.bj_seats set seen_at = now() where table_id = tid and member_key = me;
  end if;
end $$;

create or replace function public.poker_leave_as(tid bigint, me text) returns void
language plpgsql security definer set search_path = public as $$
declare t public.poker_tables; h public.poker_hands; mine int;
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

create or replace function public.poker_leave(tid bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.poker_leave_as(tid, public.my_key());
end $$;

create or replace function public.bj_leave_as(tid bigint, me text) returns void
language plpgsql security definer set search_path = public as $$
declare t public.bj_tables; st public.bj_seats; r public.bj_rounds; x public.bj_tourneys; tour bigint;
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

create or replace function public.bj_leave(tid bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.bj_leave_as(tid, public.my_key());
end $$;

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
                'turn_s', t.turn_s, 'bet_s', t.bet_s, 'bet_until', t.bet_until, 'ver', t.ver, 'felt', t.felt) from t),
    'seats', (select coalesce(jsonb_agg(jsonb_build_object('seat', s.seat, 'key', s.member_key, 'bet', s.bet, 'last_bet', s.last_bet, 'chip', cc.color, 'away', s.seen_at < now() - interval '2 minutes') order by s.seat), '[]'::jsonb)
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

create or replace function public.card_sweep() returns void
language plpgsql security definer set search_path = public as $$
declare s record;
begin
  -- poker: off the page 2 minutes = dealt out
  for s in update public.poker_seats set away = true, gone = true
             where not away and not leaving and seen_at < now() - interval '2 minutes' returning table_id loop
    perform public.poker_bump(s.table_id);
  end loop;
  update public.poker_seats set away_at = now() where away and away_at is null;
  update public.poker_seats set away_at = null, gone = false where not away and (away_at is not null or gone);
  -- poker: 10 minutes away = stood up (mid-hand he folds on his turn and goes when the hand ends, like standing up)
  for s in select table_id, member_key from public.poker_seats
             where away and not leaving and away_at < now() - interval '10 minutes' loop
    perform public.poker_leave_as(s.table_id, s.member_key);
  end loop;
  -- blackjack: away tags need a redraw once someone crosses the 2-minute line
  for s in select distinct table_id from public.bj_seats
             where seen_at between now() - interval '3 minutes' and now() - interval '2 minutes' loop
    perform public.bj_bump(s.table_id);
  end loop;
  -- blackjack: 10 minutes off the page or 15 minutes with no bet = stood up
  for s in select st.table_id, st.member_key from public.bj_seats st
             where (st.seen_at < now() - interval '10 minutes' or st.acted_at < now() - interval '15 minutes')
               and not exists (select 1 from public.bj_tables t join public.bj_tourneys x on x.id = t.tourney_id
                               join public.bj_tourney_players p on p.tourney_id = x.id
                               where t.id = st.table_id and x.state = 'running' and p.member_key = st.member_key) loop
    perform public.bj_leave_as(s.table_id, s.member_key);
  end loop;
end $$;

revoke execute on function public.poker_leave_as(bigint, text), public.bj_leave_as(bigint, text), public.card_sweep(),
  public.bj_seat_acted() from public, anon, authenticated;
revoke execute on function public.card_here(text, bigint) from public, anon;
grant execute on function public.card_here(text, bigint) to authenticated;

select cron.unschedule('440-card-sweep') where exists (select 1 from cron.job where jobname = '440-card-sweep');
select cron.schedule('440-card-sweep', '* * * * *', 'select public.card_sweep()');
