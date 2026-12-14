-- Trophy shelves (owner, Dec 2026): each member builds his shelf in the Shelf lab and it shows in the SHELF drawer
-- on his profile. Edits save as a DRAFT (so he can play and come back); Publish copies the draft into PUBLISHED,
-- which is what everyone sees. Only the member himself or the commish may save. The layout is the builder's own
-- JSON ({ dark, shelves, items }); pieces are drawn from the 440-data shelf kit.
create table if not exists public.member_shelves (
  member_key   text primary key references public.members(key) on delete cascade,
  draft        jsonb,
  draft_at     timestamptz,
  published    jsonb,
  published_at timestamptz,
  updated_by   text
);
alter table public.member_shelves enable row level security;
-- no table grants: read and write only through the two functions below

-- published shelf for anyone (logged out too); the draft only for the member himself or the commish
create or replace function public.shelf_load(k text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'published', s.published, 'published_at', s.published_at,
    'draft',    case when public.my_key() = k or public.is_commish() then s.draft end,
    'draft_at', case when public.my_key() = k or public.is_commish() then s.draft_at end)
  from public.member_shelves s where s.member_key = k;
$$;
revoke execute on function public.shelf_load(text) from public;
grant execute on function public.shelf_load(text) to anon, authenticated;

-- save the draft; publish = true also puts it in the drawer
create or replace function public.shelf_save(k text, layout jsonb, publish boolean default false) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key();
begin
  if me is null then raise exception 'Log in first.'; end if;
  if me <> k and not public.is_commish() then raise exception 'You can only change your own shelf.'; end if;
  if not exists (select 1 from public.members where key = k) then raise exception 'No such member.'; end if;
  if layout is null or jsonb_typeof(layout) <> 'object' or jsonb_typeof(layout -> 'items') <> 'array' then raise exception 'That shelf layout is broken.'; end if;
  if octet_length(layout::text) > 200000 then raise exception 'That shelf is too big to save.'; end if;
  insert into public.member_shelves (member_key, draft, draft_at, updated_by) values (k, layout, now(), me)
    on conflict (member_key) do update set draft = excluded.draft, draft_at = excluded.draft_at, updated_by = excluded.updated_by;
  if publish then
    update public.member_shelves set published = layout, published_at = now() where member_key = k;
  end if;
  return now();
end $$;
revoke execute on function public.shelf_save(text, jsonb, boolean) from public, anon;
grant execute on function public.shelf_save(text, jsonb, boolean) to authenticated;
