-- 058: the Card Room's own chat room (owner, Dec 2026). Room 'cardroom' in chat_messages: any member can read and write,
-- like 'league'; the site only shows it as a tab on the card room pages (/poker/, /blackjack/).
create or replace function public.chat_room_ok(r text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.my_key() is not null and (
    r in ('league', 'cardroom')
    or (r like 'dm:%:%' and public.my_key() in (split_part(r, ':', 2), split_part(r, ':', 3))
        and split_part(r, ':', 2) < split_part(r, ':', 3)
        and exists (select 1 from public.members where key = split_part(r, ':', 2))
        and exists (select 1 from public.members where key = split_part(r, ':', 3)))
    or (r like 'g:%' and public.in_chat_room(r)))
$$;
