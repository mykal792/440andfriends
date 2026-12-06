-- 022: clear it once, cleared everywhere.
-- Chat: how far you've read in each room is saved on your account (it was only
-- saved on each device, so the laptop still said "25 new" after you read them on
-- your phone). chat_mark_seen only ever moves forward: each room keeps the
-- higher of what's saved and what this device has read.
-- Bell: deletes are sent live too, so "Clear all" on one device empties the
-- bell on the others without a reload.
alter table public.member_settings add column if not exists chat_seen jsonb not null default '{}'::jsonb;

create or replace function public.chat_mark_seen(seen jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  k   text := public.my_key();
  cur jsonb;
  res jsonb;
begin
  if k is null then return '{}'::jsonb; end if;
  select coalesce(chat_seen, '{}'::jsonb) into cur from public.member_settings where member_key = k;
  cur := coalesce(cur, '{}'::jsonb);
  if jsonb_typeof(seen) is distinct from 'object' then seen := '{}'::jsonb; end if;
  select coalesce(jsonb_object_agg(r, greatest(
           case when jsonb_typeof(cur -> r)  = 'number' then (cur ->> r)::numeric  else 0 end,
           case when jsonb_typeof(seen -> r) = 'number' then (seen ->> r)::numeric else 0 end)), '{}'::jsonb)
    into res
    from (select jsonb_object_keys(cur) as r union select jsonb_object_keys(seen)) rooms;
  insert into public.member_settings (member_key, chat_seen) values (k, res)
    on conflict (member_key) do update set chat_seen = excluded.chat_seen, updated_at = now();
  return res;
end $$;
revoke all on function public.chat_mark_seen(jsonb) from public, anon;
grant execute on function public.chat_mark_seen(jsonb) to authenticated;

-- live updates for your own settings row (RLS keeps everyone else's private)
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'member_settings') then
    alter publication supabase_realtime add table public.member_settings;
  end if;
end $$;
