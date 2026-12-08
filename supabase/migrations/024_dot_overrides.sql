-- 024: the commissioner's Dot Pot fixes (Settings > Commissioner > Dot Pot).
-- The bot settles each week's dots into 440-data bank-ledger.json. When it gets one
-- wrong, the commish changes the winner, player and points here. 440-data
-- pull_overrides.py copies these rows into dot-overrides.json on every run and the
-- data scripts lay them over the ledger (the ledger itself is never rewritten, so
-- deleting a row brings the original winner back).
-- Everyone can read (the data workflow reads with the public key); only the commish writes.

create table if not exists public.dot_overrides (
  season      int  not null,
  week        int  not null check (week between 1 and 30),
  pos         text not null check (pos in ('QB', 'RB', 'WR', 'TE')),
  managers    text[] not null check (cardinality(managers) between 1 and 4),  -- more than one = a tie, split
  player      text not null default '',
  points      numeric(6, 2),
  note        text,
  set_by      text references public.members(key) default public.my_key(),
  updated_at  timestamptz not null default now(),
  primary key (season, week, pos)
);

alter table public.dot_overrides enable row level security;
grant select on public.dot_overrides to anon, authenticated;
grant insert, update, delete on public.dot_overrides to authenticated;

drop policy if exists "read dot overrides" on public.dot_overrides;
create policy "read dot overrides" on public.dot_overrides for select using (true);
drop policy if exists "commish dot overrides" on public.dot_overrides;
create policy "commish dot overrides" on public.dot_overrides for all to authenticated
  using (public.is_commish()) with check (public.is_commish());
