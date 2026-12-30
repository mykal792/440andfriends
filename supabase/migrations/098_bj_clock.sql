-- 098: the blackjack turn clock is a table setting, OFF by default (owner, Dec 2026: "make it off by default and the ability to
-- turn it off and on in the settings"). Same idea as poker's (053): off = 86400 s (a day), else 10 s to 5 min.
-- The commish any time, anyone while nobody else sits (the rule bj_look has). Takes effect on the next turn.
-- With no clock a man who shuts the page on his turn would hold everybody up: off the page 2 minutes = he stands.
alter table public.bj_tables drop constraint if exists bj_tables_turn_s_check;
alter table public.bj_tables add constraint bj_tables_turn_s_check check (turn_s between 10 and 300 or turn_s = 86400);
alter table public.bj_tables alter column turn_s set default 86400;
update public.bj_tables set turn_s = 86400, ver = ver + 1 where id is not null;
update public.bj_rounds r set deadline = now() + interval '1 day'
  where r.phase = 'play' and exists (select 1 from public.bj_tables t where t.round_id = r.id);

create or replace function public.bj_clock(tid bigint, secs int) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); t public.bj_tables;
begin
  select * into t from public.bj_tables where id = tid for update;
  if me is null or t.id is null then raise exception 'Log in first.'; end if;
  if not public.is_commish() and exists (select 1 from public.bj_seats where table_id = tid and member_key <> me) then
    raise exception 'Only the commish can change the clock while others are sitting.';
  end if;
  if secs is null or not (secs between 10 and 300 or secs = 86400) then raise exception 'Pick a clock from 10 seconds to 5 minutes, or off.'; end if;
  update public.bj_tables set turn_s = secs where id = tid;
  perform public.bj_bump(tid);
end $$;
revoke execute on function public.bj_clock(bigint, int) from public, anon;
grant execute on function public.bj_clock(bigint, int) to authenticated;

-- every minute: no clock, and the man whose turn it is has been off the page 2 minutes = he stands
create or replace function public.bj_gone_stand() returns void
language plpgsql security definer set search_path = public as $$
declare x record; t public.bj_tables; r public.bj_rounds;
begin
  for x in select id from public.bj_tables where turn_s = 86400 loop
    select * into t from public.bj_tables where id = x.id for update;
    select * into r from public.bj_rounds where id = t.round_id;
    if r.id is null or r.phase <> 'play' or r.to_seat is null then continue; end if;
    if not exists (select 1 from public.bj_seats s join public.bj_hands h on h.round_id = r.id and h.seat = r.to_seat and h.idx = r.to_idx and h.member_key = s.member_key
                   where s.table_id = t.id and s.seat = r.to_seat and s.seen_at < now() - interval '2 minutes') then continue; end if;
    update public.bj_hands set done = true where round_id = r.id and seat = r.to_seat and not done;
    perform public.bj_next(r.id);
    perform public.bj_bump(t.id);
  end loop;
end $$;
revoke execute on function public.bj_gone_stand() from public, anon, authenticated;

select cron.unschedule('440-bj-gone') where exists (select 1 from cron.job where jobname = '440-bj-gone');
select cron.schedule('440-bj-gone', '* * * * *', 'select public.bj_gone_stand()');
