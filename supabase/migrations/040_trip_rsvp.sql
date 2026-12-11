-- 040: Draft Weekend "Who's coming": each member says in or out for the year's trip; the trip editors
-- (Schilling, Coyne, the commish) can set anyone. No row = hasn't said. Run after 035. Running it again is harmless.
create table if not exists public.trip_rsvp (
  year        int not null,
  member_key  text not null references public.members(key) on delete cascade,
  going       boolean not null,
  updated_at  timestamptz not null default now(),
  primary key (year, member_key)
);
alter table public.trip_rsvp enable row level security;
revoke all on public.trip_rsvp from anon;
grant select, insert, update, delete on public.trip_rsvp to authenticated;
drop policy if exists "members read rsvp" on public.trip_rsvp;
create policy "members read rsvp" on public.trip_rsvp for select to authenticated using (public.my_key() is not null);
drop policy if exists "own rsvp or editor" on public.trip_rsvp;
create policy "own rsvp or editor" on public.trip_rsvp for all to authenticated
  using (member_key = public.my_key() or public.is_trip_editor())
  with check (member_key = public.my_key() or public.is_trip_editor());
