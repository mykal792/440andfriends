-- 101: Washers: a member's wins and losses against the computer (owner, Dec 2026: win and loss records). Matches against the guys are already kept in
-- washer_matches (100); these never mix with them. Saved when one man, logged in, finishes a game against the computer on his own phone.
-- level = Easy / Good / Tough (WASHERS.levels in league.js), size = 1 on 1 or 2 on 2, us + them = the final score (overtime's if there was one).
-- Running it again is harmless.
create table if not exists public.washer_cpu (
  id         uuid primary key,
  member_key text not null references public.members(key),
  level      text not null,
  size       int not null check (size in (1, 2)),
  us         int not null,
  them       int not null,
  won        boolean generated always as (us > them) stored,
  done_at    timestamptz not null default now()
);
alter table public.washer_cpu enable row level security;
revoke all on public.washer_cpu from public, anon, authenticated;
grant select on public.washer_cpu to authenticated;
drop policy if exists "members see washers against the computer" on public.washer_cpu;
create policy "members see washers against the computer" on public.washer_cpu for select to authenticated using (public.my_key() is not null);

create or replace function public.washer_cpu_save(i uuid, lv text, sz int, us int, them int) returns public.washer_cpu
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); r public.washer_cpu;
begin
  if me is null then raise exception 'Log in first.'; end if;
  if i is null or lv is null or length(lv) not between 1 and 12 or sz is null or sz not in (1, 2) or us is null or them is null or us = them
    or least(us, them) < 0 or greatest(us, them) not between 7 and 60 then raise exception 'That didn''t save.'; end if;
  insert into public.washer_cpu (id, member_key, level, size, us, them) values (i, me, lv, sz, us, them) on conflict do nothing;
  select * into r from public.washer_cpu c where c.id = i and c.member_key = me;
  return r;
end $$;
revoke execute on function public.washer_cpu_save(uuid, text, int, int, int) from public, anon;
grant execute on function public.washer_cpu_save(uuid, text, int, int, int) to authenticated;
notify pgrst, 'reload schema';
