-- 073: table talk (owner, Dec 2026). A comment typed at the poker or blackjack table goes into the Card Table chat
-- (room 'cardroom') marked with the table it came from; it pops up only at that table. Null = typed in the chat itself.
alter table public.chat_messages add column if not exists place text;
alter table public.chat_messages drop constraint if exists chat_messages_place_ok;
alter table public.chat_messages add constraint chat_messages_place_ok
  check (place is null or (room = 'cardroom' and place in ('poker', 'blackjack')));
notify pgrst, 'reload schema';
