-- 097: take the Friendly hands already counted out of poker_stats (owner, Dec 2026: "Take them out"). Runs after 096.
-- A hand doesn't say which kind of table it was, but the money rows do (a table can't switch while anyone sits): the last
-- buy-in by anyone in the hand, before it started. No buy-in left to go by (a Reset deleted it) = the hand stays.
-- Only hands his row still counts (the newest `hands` of his, like 094), so a Reset stays reset. Members with no Friendly
-- hand aren't touched. Counts are subtracted; biggest pot and best hand are worked out again from what's left.
-- poker_stats_before_097 = the numbers as they were, in case this has to be undone. A second run changes nothing (cash_only).

create table if not exists public.poker_stats_before_097 as select * from public.poker_stats;
alter table public.poker_stats_before_097 enable row level security;
revoke all on public.poker_stats_before_097 from public, anon, authenticated;

alter table public.poker_stats add column if not exists cash_only boolean not null default false;

with h as (
  select h.id, h.game, h.board, h.ended_at, coalesce((h.result ->> 'showdown')::boolean, false) as sd,
         coalesce((select b.fun from public.poker_buyins b
                    where b.table_id = h.table_id and b.kind = 'buy' and b.at <= h.started_at
                      and b.member_key in (select member_key from public.poker_players where hand_id = h.id)
                    order by b.at desc, b.id desc limit 1), false) as fun
    from public.poker_hands h
   where h.street = 'done' and h.result is not null and h.ended_at is not null
     and not coalesce((h.result ->> 'closed')::boolean, false)
),
top as (
  select h.id, max(public.poker_best(h.game, p.hole, h.board)) as top
    from h join public.poker_players p on p.hand_id = h.id where h.sd and not p.folded group by h.id
),
r as (
  select p.member_key, h.fun, h.sd, p.folded, p.won, p.total, p.vpip, p.pfr,
         h.ended_at >= timestamptz '2026-12-30 04:18:00+00' as tracked,
         case when h.sd then public.poker_best(h.game, p.hole, h.board) end as best, t.top,
         row_number() over (partition by p.member_key order by h.ended_at desc, h.id desc) as rn
    from h join public.poker_players p on p.hand_id = h.id left join top t on t.id = h.id
),
x as (
  select r.member_key,
         count(*) filter (where r.fun) as hands,
         count(*) filter (where r.fun and r.won > 0) as won,
         coalesce(sum(r.won - r.total) filter (where r.fun), 0) as net,
         count(*) filter (where r.fun and r.tracked) as tracked,
         count(*) filter (where r.fun and r.tracked and r.vpip) as vpip,
         count(*) filter (where r.fun and r.tracked and r.pfr) as pfr,
         count(*) filter (where r.fun and r.sd and not r.folded) as sd,
         count(*) filter (where r.fun and r.sd and not r.folded and r.won > 0) as sd_won,
         count(*) filter (where r.fun and r.sd and r.folded and r.best > r.top) as folded_win,
         coalesce(max(r.won) filter (where not r.fun and r.won > r.total), 0) as best_pot,
         coalesce(max(r.best) filter (where not r.fun and r.sd and not r.folded), 0) as best_hand
    from r join public.poker_stats s on s.member_key = r.member_key
   where not s.cash_only and r.rn <= s.hands
   group by r.member_key
)
update public.poker_stats s set
  hands = greatest(s.hands - x.hands, 0), won = greatest(s.won - x.won, 0), net = s.net - x.net,
  tracked = greatest(s.tracked - x.tracked, 0), vpip = greatest(s.vpip - x.vpip, 0), pfr = greatest(s.pfr - x.pfr, 0),
  sd = greatest(s.sd - x.sd, 0), sd_won = greatest(s.sd_won - x.sd_won, 0), folded_win = greatest(s.folded_win - x.folded_win, 0),
  best_pot = x.best_pot, best_hand = x.best_hand, updated_at = now()
  from x where x.member_key = s.member_key and x.hands > 0 and not s.cash_only;

update public.poker_stats set cash_only = true where not cash_only;
alter table public.poker_stats alter column cash_only set default true;   -- 096: every new hand counted is a cash hand
