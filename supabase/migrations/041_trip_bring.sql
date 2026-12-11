-- 041: Draft Weekend "Who's bringing what": a member adds his own "I'm bringing ..." lines (cornhole boards, a speaker);
-- the trip editors (Schilling, Coyne, the commish) can add or remove lines for anyone, guests too.
-- who = a member key, or 'g:<person id>' for a guest in the trip plan. Run after 035. Running it again is harmless.
create table if not exists public.trip_bring (
  id          bigint generated always as identity primary key,
  year        int not null,
  who         text not null,
  item        text not null check (length(item) between 1 and 80),
  added_by    text not null default public.my_key(),
  created_at  timestamptz not null default now()
);
create index if not exists trip_bring_year on public.trip_bring (year);
alter table public.trip_bring enable row level security;
revoke all on public.trip_bring from anon;
grant select, insert, delete on public.trip_bring to authenticated;
drop policy if exists "members read bring" on public.trip_bring;
create policy "members read bring" on public.trip_bring for select to authenticated using (public.my_key() is not null);
drop policy if exists "add own bring or editor" on public.trip_bring;
create policy "add own bring or editor" on public.trip_bring for insert to authenticated
  with check (added_by = public.my_key() and (who = public.my_key() or public.is_trip_editor()));
drop policy if exists "remove own bring or editor" on public.trip_bring;
create policy "remove own bring or editor" on public.trip_bring for delete to authenticated
  using (who = public.my_key() or added_by = public.my_key() or public.is_trip_editor());
