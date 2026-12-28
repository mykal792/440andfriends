-- Blackjack streaks (owner, Dec 2026): the run you're on right now, wins or losses, plus your longest losing streak
-- beside the longest winning one. Same counting as the winning streak from 056: every hand counts (a split = two hands),
-- a push doesn't break either run, and match hands stay out of the everyday numbers.
alter table public.bj_chips add column if not exists loss_streak  int not null default 0;   -- hands lost in a row
alter table public.bj_chips add column if not exists worst_streak int not null default 0;   -- most lost in a row

-- fill both in from every everyday hand played so far
with h as (
  select h.member_key, h.result, count(*) filter (where h.result in ('win', 'bj')) over w as g
  from public.bj_hands h join public.bj_rounds r on r.id = h.round_id
  where h.result in ('win', 'bj', 'lose', 'bust') and r.tourney_id is null
  window w as (partition by h.member_key order by h.round_id, h.seat, h.idx)
), runs as (
  select member_key, g, max(g) over (partition by member_key) as last_g,
         count(*) filter (where result in ('lose', 'bust')) as n
  from h group by member_key, g
), t as (
  select member_key, max(n) as worst, coalesce(max(n) filter (where g = last_g), 0) as cur from runs group by member_key
)
update public.bj_chips c set worst_streak = t.worst, loss_streak = t.cur from t where t.member_key = c.member_key;

-- the run inside one match, worked out from its hands
create or replace function public.bj_match_run(x bigint, k text) returns int
language sql stable security definer set search_path = public as $$
  with h as (
    select h.result in ('win', 'bj') as won, row_number() over (order by h.round_id desc, h.idx desc) as i
    from public.bj_hands h join public.bj_rounds r on r.id = h.round_id
    where r.tourney_id = x and h.member_key = k and h.result in ('win', 'bj', 'lose', 'bust')
  ), f as (select won from h where i = 1),
  n as (select count(*)::int as n from h where i < coalesce((select min(i) from h where won <> (select won from f)), 2147483647))
  select coalesce((select case when (select won from f) then n else -n end from n where n > 0), 0)
$$;
revoke execute on function public.bj_match_run(bigint, text) from public, anon, authenticated;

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
        loss_streak = case when res in ('lose', 'bust') then loss_streak + 1 when res = 'push' then loss_streak else 0 end,
        worst_streak = greatest(worst_streak, case when res in ('lose', 'bust') then loss_streak + 1 else 0 end),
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
    -- your run right now: 4 = won 4 in a row, -3 = lost 3 in a row (in a match: that match's hands only)
    'streak', case when exists (select 1 from mt) then public.bj_match_run((select id from x), (select k from me))
              else coalesce((select case when streak > 0 then streak else -loss_streak end from public.bj_chips where member_key = (select k from me)), 0) end,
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
                'best_win', c.best_win, 'best_chips', c.best_chips, 'best_streak', c.best_streak,
                'streak', c.streak, 'loss_streak', c.loss_streak, 'worst_streak', c.worst_streak)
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
