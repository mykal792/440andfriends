-- 075: The Press Room (/press-room/). One row per posted press conference: a member's recorded answers, said by his avatar.
-- The sound is one MP3 (reporters + answers) in the public 'uploads' bucket; `clip` holds the questions, who asked them,
-- and what the avatar's mouth and eyebrows do (src/lib/press-tape.js). Anyone may watch, like the podcast.
-- Only the commish can post for now (every member's face isn't ready yet), take one down (down = true: only he still sees it),
-- put it back, or delete it. A new one sends every member a bell notice (kind 'press', no email).
-- Run after 074. Running it again is harmless.

create table if not exists public.press_conferences (
  id         uuid primary key default gen_random_uuid(),
  member_key text not null references public.members(key) on delete cascade,
  topic      text not null check (length(topic) between 1 and 80),          -- "Schilling on <topic>"
  audio_url  text not null check (audio_url like 'https://%'),
  dur        real not null check (dur > 0),                                 -- seconds
  clip       jsonb not null check (length(clip::text) < 1000000),
  down       boolean not null default false,
  posted_at  timestamptz not null default now()
);
create index if not exists press_conferences_order on public.press_conferences (posted_at desc);

alter table public.press_conferences enable row level security;
grant select on public.press_conferences to anon, authenticated;
grant insert, update, delete on public.press_conferences to authenticated;

drop policy if exists "watch press conferences" on public.press_conferences;
create policy "watch press conferences" on public.press_conferences for select using (not down or public.is_commish());
drop policy if exists "commish press conferences" on public.press_conferences;
create policy "commish press conferences" on public.press_conferences for all to authenticated
  using (public.is_commish()) with check (public.is_commish());

create or replace function public.press_tell_all() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not new.down then
    insert into public.notifications (member_key, kind, actor, body, link, emailed_at)
    select m.key, 'press', new.member_key, new.topic, '/press-room/#p-' || new.id, now()
    from public.members m where m.active and m.key <> new.member_key;
  end if;
  return new;
end $$;
drop trigger if exists press_tell_all on public.press_conferences;
create trigger press_tell_all after insert on public.press_conferences for each row execute function public.press_tell_all();
