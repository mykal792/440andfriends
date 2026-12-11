-- 043: Draft Weekend "Who's coming": guests who aren't in the league. Any member can add one (a friend who's coming);
-- the one who added him or a trip editor can set him in / out / haven't said, or take him off. A guest typed into the
-- trip plan (Coyne's sheet) gets a row here the first time someone sets him (matched by name); until then he hasn't said.
-- going null = hasn't said. Run after 035. Running it again is harmless.
create table if not exists public.trip_guests (
  id          bigint generated always as identity primary key,
  year        int not null,
  name        text not null check (length(btrim(name)) between 1 and 40),
  going       boolean,
  added_by    text not null default public.my_key(),
  created_at  timestamptz not null default now()
);
create index if not exists trip_guests_year on public.trip_guests (year);
alter table public.trip_guests enable row level security;
revoke all on public.trip_guests from anon;
grant select, insert, update, delete on public.trip_guests to authenticated;
drop policy if exists "members read guests" on public.trip_guests;
create policy "members read guests" on public.trip_guests for select to authenticated using (public.my_key() is not null);
drop policy if exists "members add guests" on public.trip_guests;
create policy "members add guests" on public.trip_guests for insert to authenticated
  with check (public.my_key() is not null and added_by = public.my_key());
drop policy if exists "adder or editor sets guests" on public.trip_guests;
create policy "adder or editor sets guests" on public.trip_guests for update to authenticated
  using (added_by = public.my_key() or public.is_trip_editor())
  with check (added_by = public.my_key() or public.is_trip_editor());
drop policy if exists "adder or editor removes guests" on public.trip_guests;
create policy "adder or editor removes guests" on public.trip_guests for delete to authenticated
  using (added_by = public.my_key() or public.is_trip_editor());
