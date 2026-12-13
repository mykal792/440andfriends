-- Hold'em: the turn clock is a table setting (owner, Dec 2026: 30 s felt rushed).
-- 30 s / 90 s / no clock. "No clock" = 86400 s (a day): nobody gets folded or set away for being slow.
-- The commish can change it any time, anyone while the table is empty (like the blinds). Takes effect on the next turn.
alter table public.poker_tables drop constraint if exists poker_tables_turn_s_check;
alter table public.poker_tables add constraint poker_tables_turn_s_check check (turn_s between 10 and 300 or turn_s = 86400);

create or replace function public.poker_clock(tid bigint, secs int) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); t public.poker_tables;
begin
  select * into t from public.poker_tables where id = tid for update;
  if me is null or t.id is null then raise exception 'Log in first.'; end if;
  if not public.is_commish() and exists (select 1 from public.poker_seats where table_id = tid) then
    raise exception 'Only the commish can change the clock while guys are sitting.';
  end if;
  if secs is null or not (secs between 10 and 300 or secs = 86400) then raise exception 'Pick a clock from 10 seconds to 5 minutes, or no clock.'; end if;
  update public.poker_tables set turn_s = secs where id = tid;
  perform public.poker_bump(tid);
end $$;

revoke execute on function public.poker_clock(bigint, int) from public, anon;
grant execute on function public.poker_clock(bigint, int) to authenticated;
