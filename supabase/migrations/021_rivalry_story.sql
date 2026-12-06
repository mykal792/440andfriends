-- 021: the whole story of a rivalry (History, The Trophy, The Bet) can be rewritten by
-- the two rivals (or the commish). Empty = the site shows the words from 440-data
-- rivalry/stories.json. Runs after 020 (rivalry_bets).
alter table public.rivalry_bets add column if not exists history text;
alter table public.rivalry_bets add column if not exists trophy text;

create or replace function public.set_rivalry_story(rkey text, hist text, troph text, bet text) returns public.rivalry_bets
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); r public.rivalry_bets;
begin
  if me is null then raise exception 'Log in to edit this rivalry'; end if;
  select * into r from public.rivalry_bets where rivalry_key = rkey;
  if not found then raise exception 'No such rivalry'; end if;
  if not (me = any(r.members) or public.is_commish()) then
    raise exception 'Only the two rivals can change this rivalry';
  end if;
  update public.rivalry_bets
     set history = nullif(left(btrim(hist), 4000), ''),
         trophy  = nullif(left(btrim(troph), 2000), ''),
         body    = nullif(left(btrim(bet), 600), ''),
         updated_by = me, updated_at = now()
   where rivalry_key = rkey
  returning * into r;
  return r;
end $$;
revoke all on function public.set_rivalry_story(text, text, text, text) from public, anon;
grant execute on function public.set_rivalry_story(text, text, text, text) to authenticated;
