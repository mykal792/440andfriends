-- 086: RPO's Perfect 10 (owner, Dec 2026): one random 10-play touchdown drive on its own. Saved in rop_plays like the rest: part 'p', the
-- game is the drive's own id ('2006_17_DET_DAL_8'), and drives = who he said scores it ('A' to 'D', saved with the 10th call).
alter table public.rop_plays drop constraint if exists rop_plays_part_check;
alter table public.rop_plays add constraint rop_plays_part_check check (part in ('d', 'f', 'h', 'l', 'p'));

create or replace function public.rop_save(g text, p text, w date, c text, dr text, n int) returns public.rop_plays
language plpgsql security definer set search_path = public as $$
declare
  me text := public.my_key(); r public.rop_plays;
  today date := ((now() at time zone 'America/New_York') - interval '6 hours 30 minutes')::date;
begin
  if me is null then raise exception 'Log in first.'; end if;
  if g !~ (case when p = 'p' then '^[0-9]{4}_[0-9]{2}_[A-Z]{2,3}_[A-Z]{2,3}_[0-9]{1,2}$' else '^[0-9]{4}_[0-9]{2}_[A-Z]{2,3}_[A-Z]{2,3}$' end)
    or c !~ '^[RP]*$' or dr !~ (case when p = 'p' then '^[A-D]?$' else '^[TFN]{0,5}$' end) or length(c) > n then raise exception 'That didn''t save. Refresh and try again.'; end if;
  if p = 'p' or (w is not null and not (today >= w - 7 and today < w + 7)) then w := null; end if;   -- a week early is fine: the first one opens on launch day
  insert into public.rop_plays (member_key, game, part, week, total) values (me, g, p, w, n) on conflict do nothing;
  select * into r from public.rop_plays where member_key = me and game = g for update;
  if r.done_at is null and r.part = p and r.total = n and left(c, length(r.calls)) = r.calls and left(dr, length(r.drives)) = r.drives then
    update public.rop_plays set calls = c, drives = dr,
      week = case when r.week is not null and today >= r.week + 7 then null else r.week end,
      done_at = case when length(c) = n then now() end
    where member_key = me and game = g returning * into r;
  end if;
  return r;
end $$;
notify pgrst, 'reload schema';
