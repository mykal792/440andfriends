-- Shelf request is ready (owner, Dec 2026). When the commish has added a requested piece to the kit (440-data
-- docs/shelf-kit/kit.json), he opens the request in his inbox and taps "Added it", picking the kit piece. The member
-- who asked gets a bell notice (kind 'shelf', bell only) and, the next time he opens his shelf, the same pop-up as a
-- new trophy ("Your request is in", Place on shelf / Later). The pop-up shows once, on any device (seen_at).

alter table public.inbox_messages add column if not exists done_item text;          -- the kit piece's id
alter table public.inbox_messages add column if not exists done_name text;          -- its name, for the notice
alter table public.inbox_messages add column if not exists done_at timestamptz;
alter table public.inbox_messages add column if not exists seen_at timestamptz;     -- the member saw the pop-up

-- the commish marks a request done (p_item null = take it back)
create or replace function public.shelf_request_done(p_id bigint, p_item text, p_name text default null) returns void
language plpgsql security definer set search_path = public as $$
declare r public.inbox_messages; i text := nullif(btrim(coalesce(p_item, '')), ''); n text := left(btrim(coalesce(p_name, p_item, '')), 120);
begin
  if not public.is_commish() then raise exception 'Only the commish can do that.'; end if;
  select * into r from public.inbox_messages where id = p_id and kind = 'shelf';
  if not found then raise exception 'That request is gone.'; end if;
  if i is null then
    update public.inbox_messages set done_item = null, done_name = null, done_at = null, seen_at = null where id = p_id;
    return;
  end if;
  if length(i) > 80 then raise exception 'That''s too long.'; end if;
  update public.inbox_messages set done_item = i, done_name = n, done_at = now(), seen_at = null, read_at = coalesce(read_at, now()) where id = p_id;
  if r.member_key is not null and r.done_item is distinct from i then
    insert into public.notifications (member_key, actor, kind, body, link, emailed_at)
    values (r.member_key, public.my_key(), 'shelf', left('Your shelf request is in: ' || n || '. Put it on your shelf.', 160), '/shelf-lab/?edit', now());
  end if;
end $$;
revoke execute on function public.shelf_request_done(bigint, text, text) from public, anon;
grant execute on function public.shelf_request_done(bigint, text, text) to authenticated;

-- the member's own finished requests he hasn't seen the pop-up for
create or replace function public.shelf_ready() returns table (id bigint, item text, done_item text, done_name text, done_at timestamptz)
language sql stable security definer set search_path = public as $$
  select m.id, m.item, m.done_item, m.done_name, m.done_at from public.inbox_messages m
  where m.kind = 'shelf' and m.member_key = public.my_key() and m.done_item is not null and m.seen_at is null
  order by m.done_at;
$$;
revoke execute on function public.shelf_ready() from public, anon;
grant execute on function public.shelf_ready() to authenticated;

create or replace function public.shelf_ready_seen(p_id bigint) returns void
language sql security definer set search_path = public as $$
  update public.inbox_messages set seen_at = now() where id = p_id and kind = 'shelf' and member_key = public.my_key();
$$;
revoke execute on function public.shelf_ready_seen(bigint) from public, anon;
grant execute on function public.shelf_ready_seen(bigint) to authenticated;
