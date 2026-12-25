-- 080: @mentions in the live chat (owner, Dec 2026). "@Coyne" in the league chat, a card table's chat or a group chat
-- puts the same bell notice in his bell as a comment does (046: kind 'mention', email off unless he turned it on).
-- In a group only the people in it can be mentioned (nobody outside ever sees a word of it). DMs never send one.
-- The notice's link opens the chat at that message: '/?chat=<room>&m=<message id>'; a table's chat opens on its own page.
-- Deleting a message for everyone takes its notices away too. Run after 046. Running it again is harmless.

create or replace function public.chat_link(room text, id bigint) returns text
language sql immutable as $$
  select case room when 'cardroom' then '/poker/' when 'cardroom:blackjack' then '/blackjack/' else '/' end
    || '?chat=' || room || '&m=' || id
$$;

create or replace function public.chat_mentions() returns trigger
language plpgsql security definer set search_path = public as $$
declare outside text[] := '{}';
begin
  if tg_op = 'DELETE' then
    delete from public.notifications where kind = 'mention' and link = public.chat_link(old.room, old.id);
    return old;
  end if;
  if new.room like 'g:%' then
    select coalesce(array_agg(m.key), '{}') into outside from public.members m
     where not exists (select 1 from public.chat_room_members r where r.room::text = new.room and r.member_key = m.key);
  elsif new.room not in ('league', 'cardroom', 'cardroom:blackjack') then
    return new;
  end if;
  perform public.notify_mentions(new.body, new.author, public.chat_link(new.room, new.id), null, null, outside);
  return new;
end $$;
revoke all on function public.chat_mentions() from public, anon, authenticated;
drop trigger if exists chat_mentions on public.chat_messages;
create trigger chat_mentions after insert or delete on public.chat_messages
  for each row execute function public.chat_mentions();

-- 046's "where" (email subject + card), with the chats added
create or replace function public.mention_place(n public.notifications) returns text
language sql immutable as $$
  select case when n.link like '%?chat=league&%' then ' in the league chat'
              when n.link like '%?chat=cardroom&%' then ' in the poker chat'
              when n.link like '%?chat=cardroom:blackjack&%' then ' in the blackjack chat'
              when n.link like '%?chat=g:%' then ' in a group chat'
              when n.link like '/podcast/%' then ' on the podcast'
              when n.link like '/draft/weekend/%' then ' on Draft Weekend'
              when n.poll_id is not null then ' on a poll'
              when n.post_id is not null then ' on a post'
              else '' end
$$;
