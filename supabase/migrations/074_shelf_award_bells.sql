-- New trophy shelf item (owner, Dec 2026). When a member wins something for his shelf (a cup, the Plate, a Big Dot medal,
-- the DraftKings trophy, the Squid belt, a rivalry trophy), he alone gets one bell notice (kind 'shelf', bell only, no
-- email) that opens his shelf, where the piece pops up.
-- The site works the awards out at build time and lists them at /shelf-awards.json (src/lib/shelf-awards.js shelfNews()).
-- pg_cron reads that file every 10 minutes: one tick asks for it (pg_net), the next reads the answer. So nothing goes out
-- before the piece is live. shelf_awards = every award already told, one row each, so nobody is told twice. Everything won
-- before this file ran is listed at the bottom as already told AND seen: no notices for old trophies.
-- Running it again is harmless.

create table if not exists public.shelf_awards (
  member_key text not null references public.members(key) on delete cascade,
  award      text not null,                       -- kind:year, e.g. 'plate:2026', '1st:2024', 'rv:hate:2026'
  told_at    timestamptz not null default now(),
  seen_at    timestamptz,                         -- he saw the pop-up on his shelf (any device)
  primary key (member_key, award)
);
alter table public.shelf_awards enable row level security;   -- no policies: only the functions below touch it

create table if not exists public.shelf_awards_pull (
  id boolean primary key default true check (id), req bigint
);
alter table public.shelf_awards_pull enable row level security;
insert into public.shelf_awards_pull (id) values (true) on conflict do nothing;

-- take a list [{k, a, t}] and bell each member about awards not told yet. Returns how many notices went out.
create or replace function public.shelf_awards_take(j jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare n int; boss text;
begin
  if jsonb_typeof(j) is distinct from 'array' then return 0; end if;
  select count(*) into n from jsonb_array_elements(j) x join public.members m on m.key = x ->> 'k' and m.active
   where x ->> 'a' is not null and not exists (select 1 from public.shelf_awards s where s.member_key = m.key and s.award = x ->> 'a');
  if n = 0 then return 0; end if;
  -- a season's end is about ten; far more means the list went wrong, so tell nobody
  if n > 25 then raise warning 'shelf_awards_take: % new awards at once, skipped', n; return 0; end if;
  select key into boss from public.members where is_commish and active order by key limit 1;
  with fresh as (
    insert into public.shelf_awards (member_key, award)
    select distinct m.key, left(x ->> 'a', 60) from jsonb_array_elements(j) x join public.members m on m.key = x ->> 'k' and m.active
     where x ->> 'a' is not null
    on conflict do nothing returning member_key, award
  )
  insert into public.notifications (member_key, actor, kind, body, link, emailed_at)
  select f.member_key, boss, 'shelf', left(coalesce((select x ->> 't' from jsonb_array_elements(j) x where x ->> 'k' = f.member_key and x ->> 'a' = f.award limit 1),
    'You have a new trophy shelf item.'), 160), '/shelf-lab/?edit', now() from fresh f;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.shelf_awards_take(jsonb) from public, anon, authenticated;

create or replace function public.shelf_awards_tick() returns void
language plpgsql security definer set search_path = public as $$
declare r bigint; body text; code int;
begin
  select req into r from public.shelf_awards_pull where id for update;
  if r is not null then
    select content, status_code into body, code from net._http_response where id = r;
    if code = 200 then
      begin perform public.shelf_awards_take(body::jsonb -> 'awards');
      exception when others then raise warning 'shelf_awards_tick: %', sqlerrm; end;
    end if;
  end if;
  update public.shelf_awards_pull set req = net.http_get(url := public.site_url() || '/shelf-awards.json', timeout_milliseconds := 15000) where id;
end $$;
revoke all on function public.shelf_awards_tick() from public, anon, authenticated;

-- the signed-in member's own awards and whether he has seen each one's pop-up
create or replace function public.shelf_awards_mine() returns table (award text, seen boolean)
language sql stable security definer set search_path = public as $$
  select s.award, s.seen_at is not null from public.shelf_awards s where s.member_key = public.my_key();
$$;
revoke all on function public.shelf_awards_mine() from public, anon;
grant execute on function public.shelf_awards_mine() to authenticated;

create or replace function public.shelf_award_seen(p_award text) returns void
language sql security definer set search_path = public as $$
  update public.shelf_awards set seen_at = now() where member_key = public.my_key() and award = p_award and seen_at is null;
$$;
revoke all on function public.shelf_award_seen(text) from public, anon;
grant execute on function public.shelf_award_seen(text) to authenticated;

-- won before today: already told, already seen
insert into public.shelf_awards (member_key, award, seen_at)
select v.k, v.a, now() from (values
  ('anthony','3rd:2015'), ('anthony','3rd:2016'), ('anthony','2nd:2021'), ('anthony','2nd:2022'), ('anthony','3rd:2025'),
  ('anthony','RB:2015'), ('anthony','WR:2016'), ('anthony','RB:2018'), ('anthony','TE:2019'), ('anthony','TE:2024'),
  ('cam','2nd:2013'), ('cam','WR:2015'), ('cam','TE:2016'), ('cam','QB:2017'), ('coyne','2nd:2016'),
  ('coyne','3rd:2020'), ('coyne','dk:2021'), ('coyne','dk:2022'), ('coyne','RB:2016'), ('coyne','QB:2020'),
  ('coyne','QB:2022'), ('coyne','rv:dope:2026'), ('gangus','3rd:2013'), ('gangus','3rd:2019'), ('gangus','1st:2022'),
  ('gangus','dk:2023'), ('gangus','3rd:2023'), ('gangus','TE:2013'), ('gangus','RB:2014'), ('gangus','TE:2025'),
  ('gangus','rv:hate:2026'), ('garrett','2nd:2014'), ('garrett','1st:2015'), ('garrett','1st:2023'), ('garrett','TE:2014'),
  ('garrett','TE:2015'), ('garrett','QB:2016'), ('garrett','WR:2019'), ('garrett','QB:2025'), ('garrett','rv:leftovers:2026'),
  ('graham','2nd:2025'), ('graham','plate:2020'), ('graham','plate:2022'), ('graham','plate:2024'), ('graham','WR:2013'),
  ('graham','TE:2017'), ('graham','rv:redhair:2026'), ('greg','2nd:2015'), ('greg','3rd:2017'), ('greg','2nd:2018'),
  ('greg','2nd:2023'), ('greg','3rd:2024'), ('greg','1st:2025'), ('greg','QB:2015'), ('greg','WR:2018'),
  ('greg','RB:2024'), ('greg','WR:2024'), ('greg','RB:2025'), ('greg','WR:2025'), ('hayden','1st:2017'),
  ('hayden','2nd:2019'), ('hayden','2nd:2020'), ('hayden','RB:2017'), ('hayden','WR:2017'), ('hayden','TE:2020'),
  ('hayden','TE:2021'), ('hayden','TE:2022'), ('hayden','RB:2023'), ('hayden','TE:2023'), ('hayden','squid:2026'),
  ('scarpitti','3rd:2014'), ('scarpitti','1st:2018'), ('scarpitti','2nd:2024'), ('scarpitti','plate:2021'), ('scarpitti','RB:2013'),
  ('scarpitti','QB:2018'), ('scarpitti','WR:2022'), ('scarpitti','WR:2023'), ('scarpitti','QB:2024'), ('schilling','1st:2013'),
  ('schilling','1st:2014'), ('schilling','1st:2016'), ('schilling','2nd:2017'), ('schilling','1st:2019'), ('schilling','dk:2020'),
  ('schilling','1st:2020'), ('schilling','1st:2021'), ('schilling','dk:2024'), ('schilling','1st:2024'), ('schilling','plate:2025'),
  ('schilling','QB:2013'), ('schilling','QB:2014'), ('schilling','TE:2018'), ('schilling','QB:2019'), ('schilling','RB:2019'),
  ('schilling','WR:2020'), ('schilling','QB:2021'), ('schilling','WR:2021'), ('schilling','RB:2022'), ('schilling','QB:2023'),
  ('schilling','rv:gateway:2026'), ('scotty','3rd:2018'), ('scotty','3rd:2021'), ('scotty','3rd:2022'), ('scotty','dk:2025'),
  ('scotty','RB:2020'), ('scotty','RB:2021')
) v(k, a) join public.members m on m.key = v.k
on conflict do nothing;

select cron.unschedule('440-shelf-awards') where exists (select 1 from cron.job where jobname = '440-shelf-awards');
select cron.schedule('440-shelf-awards', '*/10 * * * *', 'select public.shelf_awards_tick()');
