-- 105: the match between Schilling and Chipper that wouldn't go away (owner, Jan 2027: call it off). One on one, still going; beer pong, or washers if there is no such beer pong match.
-- It goes away like "Call it off": no win or loss, its bell notices too. Only this pair, only matches from before this file. Running it again is harmless.
do $$
declare n int;
begin
  with gone as (delete from public.pong_matches where status = 'live' and a2 is null and least(a, b) = 'chipper' and greatest(a, b) = 'schilling' and created_at < '2027-01-01 20:20+00' returning id),
       bell as (delete from public.notifications where kind = 'pong' and link in (select '/pong/#m-' || id from gone))
  select count(*) into n from gone;
  if n = 0 then
    with gone as (delete from public.washer_matches where status = 'live' and a2 is null and least(a, b) = 'chipper' and greatest(a, b) = 'schilling' and created_at < '2027-01-01 20:20+00' returning id)
    delete from public.notifications where kind = 'washers' and link in (select '/washers/#m-' || id from gone);
  end if;
end $$;
