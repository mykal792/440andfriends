-- 039: the site's own analytics (Settings > Analytics, commish only). Run after 038. Running it again is harmless.
-- One row per page view (and per podcast play): which page, member or guest, rough area, time on the page.
-- NO IP address is ever stored: the Edge Function `where` turns the visitor's IP into a city / region / country
-- and a point rounded to ~10 km, and only those come here. A guest is a random id kept in their browser.

create table if not exists public.site_visits (
  id          bigint generated always as identity primary key,
  at          timestamptz not null default now(),
  kind        text not null default 'page' check (kind in ('page', 'podcast')),
  path        text not null check (length(path) <= 200),           -- '/standings/' (no site base)
  title       text check (length(title) <= 120),
  ref_id      text check (length(ref_id) <= 80),                   -- podcast: the episode id
  vid         uuid not null,                                       -- this browser (random, first visit)
  sid         uuid not null,                                       -- this visit (30 minutes idle = a new one)
  member_key  text,                                                -- signed in member, else null (a guest)
  device      text check (device in ('phone', 'tablet', 'desktop')),
  source      text check (length(source) <= 80),                   -- where they came from (site name only)
  city        text check (length(city) <= 80),
  region      text check (length(region) <= 80),
  country     text check (length(country) <= 80),
  lat         real,
  lon         real,
  secs        integer not null default 0 check (secs between 0 and 7200)   -- seconds the page was on screen
);
create index if not exists site_visits_at on public.site_visits (at);
create index if not exists site_visits_sid on public.site_visits (sid);
alter table public.site_visits enable row level security;
-- nobody reads or writes the table directly: the functions below do it
revoke all on public.site_visits from anon, authenticated;

-- a page view (or podcast play) comes in; returns its id so the page can add its time later
create or replace function public.log_visit(
  p_kind text, p_path text, p_title text, p_ref text, p_vid uuid, p_sid uuid, p_device text, p_source text,
  p_city text, p_region text, p_country text, p_lat real, p_lon real) returns bigint
language plpgsql security definer set search_path = public as $$
declare v bigint;
begin
  if p_vid is null or p_sid is null or coalesce(p_path, '') = '' then return null; end if;
  insert into public.site_visits (kind, path, title, ref_id, vid, sid, member_key, device, source, city, region, country, lat, lon)
  values (case when p_kind = 'podcast' then 'podcast' else 'page' end, left(p_path, 200), left(p_title, 120), left(p_ref, 80),
    p_vid, p_sid, public.my_key(), case when p_device in ('phone', 'tablet', 'desktop') then p_device end, left(p_source, 80),
    left(p_city, 80), left(p_region, 80), left(p_country, 80),
    round(p_lat::numeric, 1)::real, round(p_lon::numeric, 1)::real)
  returning id into v;
  return v;
end $$;
revoke all on function public.log_visit(text, text, text, text, uuid, uuid, text, text, text, text, text, real, real) from public;
grant execute on function public.log_visit(text, text, text, text, uuid, uuid, text, text, text, text, text, real, real) to anon, authenticated;

-- time on the page: only the visit that made the row can set it (it knows the row's visit id)
create or replace function public.visit_time(p_id bigint, p_sid uuid, p_secs integer) returns void
language sql security definer set search_path = public as $$
  update public.site_visits set secs = greatest(secs, least(greatest(p_secs, 0), 7200))
  where id = p_id and sid = p_sid and at > now() - interval '1 day';
$$;
revoke all on function public.visit_time(bigint, uuid, integer) from public;
grant execute on function public.visit_time(bigint, uuid, integer) to anon, authenticated;

-- everything the Analytics tab shows, for the last p_days days (0 = all time), days and hours in Eastern time.
create or replace function public.site_stats(p_days integer default 30) returns json
language plpgsql stable security definer set search_path = public as $$
declare
  t0 timestamptz := case when coalesce(p_days, 0) > 0 then date_trunc('day', now() at time zone 'America/New_York') at time zone 'America/New_York' - make_interval(days => p_days - 1) else '-infinity' end;
  p0 timestamptz := case when coalesce(p_days, 0) > 0 then t0 - make_interval(days => p_days) else '-infinity' end;
  r json;
begin
  if not public.is_commish() then raise exception 'commish only'; end if;
  with v as (select * from public.site_visits where at >= t0),
  pg as (select * from v where kind = 'page'),
  prev as (select * from public.site_visits where kind = 'page' and at >= p0 and at < t0),
  ses as (select sid, min(at) at, sum(secs) secs, count(*) n, bool_or(member_key is not null) mem from pg group by sid)
  select json_build_object(
    'days', p_days,
    'first', (select min(at) from public.site_visits),
    'now', (select count(distinct vid) from public.site_visits where at > now() - interval '5 minutes'),
    'totals', json_build_object(
      'views', (select count(*) from pg),
      'visits', (select count(*) from ses),
      'visitors', (select count(distinct vid) from pg),
      'members', (select count(distinct member_key) from pg),
      'guests', (select count(distinct vid) from pg where member_key is null
                   and vid not in (select vid from pg where member_key is not null)),
      'visit_s', (select round(avg(secs)) from ses),
      'page_s', (select round(avg(secs)) from pg where secs > 0),
      'per_visit', (select round(avg(n)::numeric, 1) from ses),
      'one_page', (select round(100.0 * count(*) filter (where n = 1) / nullif(count(*), 0)) from ses)),
    'prev', case when p_days > 0 then json_build_object(
      'views', (select count(*) from prev),
      'visits', (select count(distinct sid) from prev),
      'visitors', (select count(distinct vid) from prev)) end,
    'by_day', (select coalesce(json_agg(x order by x.d), '[]') from (
      select (at at time zone 'America/New_York')::date d, count(*) views, count(distinct vid) visitors,
        count(distinct vid) filter (where member_key is null) guests
      from pg group by 1) x),
    'hours', (select coalesce(json_agg(x order by x.h), '[]') from (
      select extract(hour from at at time zone 'America/New_York')::int h, count(*) views from pg group by 1) x),
    'pages', (select coalesce(json_agg(x), '[]') from (
      select path, (array_agg(title order by at desc))[1] title, count(*) views, count(distinct vid) visitors,
        round(avg(secs) filter (where secs > 0)) secs
      from pg group by path order by count(*) desc limit 40) x),
    'places', (select coalesce(json_agg(x), '[]') from (
      select city, region, country, round(avg(lat)::numeric, 1) lat, round(avg(lon)::numeric, 1) lon,
        count(*) views, count(distinct vid) visitors, count(distinct vid) filter (where member_key is null) guests
      from v where lat is not null group by city, region, country order by count(distinct vid) desc limit 300) x),
    'regions', (select coalesce(json_agg(x), '[]') from (
      select region, country, count(distinct vid) visitors, count(*) views
      from pg where country is not null group by region, country order by count(distinct vid) desc limit 30) x),
    'devices', (select coalesce(json_agg(x), '[]') from (
      select coalesce(device, 'desktop') device, count(distinct vid) visitors from pg group by 1 order by 2 desc) x),
    'sources', (select coalesce(json_agg(x), '[]') from (
      select coalesce(source, '') source, count(*) visits from (
        select distinct on (sid) sid, source from pg order by sid, at) f group by 1 order by 2 desc limit 12) x),
    'people', (select coalesce(json_agg(x), '[]') from (
      select member_key key, count(*) views, count(distinct sid) visits, max(at) last, sum(secs) secs
      from pg where member_key is not null group by member_key order by count(*) desc) x),
    'podcast', json_build_object(
      'plays', (select count(*) from v where kind = 'podcast'),
      'member_plays', (select count(*) from v where kind = 'podcast' and member_key is not null),
      'guest_plays', (select count(*) from v where kind = 'podcast' and member_key is null),
      'guests', (select count(distinct vid) from v where kind = 'podcast' and member_key is null),
      'members', (select count(distinct member_key) from v where kind = 'podcast'),
      'places', (select coalesce(json_agg(x), '[]') from (
        select city, region, country, count(distinct vid) listeners, count(*) plays from v
        where kind = 'podcast' and member_key is null and country is not null
        group by city, region, country order by count(distinct vid) desc, count(*) desc limit 20) x),
      'episodes', (select coalesce(json_agg(x), '[]') from (
        select v.ref_id id, e.title, e.number, e.season, count(*) plays,
          count(*) filter (where v.member_key is null) guest_plays
        from v left join public.podcast_episodes e on e.id::text = v.ref_id
        where v.kind = 'podcast' group by v.ref_id, e.title, e.number, e.season order by count(*) desc limit 20) x))
  ) into r;
  return r;
end $$;
revoke all on function public.site_stats(integer) from public;
grant execute on function public.site_stats(integer) to authenticated;
