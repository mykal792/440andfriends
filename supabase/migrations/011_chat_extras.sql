-- 011: live chat extras. Reactions on chat messages, replies, editing your own
-- messages, and the private-message rooms checked exactly (ready for DMs).
-- Run once in the Supabase SQL Editor. Running it again is harmless.

-- replies and edits
alter table public.chat_messages add column if not exists reply_to bigint references public.chat_messages(id) on delete set null;
alter table public.chat_messages add column if not exists edited_at timestamptz;
grant update (body, edited_at) on public.chat_messages to authenticated;
drop policy if exists "edit own chat" on public.chat_messages;
create policy "edit own chat" on public.chat_messages for update to authenticated
  using (author = public.my_key()) with check (author = public.my_key());

-- who can see a room: the league room for every member; a DM room
-- ('dm:<key>:<key>', keys in a-z order) only for those two. The commish doesn't see DMs.
create or replace function public.chat_room_ok(r text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.my_key() is not null and (
    r = 'league'
    or (r like 'dm:%:%' and public.my_key() in (split_part(r, ':', 2), split_part(r, ':', 3))
        and split_part(r, ':', 2) < split_part(r, ':', 3)
        and exists (select 1 from public.members where key = split_part(r, ':', 2))
        and exists (select 1 from public.members where key = split_part(r, ':', 3))))
$$;
drop policy if exists "members read chat" on public.chat_messages;
create policy "members read chat" on public.chat_messages for select to authenticated
  using (public.chat_room_ok(room));
drop policy if exists "members chat as themselves" on public.chat_messages;
create policy "members chat as themselves" on public.chat_messages for insert to authenticated
  with check (author = public.my_key() and public.chat_room_ok(room));

-- reactions: one per member per message (tap another one to change it)
create table if not exists public.chat_reactions (
  message_id bigint not null references public.chat_messages(id) on delete cascade,
  member_key text not null default public.my_key() references public.members(key),
  reaction   text not null check (reaction in ('heart', 'laugh', 'up', 'down', 'fire', 'haha', 'bang')),
  created_at timestamptz not null default now(),
  primary key (message_id, member_key)
);
grant select, insert, update, delete on public.chat_reactions to authenticated;
alter table public.chat_reactions enable row level security;
drop policy if exists "read chat reactions" on public.chat_reactions;
create policy "read chat reactions" on public.chat_reactions for select to authenticated
  using (exists (select 1 from public.chat_messages m where m.id = message_id));
drop policy if exists "react as yourself" on public.chat_reactions;
create policy "react as yourself" on public.chat_reactions for insert to authenticated
  with check (member_key = public.my_key() and exists (select 1 from public.chat_messages m where m.id = message_id));
drop policy if exists "change your chat reaction" on public.chat_reactions;
create policy "change your chat reaction" on public.chat_reactions for update to authenticated
  using (member_key = public.my_key()) with check (member_key = public.my_key());
drop policy if exists "remove your chat reaction" on public.chat_reactions;
create policy "remove your chat reaction" on public.chat_reactions for delete to authenticated
  using (member_key = public.my_key());

-- live updates: new/changed/removed reactions, and edited messages
alter table public.chat_reactions replica identity full;
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'chat_reactions') then
    alter publication supabase_realtime add table public.chat_reactions;
  end if;
end $$;
