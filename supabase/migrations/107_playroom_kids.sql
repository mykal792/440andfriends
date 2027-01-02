-- 107: The Playroom: a member's kids (owner, Jan 2027: "whenever I'm logged in, I could say which kid was playing ... so they would know who was
-- online", so Izzy can play the other guys' kids). First names only, and only logged-in members can read them. A kid has no log in of
-- its own: whoever is logged in adds his kids and picks which one is playing (src/lib/playroom-kids.js). Who's on = Realtime presence with the
-- kid's id only, never a name; nothing about it is saved. Taken off = active false, so old games keep a name. Running it again is harmless.
create table if not exists public.playroom_kids (
  id         uuid primary key default gen_random_uuid(),
  member_key text not null references public.members(key) on delete cascade,
  name       text not null check (char_length(name) between 1 and 14),
  active     boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index if not exists playroom_kids_name on public.playroom_kids (member_key, lower(name)) where active;
alter table public.playroom_kids enable row level security;
revoke all on public.playroom_kids from public, anon, authenticated;
grant select on public.playroom_kids to authenticated;
drop policy if exists "members see the kids" on public.playroom_kids;
create policy "members see the kids" on public.playroom_kids for select to authenticated using (public.my_key() is not null);

-- add one of your kids, or (i given) change a name
create or replace function public.kid_save(n text, i uuid default null) returns public.playroom_kids
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); r public.playroom_kids; nm text := regexp_replace(btrim(coalesce(n, '')), '\s+', ' ', 'g');
begin
  if me is null then raise exception 'Log in first.'; end if;
  if char_length(nm) not between 1 and 14 then raise exception 'Type a first name, 14 letters at most.'; end if;
  if exists (select 1 from public.playroom_kids k where k.member_key = me and k.active and lower(k.name) = lower(nm) and k.id is distinct from i) then
    raise exception 'You already have a % on here.', nm; end if;
  if i is null then
    if (select count(*) from public.playroom_kids k where k.member_key = me and k.active) >= 8 then raise exception 'That''s the most kids one dad can add.'; end if;
    insert into public.playroom_kids (member_key, name) values (me, nm) returning * into r;
  else
    update public.playroom_kids k set name = nm where k.id = i and k.member_key = me and k.active returning * into r;
    if r.id is null then raise exception 'That kid isn''t on your list.'; end if;
  end if;
  return r;
end $$;
revoke execute on function public.kid_save(text, uuid) from public, anon;
grant execute on function public.kid_save(text, uuid) to authenticated;

create or replace function public.kid_remove(i uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.my_key() is null then raise exception 'Log in first.'; end if;
  update public.playroom_kids k set active = false where k.id = i and k.member_key = public.my_key();
end $$;
revoke execute on function public.kid_remove(uuid) from public, anon;
grant execute on function public.kid_remove(uuid) to authenticated;
notify pgrst, 'reload schema';
