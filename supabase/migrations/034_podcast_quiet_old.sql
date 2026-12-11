-- 034: an episode dated more than 30 days back (rebuilding the old library) sends no bell notice.
create or replace function public.podcast_tell_all() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.published_at <= now() + interval '1 minute'
     and new.published_at >= now() - interval '30 days' then
    insert into public.notifications (member_key, kind, actor, body, emailed_at)
    select m.key, 'podcast', coalesce(new.created_by, public.my_key()), new.title, now()
    from public.members m where m.active and m.key is distinct from coalesce(new.created_by, public.my_key());
  end if;
  return new;
end $$;
