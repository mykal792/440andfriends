-- 030: team songs members manage themselves (Settings > Team songs).
-- Each team keeps up to 3 songs; the starred one plays on their profile, or, with shuffle on, a
-- random one each time. Only the team's owner (signed in) or the commish can change them; everyone,
-- signed in or not, can read them (the profiles play them).
-- path: 'site:<key>' = the song already on the 440-data site (docs/songs/, the fast-start files),
-- anything else = a file in the public 'team-songs' bucket, '<member key>/<file>'.
-- start_s = where the song starts (seconds into the file), dur = the file's length.
-- Run after 029. Running it again is harmless.

create table if not exists public.team_songs (
  id          uuid primary key default gen_random_uuid(),
  member_key  text not null references public.members(key) on delete cascade,
  path        text not null,
  title       text not null default '' check (length(title) <= 120),
  artist      text not null default '' check (length(artist) <= 120),
  start_s     real not null default 0 check (start_s >= 0),
  dur         real,
  starred     boolean not null default false,
  added_by    text references public.members(key) default public.my_key(),
  created_at  timestamptz not null default now()
);
create index if not exists team_songs_member on public.team_songs (member_key, created_at);
create unique index if not exists team_songs_one_star on public.team_songs (member_key) where starred;

-- shuffle = play a random one of the team's songs instead of the starred one
create table if not exists public.team_song_prefs (
  member_key  text primary key references public.members(key) on delete cascade,
  shuffle     boolean not null default false,
  updated_at  timestamptz not null default now()
);

-- no more than 3 songs a team
create or replace function public.team_songs_cap() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.team_songs where member_key = new.member_key) >= 3 then
    raise exception 'A team can keep 3 songs. Remove one first.';
  end if;
  return new;
end $$;
drop trigger if exists team_songs_cap on public.team_songs;
create trigger team_songs_cap before insert on public.team_songs for each row execute function public.team_songs_cap();

-- star one song: the others lose their star (one call, so the "one star" rule never trips)
create or replace function public.star_team_song(song uuid) returns void
language plpgsql security definer set search_path = public as $$
declare k text;
begin
  select member_key into k from public.team_songs where id = song;
  if k is null then raise exception 'no such song'; end if;
  if k is distinct from public.my_key() and not public.is_commish() then raise exception 'not your team'; end if;
  update public.team_songs set starred = false where member_key = k and starred and id <> song;
  update public.team_songs set starred = true where id = song;
end $$;
revoke all on function public.star_team_song(uuid) from public, anon;
grant execute on function public.star_team_song(uuid) to authenticated;

alter table public.team_songs enable row level security;
alter table public.team_song_prefs enable row level security;
grant select on public.team_songs, public.team_song_prefs to anon, authenticated;
grant insert, update, delete on public.team_songs, public.team_song_prefs to authenticated;

drop policy if exists "read team songs" on public.team_songs;
create policy "read team songs" on public.team_songs for select using (true);
drop policy if exists "own team songs" on public.team_songs;
create policy "own team songs" on public.team_songs for all to authenticated
  using (member_key = public.my_key() or public.is_commish())
  with check (member_key = public.my_key() or public.is_commish());
drop policy if exists "read song prefs" on public.team_song_prefs;
create policy "read song prefs" on public.team_song_prefs for select using (true);
drop policy if exists "own song prefs" on public.team_song_prefs;
create policy "own song prefs" on public.team_song_prefs for all to authenticated
  using (member_key = public.my_key() or public.is_commish())
  with check (member_key = public.my_key() or public.is_commish());

-- the files: public to play, written only into your own folder (the commish: any folder)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('team-songs', 'team-songs', true, 20971520,
        array['audio/mpeg', 'audio/mp3', 'audio/mp4', 'audio/x-m4a', 'audio/m4a', 'audio/aac'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "team songs upload" on storage.objects;
create policy "team songs upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'team-songs' and (split_part(name, '/', 1) = public.my_key() or public.is_commish()));
drop policy if exists "team songs delete" on storage.objects;
create policy "team songs delete" on storage.objects for delete to authenticated
  using (bucket_id = 'team-songs' and (split_part(name, '/', 1) = public.my_key() or public.is_commish()));

-- today's songs (440-data docs/songs) become each team's first, starred song
insert into public.team_songs (member_key, path, title, artist, dur, starred, added_by)
select v.k, v.p, v.t, v.a, v.d, true, null from (values
  ('anthony', 'site:anthony', 'Che La Luna', 'Louis Prima', 152.14),
  ('cam', 'site:cam', 'African Echo', 'Nightcrawlers', 416.76),
  ('chipper', 'site:chipper', 'I Believe in a Thing Called Love', 'The Darkness', 216.46),
  ('coyne', 'site:coyne', 'Stranglehold', 'Ted Nugent', 502.94),
  ('gangus', 'site:gangus', 'I Love Beans', 'Brak', 66.46),
  ('garrett', 'site:garrett', 'Sabotage', 'Beastie Boys', 183.16),
  ('graham', 'site:graham', 'The Spins', 'Mac Miller', 196.02),
  ('greg', 'site:greg', 'Connected', 'Stereo MC''s', 314.14),
  ('hayden', 'site:hayden', 'Enter Sandman', 'Metallica', 331.58),
  ('scarpitti', 'site:scarpitti', 'Pittsburgh Pirates Theme Song', '', 183.54),
  ('schilling', 'site:schilling', 'Flower In A Hurricane', 'Justice, Tame Impala, SZA & King Gizzard & The Lizard Wizard', 196.88),
  ('scotty', 'site:scotty', 'Ramble On', 'Led Zeppelin', 273.98)
) as v(k, p, t, a, d)
where exists (select 1 from public.members m where m.key = v.k)
  and not exists (select 1 from public.team_songs s where s.member_key = v.k);
