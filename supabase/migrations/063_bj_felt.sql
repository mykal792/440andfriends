-- Blackjack table color (owner, Dec 2026: "it needs to be more clear where the table options are ... I want the
-- experience to be the same as poker"). The blackjack page now has a lobby, a set-up screen and a Table settings link
-- like the poker room's; the felt colors are the poker ones (league.js POKER.felts). Same rule as poker_look:
-- the commish any time, anyone while nobody's sitting.
alter table public.bj_tables add column if not exists felt text not null default 'green';

create or replace function public.bj_look(tid bigint, felt_key text) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key();
begin
  perform 1 from public.bj_tables where id = tid for update;
  if me is null then raise exception 'Log in first.'; end if;
  if not public.is_commish() and exists (select 1 from public.bj_seats where table_id = tid and member_key <> me) then
    raise exception 'Only the commish can change the table while others are sitting.';
  end if;
  if coalesce(felt_key, '') !~ '^[a-z0-9-]{1,24}$' then raise exception 'Pick a table color.'; end if;
  update public.bj_tables set felt = felt_key where id = tid;
  perform public.bj_bump(tid);
end $$;
revoke execute on function public.bj_look(bigint, text) from public, anon;
grant execute on function public.bj_look(bigint, text) to authenticated;

-- bj_load as in 062, plus the table's felt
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
                'turn_s', t.turn_s, 'bet_s', t.bet_s, 'bet_until', t.bet_until, 'ver', t.ver, 'felt', t.felt) from t),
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
