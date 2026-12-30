-- 093: more poker stats (owner, Dec 2026: "what the pros track"). Counted from now on, per member, every table:
--   tracked     hands dealt in since this went in (the base for the two % below; poker_stats.hands also counts older hands)
--   vpip        hands he put money in before the flop by choice (a call, bet or raise; posting a blind doesn't count)
--   pfr         hands he raised before the flop
--   sd / sd_won showdowns he was in / won (a share of a split pot counts as a win)
--   best_hand   the best hand he showed at a showdown (poker_best score; poker_hand_name turns it into words)
--   folded_win  hands he folded that would have won the showdown. Worked out only once the hand is over, from the
--               whole board, and only shown as a count, so it never gives away what anybody folded while it's going.
-- Nothing in poker_act / poker_finish changes: one trigger marks the moves, one adds them up when a hand ends.
-- poker_reset / poker_wipe already delete the poker_stats row, so these clear with it.

alter table public.poker_players add column if not exists vpip boolean not null default false;
alter table public.poker_players add column if not exists pfr  boolean not null default false;

alter table public.poker_stats add column if not exists tracked    int    not null default 0;
alter table public.poker_stats add column if not exists vpip       int    not null default 0;
alter table public.poker_stats add column if not exists pfr        int    not null default 0;
alter table public.poker_stats add column if not exists sd         int    not null default 0;
alter table public.poker_stats add column if not exists sd_won     int    not null default 0;
alter table public.poker_stats add column if not exists best_hand  bigint not null default 0;
alter table public.poker_stats add column if not exists folded_win int    not null default 0;

-- a move before the flop: a call / bet / raise / all-in = he chose to play; a bet / raise (or an all-in above everyone) = a raise
create or replace function public.poker_mark_move() returns trigger
language plpgsql security definer set search_path = public as $$
declare st text;
begin
  if new.last is not distinct from old.last or new.last is null then return new; end if;
  if new.last !~ '^(call|bet|raise|all in)' then return new; end if;
  select street into st from public.poker_hands where id = new.hand_id;
  if st <> 'preflop' then return new; end if;
  new.vpip := true;
  if new.last ~ '^(bet|raise)' or (new.last = 'all in' and new.bet > coalesce(
       (select max(bet) from public.poker_players where hand_id = new.hand_id and seat <> new.seat), 0)) then
    new.pfr := true;
  end if;
  return new;
end $$;
drop trigger if exists poker_mark_move on public.poker_players;
create trigger poker_mark_move before update of last on public.poker_players
  for each row execute function public.poker_mark_move();

-- a hand is over: add it up (called-off hands, result.closed, don't count, same as poker_finish never running for them)
create or replace function public.poker_count_hand() returns trigger
language plpgsql security definer set search_path = public as $$
declare sd boolean; top bigint;
begin
  if new.street <> 'done' or old.street = 'done' or new.result is null or coalesce((new.result ->> 'closed')::boolean, false) then
    return new;
  end if;
  sd := coalesce((new.result ->> 'showdown')::boolean, false);
  if sd then
    select max(public.poker_best(new.game, hole, new.board)) into top from public.poker_players where hand_id = new.id and not folded;
  end if;
  insert into public.poker_stats as s (member_key, tracked, vpip, pfr, sd, sd_won, best_hand, folded_win)
    select p.member_key, 1, p.vpip::int, p.pfr::int,
           (sd and not p.folded)::int,
           (sd and not p.folded and p.won > 0)::int,
           case when sd and not p.folded then public.poker_best(new.game, p.hole, new.board) else 0 end,
           (sd and p.folded and public.poker_best(new.game, p.hole, new.board) > top)::int
      from public.poker_players p where p.hand_id = new.id
  on conflict (member_key) do update set
    tracked = s.tracked + 1, vpip = s.vpip + excluded.vpip, pfr = s.pfr + excluded.pfr,
    sd = s.sd + excluded.sd, sd_won = s.sd_won + excluded.sd_won,
    best_hand = greatest(s.best_hand, excluded.best_hand), folded_win = s.folded_win + excluded.folded_win, updated_at = now();
  return new;
end $$;
drop trigger if exists poker_count_hand on public.poker_hands;
create trigger poker_count_hand after update of street on public.poker_hands
  for each row execute function public.poker_count_hand();

revoke execute on function public.poker_mark_move(), public.poker_count_hand() from public, anon, authenticated;

-- the Stats board: members only, everyone's numbers (no cards in it)
create or replace function public.poker_stat_board() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.my_key() is null then null else (
    select coalesce(jsonb_agg(jsonb_build_object('key', member_key, 'hands', hands, 'won', won, 'net', net, 'best', best_pot,
             'tracked', tracked, 'vpip', vpip, 'pfr', pfr, 'sd', sd, 'sd_won', sd_won, 'folded_win', folded_win,
             'best_hand', case when best_hand > 0 then public.poker_hand_name(best_hand) end, 'best_score', best_hand)
             order by hands desc), '[]'::jsonb)
      from public.poker_stats where hands > 0 or tracked > 0) end
$$;
revoke execute on function public.poker_stat_board() from public, anon;
grant execute on function public.poker_stat_board() to authenticated;
