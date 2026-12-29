-- 090: Who watched a press conference (owner, Dec 2026: "actually clicked play and watched it"). One row per member per press
-- conference, made when he presses play. `parts` = which twentieths of it he has heard, one bit each, added up over every visit,
-- so skipping around doesn't count as watching. Read through press_watched. The speaker's own plays don't count.
-- Opening the page without pressing play is press_seen (083). Run after 089. Running it again is harmless.

create table if not exists public.press_watches (
  member_key    text not null references public.members(key) on delete cascade,
  conference_id uuid not null references public.press_conferences(id) on delete cascade,
  parts         integer not null default 0 check (parts between 0 and 1048575),
  started_at    timestamptz not null default now(),
  last_at       timestamptz not null default now(),
  primary key (member_key, conference_id)
);
alter table public.press_watches enable row level security;
revoke all on public.press_watches from anon, authenticated;

create or replace function public.press_watch(conf uuid, heard integer) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key();
begin
  if me is null or not exists (select 1 from public.press_conferences c where c.id = conf and not c.down and c.member_key <> me) then return; end if;
  insert into public.press_watches as w (member_key, conference_id, parts) values (me, conf, coalesce(heard, 0) & 1048575)
  on conflict (member_key, conference_id) do update set parts = w.parts | excluded.parts, last_at = now();
end $$;

-- The roll call (owner, Dec 2026: like the one on Updates): every member sees who pressed play and when. How much they heard, and who
-- only opened it, goes to the commish alone. league_settings 'press-rollcall' = "private" makes the whole list the commish's.
create or replace function public.press_watched(conf uuid)
returns table (member_key text, opened_at timestamptz, started_at timestamptz, heard integer)
language plpgsql stable security definer set search_path = public as $$
declare boss boolean := public.is_commish();
begin
  if public.my_key() is null then return; end if;
  if not boss and exists (select 1 from public.league_settings l where l.key = 'press-rollcall' and l.value = '"private"'::jsonb) then return; end if;
  return query
    select m.key, case when boss then s.seen_at end, w.started_at, case when boss then bit_count(w.parts::bit(20))::int end
    from public.press_conferences c
    join public.members m on m.active and m.key <> c.member_key
    left join public.press_seen s on s.conference_id = c.id and s.member_key = m.key
    left join public.press_watches w on w.conference_id = c.id and w.member_key = m.key
    where c.id = conf and (boss or not c.down)
    order by w.started_at nulls last, case when boss then s.seen_at end nulls last, m.key;
end $$;
revoke all on function public.press_watch(uuid, integer), public.press_watched(uuid) from public, anon;
grant execute on function public.press_watch(uuid, integer), public.press_watched(uuid) to authenticated;
