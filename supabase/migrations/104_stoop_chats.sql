-- 104: chats for The Stoop, washers and beer pong (owner, Dec 2026: "like it is in the card table"). One room each, like poker + blackjack (073):
-- 'stoop' (the yard), 'stoop:washers', 'stoop:pong'. Every member reads and writes them, @mentions work (080), and a notice opens the page it was
-- said on. Run after 084. Running it again is harmless.
create or replace function public.chat_room_ok(r text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.my_key() is not null and (
    r in ('league', 'cardroom', 'cardroom:blackjack', 'stoop', 'stoop:washers', 'stoop:pong')
    or (r like 'dm:%:%' and public.my_key() in (split_part(r, ':', 2), split_part(r, ':', 3))
        and split_part(r, ':', 2) < split_part(r, ':', 3)
        and exists (select 1 from public.members where key = split_part(r, ':', 2))
        and exists (select 1 from public.members where key = split_part(r, ':', 3)))
    or (r like 'g:%' and public.in_chat_room(r)))
$$;

create or replace function public.chat_link(room text, id bigint) returns text
language sql immutable as $$
  select case room when 'cardroom' then '/poker/' when 'cardroom:blackjack' then '/blackjack/'
                   when 'stoop' then '/stoop/' when 'stoop:washers' then '/washers/' when 'stoop:pong' then '/pong/' else '/' end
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
  elsif new.room not in ('league', 'cardroom', 'cardroom:blackjack', 'stoop', 'stoop:washers', 'stoop:pong') then
    return new;
  end if;
  perform public.notify_mentions(new.body, new.author, public.chat_link(new.room, new.id), null, null, outside);
  return new;
end $$;
revoke all on function public.chat_mentions() from public, anon, authenticated;

-- where a mention happened, for its email (084's list + these three)
create or replace function public.mention_place(n public.notifications) returns text
language sql immutable as $$
  select case when n.link like '%?chat=league&%' then ' in the league chat'
              when n.link like '%?chat=cardroom&%' then ' in the poker chat'
              when n.link like '%?chat=cardroom:blackjack&%' then ' in the blackjack chat'
              when n.link like '%?chat=stoop&%' then ' on the Stoop'
              when n.link like '%?chat=stoop:washers&%' then ' in the washers chat'
              when n.link like '%?chat=stoop:pong&%' then ' in the beer pong chat'
              when n.link like '%?chat=g:%' then ' in a group chat'
              when n.link like '/podcast/%' then ' on the podcast'
              when n.link like '/press-room/%' then ' in the Press Room'
              when n.link like '/draft/weekend/%' then ' on Draft Weekend'
              when n.poll_id is not null then ' on a poll'
              when n.post_id is not null then ' on a post'
              else '' end
$$;
notify pgrst, 'reload schema';
