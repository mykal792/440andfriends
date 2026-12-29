-- 091: a member can see which press conferences he has played himself (press_watches, 090), for the "New" and "Watched" marks on the
-- Press Room's tiles. Everyone else's still come only through press_watched(). Run after 090. Running it again is harmless.
grant select on public.press_watches to authenticated;
drop policy if exists "own press watches" on public.press_watches;
create policy "own press watches" on public.press_watches for select to authenticated using (member_key = public.my_key());
