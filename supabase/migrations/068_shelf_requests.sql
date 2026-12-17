-- Shelf item requests (owner, Dec 2026). In the Shelf lab a member taps "Request an item" and sends the commish
-- the item's name, an optional description and an optional link to a picture. It lands in the commish's inbox
-- (Settings > Commissioner > Inbox, next to the footer messages) as kind 'shelf' and rings his bell.
-- Members only (signed in): name + email come from the member's own account, so there's nothing to type.

alter table public.inbox_messages add column if not exists kind text not null default 'message';
alter table public.inbox_messages add column if not exists item text;
alter table public.inbox_messages add column if not exists image_url text;
do $$ begin
  alter table public.inbox_messages add constraint inbox_messages_kind check (kind in ('message', 'shelf'));
exception when duplicate_object then null; end $$;

create or replace function public.shelf_request(p_item text, p_desc text default null, p_image text default null, p_page text default null) returns void
language plpgsql security definer set search_path = public as $$
declare k text := public.my_key(); m public.members; i text := btrim(coalesce(p_item, ''));
        d text := btrim(coalesce(p_desc, '')); u text := nullif(btrim(coalesce(p_image, '')), '');
begin
  if k is null then raise exception 'Log in to request an item.'; end if;
  select * into m from public.members where key = k;
  if i = '' then raise exception 'Name the item first.'; end if;
  if length(i) > 120 or length(d) > 2000 or length(coalesce(u, '')) > 1000 then raise exception 'That''s too long.'; end if;
  if u is not null and u !~* '^https?://\S+$' then raise exception 'The picture link should start with http:// or https://.'; end if;
  if (select count(*) from public.inbox_messages where member_key = k and kind = 'shelf' and created_at > now() - interval '10 minutes') >= 5 then
    raise exception 'Too many requests right now. Try again in a few minutes.';
  end if;
  insert into public.inbox_messages (kind, name, email, body, item, image_url, member_key, page)
  values ('shelf', m.display_name, coalesce(m.email, auth.email(), ''), d, i, u, k, left(p_page, 200));
  perform public.inbox_ring('Shelf request from ' || m.display_name || ': ' || i);
end $$;
revoke execute on function public.shelf_request(text, text, text, text) from public, anon;
grant execute on function public.shelf_request(text, text, text, text) to authenticated;
