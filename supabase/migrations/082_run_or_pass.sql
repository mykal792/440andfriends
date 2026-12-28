-- 082: Run or Pass (owner, Dec 2026). One row per member per game: his FIRST time through it, the only one that counts.
-- calls = 'RPPR...' (one letter a call), drives = 'TFNNT' (how he said each drive would end). No scores here: the site works them out
-- from these (src/lib/run-or-pass-score.js). week = the Tuesday of the Game of the Week he played it as, null = Free Play.
create table if not exists public.rop_plays (
  member_key text not null references public.members(key),
  game       text not null,
  part       text not null check (part in ('d', 'f', 'h', 'l')),
  week       date,
  calls      text not null default '',
  drives     text not null default '',
  total      int  not null check (total between 1 and 250),
  started_at timestamptz not null default now(),
  done_at    timestamptz,
  primary key (member_key, game)
);
alter table public.rop_plays enable row level security;
revoke all on public.rop_plays from public, anon, authenticated;
grant select on public.rop_plays to authenticated;
drop policy if exists "members see run or pass" on public.rop_plays;
create policy "members see run or pass" on public.rop_plays for select to authenticated using (public.my_key() is not null);

-- Saves where he is. Calls can only be added to, never changed or taken back; a finished game is locked. A week's game not finished
-- before the next one comes out (Tuesday 6:30 AM Eastern) turns into a Free Play game. Returns the row as it stands.
create or replace function public.rop_save(g text, p text, w date, c text, dr text, n int) returns public.rop_plays
language plpgsql security definer set search_path = public as $$
declare
  me text := public.my_key(); r public.rop_plays;
  today date := ((now() at time zone 'America/New_York') - interval '6 hours 30 minutes')::date;
begin
  if me is null then raise exception 'Log in first.'; end if;
  if g !~ '^[0-9]{4}_[0-9]{2}_[A-Z]{2,3}_[A-Z]{2,3}$' or c !~ '^[RP]*$' or dr !~ '^[TFN]{0,5}$' or length(c) > n then raise exception 'That didn''t save. Refresh and try again.'; end if;
  if w is not null and not (today >= w - 7 and today < w + 7) then w := null; end if;   -- a week early is fine: the first one opens on launch day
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
revoke execute on function public.rop_save(text, text, date, text, text, int) from public, anon;
grant execute on function public.rop_save(text, text, date, text, text, int) to authenticated;
notify pgrst, 'reload schema';
