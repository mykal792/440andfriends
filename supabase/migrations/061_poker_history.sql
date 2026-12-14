-- 061: Hand history for tonight (owner, Dec 2026: "if you missed the first 5 hands, you want to see what happened").
-- poker_history(tid) = every hand at the table that finished tonight (a night runs 8 AM to 8 AM Eastern, poker_night),
-- newest first, up to 60, in poker_load's hand shape: the board as far as it was turned, the result, and each player's cards
-- + hand name ONLY when they were shown at a showdown (folded and fold-win hands stay hidden, like at the table).
-- Hands the commish called off (poker_close: result.closed) are left out. Members only.
create or replace function public.poker_history(tid bigint) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.my_key() is null then null else coalesce((
    select jsonb_agg(x.j order by x.id desc) from (
      select h.id, jsonb_build_object('id', h.id, 'n', h.n, 'game', h.game, 'result', h.result, 'ended_at', h.ended_at,
        'board', case when h.game = 'draw' then '[]'::jsonb else to_jsonb(h.board[1 : h.shown]) end,
        'players', (select jsonb_agg(jsonb_build_object('seat', p.seat, 'key', p.member_key, 'total', p.total, 'won', p.won,
            'folded', p.folded,
            'cards', case when (h.result ->> 'showdown')::boolean and not p.folded then to_jsonb(p.hole) end,
            'hand', case when (h.result ->> 'showdown')::boolean and not p.folded
                         then public.poker_hand_name(public.poker_best(h.game, p.hole, h.board[1 : greatest(h.shown, 0)])) end
          ) order by p.seat) from public.poker_players p where p.hand_id = h.id)) j
      from public.poker_hands h
      where h.table_id = tid and h.street = 'done' and h.ended_at is not null
        and public.poker_night(h.ended_at) = public.poker_night(now())
        and coalesce((h.result ->> 'closed')::boolean, false) = false
      order by h.id desc limit 60) x), '[]'::jsonb) end
$$;
revoke all on function public.poker_history(bigint) from public, anon;
grant execute on function public.poker_history(bigint) to authenticated;
