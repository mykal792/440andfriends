-- 110: The Playroom's Fridge (owner, Jan 2027): a kid's finished drawing, hung up by the member whose kid it is, for the league to see. The picture
-- is a JPEG in a PRIVATE bucket ('playroom', <member>/<random>.jpg); only logged-in members can read it or the list. Everything else a kid draws
-- stays on the device. No bell notice. Run after 107 (playroom_kids). Running it again is harmless.
create table if not exists public.playroom_fridge (
  id         uuid primary key default gen_random_uuid(),
  kid_id     uuid not null references public.playroom_kids(id) on delete cascade,
  kid_name   text not null,
  member_key text not null references public.members(key) on delete cascade,
  path       text not null unique,
  w          int not null check (w between 100 and 4000),
  h          int not null check (h between 100 and 4000),
  created_at timestamptz not null default now()
);
create index if not exists playroom_fridge_new on public.playroom_fridge (created_at desc);
alter table public.playroom_fridge enable row level security;
revoke all on public.playroom_fridge from public, anon, authenticated;
grant select on public.playroom_fridge to authenticated;
drop policy if exists "members see the fridge" on public.playroom_fridge;
create policy "members see the fridge" on public.playroom_fridge for select to authenticated using (public.my_key() is not null);

-- the pictures: 2 MB, JPEG only, each member in his own folder
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('playroom', 'playroom', false, 2097152, array['image/jpeg'])
  on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "members see playroom pictures" on storage.objects;
create policy "members see playroom pictures" on storage.objects for select to authenticated using (bucket_id = 'playroom' and public.my_key() is not null);
drop policy if exists "members add playroom pictures" on storage.objects;
create policy "members add playroom pictures" on storage.objects for insert to authenticated with check (bucket_id = 'playroom' and (storage.foldername(name))[1] = public.my_key());
drop policy if exists "own playroom pictures go" on storage.objects;
create policy "own playroom pictures go" on storage.objects for delete to authenticated using (bucket_id = 'playroom' and ((storage.foldername(name))[1] = public.my_key() or public.is_commish()));

-- hang one: only your own kid's, and only a picture in your own folder
create or replace function public.fridge_hang(p_kid uuid, p_path text, p_w int, p_h int) returns uuid
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); k public.playroom_kids; r uuid;
begin
  if me is null then raise exception 'Log in first.'; end if;
  select * into k from public.playroom_kids where id = p_kid and member_key = me and active;
  if k.id is null then raise exception 'That kid isn''t on your list.'; end if;
  if p_path is null or split_part(p_path, '/', 1) <> me or p_path !~ '^[a-z]+/[0-9a-f-]{36}\.jpg$' then raise exception 'That picture didn''t upload.'; end if;
  if (select count(*) from public.playroom_fridge f where f.member_key = me and f.created_at > now() - interval '1 day') >= 40 then raise exception 'That''s a lot of pictures for one day. Try again tomorrow.'; end if;
  insert into public.playroom_fridge (kid_id, kid_name, member_key, path, w, h) values (k.id, k.name, me, p_path, p_w, p_h) returning id into r;
  return r;
end $$;
revoke execute on function public.fridge_hang(uuid, text, int, int) from public, anon;
grant execute on function public.fridge_hang(uuid, text, int, int) to authenticated;

-- take one down: your own kid's, or the commish. Gives back the picture's path so the page can delete the file
create or replace function public.fridge_take_down(p_id uuid) returns text
language plpgsql security definer set search_path = public as $$
declare p text;
begin
  if public.my_key() is null then raise exception 'Log in first.'; end if;
  delete from public.playroom_fridge f where f.id = p_id and (f.member_key = public.my_key() or public.is_commish()) returning f.path into p;
  return p;
end $$;
revoke execute on function public.fridge_take_down(uuid) from public, anon;
grant execute on function public.fridge_take_down(uuid) to authenticated;
notify pgrst, 'reload schema';
