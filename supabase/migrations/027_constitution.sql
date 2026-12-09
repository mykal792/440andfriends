-- 027: signing the Constitution. Each member signs once per season with a finger/mouse
-- signature drawn on the site (/constitution/). A new season = a fresh set of lines.
--
--   * A drawn signature is stored as SVG path data in a 600 x 240 box (path), small and safe:
--     only M/L/Q commands and numbers, at most 40,000 characters. Or a member types his name
--     (typed) in one of the site's script fonts (font: delafield, allura, greatvibes, homemade).
--   * Everyone signed in sees the signatures. Logged-out visitors only get who signed
--     and when (constitution_signed()), never the drawings.
--   * Sign only as yourself, through sign_constitution(). Signing again the same season
--     replaces your signature (Redo). unsign_constitution() takes one away (your own, or the
--     commish: anyone's).
--   * The commish can lock a season's signing (league_settings 'constitution-lock-<year>' = true,
--     set from the page): then nobody but the commish can sign, redo or take back a signature.
--
-- Also league_settings: league facts the Commissioner can change on the site (Settings >
-- Commissioner). First one: 'scoring' = the Constitution's scoring tables (Article 3, Section 4),
-- [{k, title, rows: [[what, value], ...]}, ...]. No row = the site shows the tables as agreed.
-- Everyone reads; only the commish writes, through set_league_setting().
-- Run after 001. Running it again is harmless.

create table if not exists public.constitution_signatures (
  season     int  not null,
  member_key text not null references public.members(key),
  path       text check (char_length(path) between 10 and 40000 and path ~ '^[MLQ0-9 .,-]+$'),
  typed      text check (char_length(btrim(typed)) between 1 and 40),
  font       text check (font in ('delafield', 'allura', 'greatvibes', 'homemade')),
  signed_at  timestamptz not null default now(),
  primary key (season, member_key),
  check (path is not null or (typed is not null and font is not null))
);

alter table public.constitution_signatures enable row level security;
revoke all on public.constitution_signatures from public, anon, authenticated;
grant select on public.constitution_signatures to authenticated;

drop policy if exists "members read signatures" on public.constitution_signatures;
create policy "members read signatures" on public.constitution_signatures for select to authenticated using (true);

-- who signed which season, and when (no drawings): for logged-out visitors
create or replace function public.constitution_signed(yr int)
returns table (member_key text, signed_at timestamptz)
language sql stable security definer set search_path = public as $$
  select member_key, signed_at from public.constitution_signatures where season = yr order by signed_at
$$;
revoke all on function public.constitution_signed(int) from public;
grant execute on function public.constitution_signed(int) to anon, authenticated;

-- sig = a drawing; or typed + font = a typed name (sig null)
create or replace function public.sign_constitution(yr int, sig text default null, typed text default null, font text default null)
returns public.constitution_signatures
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); r public.constitution_signatures;
begin
  if me is null then raise exception 'Log in to sign'; end if;
  if yr < 2026 or yr > extract(year from now())::int + 1 then raise exception 'Not a season you can sign'; end if;
  if public.constitution_locked(yr) and not public.is_commish() then raise exception 'Signing is locked by the Commissioner'; end if;
  if sig is null and (nullif(btrim(typed), '') is null or font is null) then raise exception 'Draw or type a signature'; end if;
  insert into public.constitution_signatures (season, member_key, path, typed, font, signed_at)
  values (yr, me, sig, case when sig is null then btrim(typed) end, case when sig is null then font end, now())
  on conflict (season, member_key) do update set path = excluded.path, typed = excluded.typed, font = excluded.font, signed_at = now()
  returning * into r;
  return r;
end $$;
revoke all on function public.sign_constitution(int, text, text, text) from public, anon;
grant execute on function public.sign_constitution(int, text, text, text) to authenticated;

create or replace function public.unsign_constitution(yr int, who text)
returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key();
begin
  if me is null then raise exception 'Log in first'; end if;
  if who <> me and not public.is_commish() then raise exception 'You can only take back your own signature'; end if;
  if public.constitution_locked(yr) and not public.is_commish() then raise exception 'Signing is locked by the Commissioner'; end if;
  delete from public.constitution_signatures where season = yr and member_key = who;
end $$;
revoke all on function public.unsign_constitution(int, text) from public, anon;
grant execute on function public.unsign_constitution(int, text) to authenticated;

-- ------------------------------------------------------------------ league settings
create table if not exists public.league_settings (
  key        text primary key,
  value      jsonb not null,
  updated_by text references public.members(key),
  updated_at timestamptz not null default now()
);
alter table public.league_settings enable row level security;
revoke all on public.league_settings from public, anon, authenticated;
grant select on public.league_settings to anon, authenticated;
drop policy if exists "anyone reads league settings" on public.league_settings;
create policy "anyone reads league settings" on public.league_settings for select to anon, authenticated using (true);

-- val null = delete the setting (the site goes back to the default)
create or replace function public.set_league_setting(k text, val jsonb)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_commish() then raise exception 'Only the commissioner can change league settings'; end if;
  if k !~ '^[a-z0-9_-]{1,40}$' then raise exception 'Bad setting name'; end if;
  if val is null then delete from public.league_settings where key = k; return; end if;
  if pg_column_size(val) > 20000 then raise exception 'Too big'; end if;
  insert into public.league_settings (key, value, updated_by, updated_at) values (k, val, public.my_key(), now())
  on conflict (key) do update set value = excluded.value, updated_by = excluded.updated_by, updated_at = now();
end $$;
revoke all on function public.set_league_setting(text, jsonb) from public, anon;
grant execute on function public.set_league_setting(text, jsonb) to authenticated;

-- is this season's signing locked? (the commish locks it from the Constitution page)
create or replace function public.constitution_locked(yr int) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select value = 'true'::jsonb from public.league_settings where key = 'constitution-lock-' || yr), false)
$$;
grant execute on function public.constitution_locked(int) to anon, authenticated;
