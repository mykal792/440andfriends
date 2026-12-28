-- 087: Alma Mater (owner, Dec 2026): ten NFL players, what college did each go to. One row per round per member.
-- players = the ten ids (src/data/alma-mater.json), answers = 'T:School' (typed or said) or 'C:School' (picked from the four choices), in order.
-- No scores here: the site works them out from these (src/lib/alma-mater-core.js). week = the Tuesday of the weekly ten, null = a random ten.
create table if not exists public.alma_rounds (
  id         uuid primary key,
  member_key text not null references public.members(key),
  week       date,
  players    text[] not null check (cardinality(players) = 10),
  answers    text[] not null default '{}',
  started_at timestamptz not null default now(),
  done_at    timestamptz,
  unique (member_key, week)
);
alter table public.alma_rounds enable row level security;
revoke all on public.alma_rounds from public, anon, authenticated;
grant select on public.alma_rounds to authenticated;
drop policy if exists "members see alma mater" on public.alma_rounds;
create policy "members see alma mater" on public.alma_rounds for select to authenticated using (public.my_key() is not null);

-- Saves where he is. Answers can only be added to, never changed or taken back; a finished round is locked. One try at each week's ten,
-- whatever device it was started on. Not finished before the next one comes out (Tuesday 6:30 AM Eastern) = it turns into a random round.
create or replace function public.alma_save(i uuid, w date, p text[], a text[]) returns public.alma_rounds
language plpgsql security definer set search_path = public as $$
declare
  me text := public.my_key(); r public.alma_rounds;
  today date := ((now() at time zone 'America/New_York') - interval '6 hours 30 minutes')::date;
begin
  if me is null then raise exception 'Log in first.'; end if;
  if i is null or p is null or a is null or cardinality(p) <> 10 or cardinality(a) > 10
     or exists (select 1 from unnest(p) x where x is null or x !~ '^[0-9]{7}$')
     or exists (select 1 from unnest(a) x where x is null or x !~ '^[TC]:' or length(x) > 60) then raise exception 'That didn''t save. Refresh and try again.'; end if;
  if w is not null and not exists (select 1 from public.alma_rounds where member_key = me and week = w) and not (today >= w - 7 and today < w + 7) then w := null; end if;   -- a week early is fine: the first one opens on launch day
  insert into public.alma_rounds (id, member_key, week, players) values (i, me, w, p) on conflict do nothing;
  select * into r from public.alma_rounds where member_key = me and (id = i or week = w) order by (week = w) desc nulls last limit 1 for update;
  if not found then raise exception 'That didn''t save. Refresh and try again.'; end if;
  if r.done_at is null and r.players = p and cardinality(a) >= cardinality(r.answers) and a[1:cardinality(r.answers)] = r.answers then
    update public.alma_rounds set answers = a,
      week = case when r.week is not null and today >= r.week + 7 then null else r.week end,
      done_at = case when cardinality(a) = 10 then now() end
    where id = r.id returning * into r;
  end if;
  return r;
end $$;
revoke execute on function public.alma_save(uuid, date, text[], text[]) from public, anon;
grant execute on function public.alma_save(uuid, date, text[], text[]) to authenticated;
notify pgrst, 'reload schema';
