-- 045: Draft Weekend "Houses to consider" (+ a comment thread per house): any member posts an Airbnb / VRBO (or any) link for next year's house, with a
-- few details; every member gets ONE vote a year (trip_house_votes, tap another house to move it, tap again to take it
-- back). Closing the vote and marking the pick are in the year's plan (trip_plans.doc.houses = { closed, pick }), set by
-- trip editors. The poster or an editor can change or remove a house. Run after 035. Running it again is harmless.
create table if not exists public.trip_houses (
  id          bigint generated always as identity primary key,
  year        int not null,
  url         text not null check (url ~* '^https?://' and length(url) <= 2000),
  source      text not null default 'link' check (source in ('airbnb','vrbo','link')),
  title       text check (length(title) <= 120),
  place       text check (length(place) <= 80),
  sleeps      text check (length(sleeps) <= 40),
  price       text check (length(price) <= 60),
  note        text check (length(note) <= 300),
  image       text check (image is null or (image ~* '^https://' and length(image) <= 2000)),
  added_by    text not null default public.my_key(),
  created_at  timestamptz not null default now()
);
create index if not exists trip_houses_year on public.trip_houses (year);
alter table public.trip_houses enable row level security;
revoke all on public.trip_houses from anon;
grant select, insert, update, delete on public.trip_houses to authenticated;
drop policy if exists "members read houses" on public.trip_houses;
create policy "members read houses" on public.trip_houses for select to authenticated using (public.my_key() is not null);
drop policy if exists "members post houses" on public.trip_houses;
create policy "members post houses" on public.trip_houses for insert to authenticated
  with check (public.my_key() is not null and added_by = public.my_key());
drop policy if exists "poster or editor changes houses" on public.trip_houses;
create policy "poster or editor changes houses" on public.trip_houses for update to authenticated
  using (added_by = public.my_key() or public.is_trip_editor())
  with check (added_by = public.my_key() or public.is_trip_editor());
drop policy if exists "poster or editor removes houses" on public.trip_houses;
create policy "poster or editor removes houses" on public.trip_houses for delete to authenticated
  using (added_by = public.my_key() or public.is_trip_editor());

-- one vote per member per year
create table if not exists public.trip_house_votes (
  year        int not null,
  member_key  text not null default public.my_key(),
  house_id    bigint not null references public.trip_houses(id) on delete cascade,
  voted_at    timestamptz not null default now(),
  primary key (year, member_key)
);
alter table public.trip_house_votes enable row level security;
revoke all on public.trip_house_votes from anon;
grant select, insert, update, delete on public.trip_house_votes to authenticated;
drop policy if exists "members read house votes" on public.trip_house_votes;
create policy "members read house votes" on public.trip_house_votes for select to authenticated using (public.my_key() is not null);
drop policy if exists "members vote" on public.trip_house_votes;
create policy "members vote" on public.trip_house_votes for insert to authenticated
  with check (public.my_key() is not null and member_key = public.my_key());
drop policy if exists "members move their vote" on public.trip_house_votes;
create policy "members move their vote" on public.trip_house_votes for update to authenticated
  using (member_key = public.my_key()) with check (member_key = public.my_key());
drop policy if exists "members take back their vote" on public.trip_house_votes;
create policy "members take back their vote" on public.trip_house_votes for delete to authenticated
  using (member_key = public.my_key());

-- talk about a house: short comments under each card; anyone reads, members post, the writer or an editor deletes
create table if not exists public.trip_house_comments (
  id          bigint generated always as identity primary key,
  house_id    bigint not null references public.trip_houses(id) on delete cascade,
  member_key  text not null default public.my_key(),
  body        text not null check (length(btrim(body)) between 1 and 500),
  created_at  timestamptz not null default now()
);
create index if not exists trip_house_comments_house on public.trip_house_comments (house_id);
alter table public.trip_house_comments enable row level security;
revoke all on public.trip_house_comments from anon;
grant select, insert, delete on public.trip_house_comments to authenticated;
drop policy if exists "members read house talk" on public.trip_house_comments;
create policy "members read house talk" on public.trip_house_comments for select to authenticated using (public.my_key() is not null);
drop policy if exists "members talk houses" on public.trip_house_comments;
create policy "members talk houses" on public.trip_house_comments for insert to authenticated
  with check (public.my_key() is not null and member_key = public.my_key());
drop policy if exists "writer or editor deletes house talk" on public.trip_house_comments;
create policy "writer or editor deletes house talk" on public.trip_house_comments for delete to authenticated
  using (member_key = public.my_key() or public.is_trip_editor());
