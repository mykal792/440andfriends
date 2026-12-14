-- 060: one player's Reset (Bank board row) now zeroes everything of his (owner, Dec 2026: his $80 of test buy-ins still showed
-- on The money board's All time after a reset): his bank rows, his buy-in / cash-out rows and his stats. He must be standing.
create or replace function public.poker_reset(who text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_commish() then raise exception 'Only the banker can reset a bank.'; end if;
  if exists (select 1 from public.poker_seats where member_key = who) then raise exception 'He has to stand up first.'; end if;
  perform pg_advisory_xact_lock(hashtext('poker-bank-' || who));
  delete from public.poker_bank where member_key = who;
  delete from public.poker_buyins where member_key = who;
  delete from public.poker_stats where member_key = who;
  update public.poker_tables set ver = ver + 1 where id is not null;
end $$;
