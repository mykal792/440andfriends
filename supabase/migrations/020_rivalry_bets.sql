-- 020: the bet on each Rivalry Week rivalry, written by the two rivals themselves.
-- Everyone (signed in or not) can read the bets. Only the two members of a rivalry
-- (or the commish) can change its bet, and only through set_rivalry_bet().
-- No row / empty text = the site shows the bet from 440-data rivalry/stories.json.
create table if not exists public.rivalry_bets (
  rivalry_key text primary key,
  members     text[] not null,
  body        text,
  updated_by  text references public.members(key),
  updated_at  timestamptz
);

insert into public.rivalry_bets (rivalry_key, members) values
  ('gateway',   array['schilling','scarpitti']),
  ('hate',      array['gangus','anthony']),
  ('redhair',   array['greg','graham']),
  ('leftovers', array['hayden','garrett']),
  ('dope',      array['scotty','coyne'])
on conflict (rivalry_key) do update set members = excluded.members;

alter table public.rivalry_bets enable row level security;
drop policy if exists "anyone reads rivalry bets" on public.rivalry_bets;
create policy "anyone reads rivalry bets" on public.rivalry_bets for select to anon, authenticated using (true);
grant select on public.rivalry_bets to anon, authenticated;

create or replace function public.set_rivalry_bet(rkey text, txt text) returns public.rivalry_bets
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); r public.rivalry_bets;
begin
  if me is null then raise exception 'Log in to edit the bet'; end if;
  select * into r from public.rivalry_bets where rivalry_key = rkey;
  if not found then raise exception 'No such rivalry'; end if;
  if not (me = any(r.members) or public.is_commish()) then
    raise exception 'Only the two rivals can change this bet';
  end if;
  update public.rivalry_bets
     set body = nullif(left(btrim(txt), 600), ''), updated_by = me, updated_at = now()
   where rivalry_key = rkey
  returning * into r;
  return r;
end $$;
revoke all on function public.set_rivalry_bet(text, text) from public, anon;
grant execute on function public.set_rivalry_bet(text, text) to authenticated;
