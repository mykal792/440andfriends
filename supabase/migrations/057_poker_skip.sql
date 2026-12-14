-- 057: the commish can skip a stuck turn (owner, Dec 2026: a no-clock table froze when a player left on his turn).
-- poker_skip runs that player's clock out now, so poker_tick does what a timeout does: check if he can, else fold, and he's away.
create or replace function public.poker_skip(tid bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_commish() then raise exception 'Only the commish can skip a turn'; end if;
  update public.poker_hands h set deadline = now()
    from public.poker_tables t
    where t.id = tid and h.id = t.hand_id and h.street <> 'done' and h.to_act is not null;
  perform public.poker_tick(tid);
end $$;
revoke execute on function public.poker_skip(bigint) from public, anon;
grant execute on function public.poker_skip(bigint) to authenticated;
