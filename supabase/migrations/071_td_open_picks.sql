-- 071: Touchdown Syndicate - no limit on how often a member picks the same player (owner, Dec 2026: it's a
-- group bet, so first come, first served is the only rule). Takes out 016's once-a-season index. Still true
-- each week (015): one pick per member, one member per player, locked Sunday at noon.
-- Running it again is harmless.

drop index if exists public.td_picks_once_a_season;
