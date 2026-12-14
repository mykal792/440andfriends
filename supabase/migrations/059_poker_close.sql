-- 059: commish tools to clean up after a test night (owner, Dec 2026).
--   poker_close(tid): ends the table for everyone. A hand still going is called off (each player gets back what he put in),
--     then every seat is cashed out the way standing up does it and the seats are cleared. The table is empty again.
--   poker_wipe(): clears every bank, buy-in and stat (The money board, the bank, hands/won/net) = a clean start. Only while
--     nobody sits. For test money; there is no undo.
create or replace function public.poker_close(tid bigint) returns void
language plpgsql security definer set search_path = public as $$
declare t public.poker_tables; h public.poker_hands;
begin
  if not public.is_commish() then raise exception 'Only the commish can close the table.'; end if;
  select * into t from public.poker_tables where id = tid for update;
  if t.id is null then return; end if;
  select * into h from public.poker_hands where id = t.hand_id;
  if h.id is not null and h.street <> 'done' then
    update public.poker_seats s set stack = s.stack + p.total
      from public.poker_players p where p.hand_id = h.id and s.table_id = tid and s.seat = p.seat and s.member_key = p.member_key;
    update public.poker_hands set street = 'done', to_act = null, deadline = null, ended_at = now(),
      result = jsonb_build_object('pot', 0, 'showdown', false, 'winners', '[]'::jsonb, 'closed', true)
      where id = h.id;
  end if;
  insert into public.poker_buyins (table_id, member_key, kind, amt)
    select tid, member_key, 'cash', stack from public.poker_seats where table_id = tid;
  delete from public.poker_seats where table_id = tid;
  perform public.poker_bump(tid);
end $$;

create or replace function public.poker_wipe() returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_commish() then raise exception 'Only the banker can reset the bank.'; end if;
  if exists (select 1 from public.poker_seats where member_key is not null) then raise exception 'Close the table first.'; end if;
  delete from public.poker_bank where member_key is not null;
  delete from public.poker_buyins where member_key is not null;
  delete from public.poker_stats where member_key is not null;
  update public.poker_tables set ver = ver + 1 where id is not null;
end $$;

revoke execute on function public.poker_close(bigint), public.poker_wipe() from public, anon;
grant execute on function public.poker_close(bigint), public.poker_wipe() to authenticated;
