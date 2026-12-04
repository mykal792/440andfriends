-- 016: Touchdown Syndicate - each member can pick a player only once a season
-- (no riding the same guy every week). Also lets the commish delete any pick at
-- any time, e.g. to free up a player whose pick didn't count because he didn't
-- play. Run after 015. Running it again is harmless.

create unique index if not exists td_picks_once_a_season
  on public.td_picks (season, member_key, player_id);

drop policy if exists "commish clears picks" on public.td_picks;
create policy "commish clears picks" on public.td_picks for delete to authenticated
  using (public.is_commish());
