-- 073: table talk + a chat per card table (owner, Dec 2026). The Card Table chat has a Poker | Blackjack switch: poker keeps
-- room 'cardroom' (058) with everything said so far, blackjack gets 'cardroom:blackjack'. A comment typed at the table itself is
-- marked at_table, so it pops up at that table; null = typed in the chat panel.
alter table public.chat_messages add column if not exists at_table boolean;

create or replace function public.chat_room_ok(r text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.my_key() is not null and (
    r in ('league', 'cardroom', 'cardroom:blackjack')
    or (r like 'dm:%:%' and public.my_key() in (split_part(r, ':', 2), split_part(r, ':', 3))
        and split_part(r, ':', 2) < split_part(r, ':', 3)
        and exists (select 1 from public.members where key = split_part(r, ':', 2))
        and exists (select 1 from public.members where key = split_part(r, ':', 3)))
    or (r like 'g:%' and public.in_chat_room(r)))
$$;
notify pgrst, 'reload schema';
