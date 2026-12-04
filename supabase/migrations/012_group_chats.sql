-- 012: group chats. A group is a room 'g:<random id>' with a member list; only
-- the people on the list can read it or post in it (the commish too: not on the
-- list, can't see it). Anyone in a group can add people, rename it, or leave.
-- Run after 011. Running it again is harmless.

create table if not exists public.chat_rooms (
  id         text primary key check (id ~ '^g:[0-9a-f-]{36}$'),
  name       text check (char_length(name) <= 40),
  created_by text not null default public.my_key() references public.members(key),
  created_at timestamptz not null default now()
);
create table if not exists public.chat_room_members (
  room       text not null references public.chat_rooms(id) on delete cascade,
  member_key text not null references public.members(key),
  added_by   text not null default public.my_key() references public.members(key),
  added_at   timestamptz not null default now(),
  primary key (room, member_key)
);

-- am I in this group? (security definer so the member list's own rules can use it)
create or replace function public.in_chat_room(r text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.chat_room_members where room = r and member_key = public.my_key())
$$;

-- start a group: you + the people picked, in one go. Returns the new room id.
create or replace function public.start_chat_group(people text[]) returns text
language plpgsql volatile security definer set search_path = public as $$
declare me text := public.my_key(); r text := 'g:' || gen_random_uuid()::text;
begin
  if me is null then raise exception 'members only'; end if;
  insert into public.chat_rooms (id, created_by) values (r, me);
  insert into public.chat_room_members (room, member_key, added_by)
    select r, m.key, me from public.members m where m.key = me or m.key = any(people);
  return r;
end $$;
revoke all on function public.start_chat_group(text[]) from public, anon;
grant execute on function public.start_chat_group(text[]) to authenticated;

-- the room check from 011, now with groups
create or replace function public.chat_room_ok(r text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.my_key() is not null and (
    r = 'league'
    or (r like 'dm:%:%' and public.my_key() in (split_part(r, ':', 2), split_part(r, ':', 3))
        and split_part(r, ':', 2) < split_part(r, ':', 3)
        and exists (select 1 from public.members where key = split_part(r, ':', 2))
        and exists (select 1 from public.members where key = split_part(r, ':', 3)))
    or (r like 'g:%' and public.in_chat_room(r)))
$$;

grant select, update (name) on public.chat_rooms to authenticated;
grant select, insert, delete on public.chat_room_members to authenticated;
alter table public.chat_rooms enable row level security;
alter table public.chat_room_members enable row level security;

drop policy if exists "see your groups" on public.chat_rooms;
create policy "see your groups" on public.chat_rooms for select to authenticated
  using (public.in_chat_room(id) or created_by = public.my_key());
drop policy if exists "start a group" on public.chat_rooms;  -- groups start through start_chat_group()
drop policy if exists "rename your group" on public.chat_rooms;
create policy "rename your group" on public.chat_rooms for update to authenticated
  using (public.in_chat_room(id)) with check (public.in_chat_room(id));

drop policy if exists "see who's in your groups" on public.chat_room_members;
create policy "see who's in your groups" on public.chat_room_members for select to authenticated
  using (public.in_chat_room(room) or added_by = public.my_key());
drop policy if exists "add people to your groups" on public.chat_room_members;
create policy "add people to your groups" on public.chat_room_members for insert to authenticated
  with check (added_by = public.my_key() and public.in_chat_room(room));
drop policy if exists "leave a group" on public.chat_room_members;
create policy "leave a group" on public.chat_room_members for delete to authenticated
  using (member_key = public.my_key());

drop function if exists public.started_chat_room(text);  -- from an earlier draft

-- live: being added to a group, renames
alter table public.chat_room_members replica identity full;
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'chat_room_members') then
    alter publication supabase_realtime add table public.chat_room_members;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'chat_rooms') then
    alter publication supabase_realtime add table public.chat_rooms;
  end if;
end $$;
