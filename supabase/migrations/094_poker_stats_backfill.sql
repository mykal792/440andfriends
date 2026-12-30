-- 094: fill in the 093 stats that can be worked out from hands played before 093 went in (owner, Dec 2026:
-- "fill in what you can"). Every finished hand still has everyone's cards, the board and who won, so:
--   sd / sd_won   showdowns he was in / won
--   best_hand     the best hand he showed at a showdown
--   folded_win    hands he folded that would have won the showdown
-- Plays (vpip) and Raises (pfr) can't be: an old hand only kept each man's LAST move, not every move.
-- Which old hands: only the ones his poker_stats row still counts (hands - tracked), newest first, so a
-- commish Reset / Reset everyone (which deleted his row) keeps the hands before it out. 093 was applied at
-- 2026-12-30 04:18 UTC; hands that ended after that were already counted by its trigger.
-- Runs once per member (backfilled flag), so a second run changes nothing.

alter table public.poker_stats add column if not exists backfilled boolean not null default false;

with old as (
  select h.id, h.game, h.board, (h.result ->> 'showdown')::boolean as sd, p.member_key, p.hole, p.folded, p.won,
         row_number() over (partition by p.member_key order by h.ended_at desc, h.id desc) as rn
    from public.poker_hands h join public.poker_players p on p.hand_id = h.id
   where h.street = 'done' and h.result is not null and h.ended_at is not null
     and h.ended_at < timestamptz '2026-12-30 04:18:00+00'
     and not coalesce((h.result ->> 'closed')::boolean, false)
),
mine as (
  select o.* from old o join public.poker_stats s on s.member_key = o.member_key
   where not s.backfilled and o.rn <= greatest(s.hands - s.tracked, 0)
),
tops as (
  select id, max(public.poker_best(game, hole, board)) as top from old where sd and not folded group by id
),
sums as (
  select m.member_key,
         count(*) filter (where m.sd and not m.folded) as sd,
         count(*) filter (where m.sd and not m.folded and m.won > 0) as sd_won,
         coalesce(max(public.poker_best(m.game, m.hole, m.board)) filter (where m.sd and not m.folded), 0) as best_hand,
         count(*) filter (where m.sd and m.folded and public.poker_best(m.game, m.hole, m.board) > t.top) as folded_win
    from mine m left join tops t on t.id = m.id
   group by m.member_key
)
update public.poker_stats s set
  sd = s.sd + x.sd, sd_won = s.sd_won + x.sd_won, best_hand = greatest(s.best_hand, x.best_hand),
  folded_win = s.folded_win + x.folded_win, updated_at = now()
  from sums x where x.member_key = s.member_key and not s.backfilled;

update public.poker_stats set backfilled = true where not backfilled;
