-- 076: RSVPs for poker night (owner, Dec 2026: "so I know who's accepted it and who's not going to come").
-- One answer per member per scheduled night ('in' | 'out', change it any time). An answer belongs to that exact time: a new time
-- (or calling it off) clears them, so everyone is asked again. Whoever schedules the night starts as in.
-- Read by any member through poker_rsvps(tid) (everyone active, answer null = hasn't said); written only by poker_rsvp().
-- Setting or moving a night rings everyone's bell (kind 'poker', bell only, opens the RSVP pop-up); calling it off rings only the
-- guys who were in. One poker night notice at a time: a new one replaces the old. Running it again is harmless.

create table if not exists public.poker_rsvps (
  table_id   bigint not null references public.poker_tables(id) on delete cascade,
  night      timestamptz not null,                 -- = poker_tables.next_at when he answered
  member_key text not null references public.members(key) on delete cascade,
  answer     text not null check (answer in ('in', 'out')),
  set_at     timestamptz not null default now(),
  constraint poker_rsvps_pkey primary key (table_id, night, member_key)
);
alter table public.poker_rsvps enable row level security;    -- no policies: only the functions below touch it
revoke all on public.poker_rsvps from anon, authenticated;

create or replace function public.poker_rsvps(tid bigint) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.my_key() is null then null else (
    select jsonb_build_object('at', t.next_at, 'by', t.next_by, 'rows',
      (select coalesce(jsonb_agg(jsonb_build_object('key', m.key, 'name', m.display_name, 'answer', r.answer)
                order by r.set_at nulls last, m.display_name), '[]'::jsonb)
         from public.members m left join public.poker_rsvps r on r.member_key = m.key and r.table_id = t.id and r.night = t.next_at
        where m.active))
      from public.poker_tables t where t.id = tid) end
$$;

-- p_at = the time he was looking at, so nobody says yes to a night that just moved.
create or replace function public.poker_rsvp(tid bigint, p_at timestamptz, p_answer text) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); t public.poker_tables;
begin
  if me is null then raise exception 'Log in first.'; end if;
  if p_answer is null or p_answer not in ('in', 'out') then raise exception 'Say in or out.'; end if;
  select * into t from public.poker_tables where id = tid for update;
  if t.next_at is null then raise exception 'Poker night was called off.'; end if;
  if p_at is distinct from t.next_at then raise exception 'Poker night just moved. Check the new time.'; end if;
  insert into public.poker_rsvps (table_id, night, member_key, answer) values (tid, p_at, me, p_answer)
    on conflict on constraint poker_rsvps_pkey do update set answer = excluded.answer, set_at = now()
      where poker_rsvps.answer <> excluded.answer;
  perform public.poker_bump(tid);
end $$;

-- 050's function + RSVPs: old answers go, the one who set it is in, everyone else gets a bell notice.
create or replace function public.poker_schedule(tid bigint, at timestamptz) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); was timestamptz; lnk text := '/poker/?live&rsvp'; msg text;
begin
  select next_at into was from public.poker_tables where id = tid for update;
  if me is null then raise exception 'Log in first.'; end if;
  if at is not null and (at < now() - interval '1 hour' or at > now() + interval '120 days') then
    raise exception 'Pick a time in the next few months.';
  end if;
  update public.poker_tables set next_at = at, next_by = case when at is null then null else me end where id = tid;
  if was is not null and was < now() then was := null; end if;      -- the last one already happened: this is a new night
  if at is distinct from was then
    delete from public.notifications n where n.kind = 'poker' and n.link = lnk;
    msg := case when at is null then 'called off poker night.'
      else case when was is null then 'set a poker night: ' else 'moved poker night to ' end
        || to_char(at at time zone 'America/New_York', 'Dy, Mon FMDD "at" FMHH12:MI AM') || ' ET. Are you in?' end;
    insert into public.notifications (member_key, actor, kind, body, link, emailed_at)
      select m.key, me, 'poker', msg, lnk, now() from public.members m
       where m.active and m.key <> me and (at is not null or (was is not null and exists (
         select 1 from public.poker_rsvps r where r.table_id = tid and r.night = was and r.member_key = m.key and r.answer = 'in')));
  end if;
  delete from public.poker_rsvps r where r.table_id = tid and (at is null or r.night <> at);
  if at is not null then
    insert into public.poker_rsvps (table_id, night, member_key, answer) values (tid, at, me, 'in')
      on conflict on constraint poker_rsvps_pkey do nothing;
  end if;
  perform public.poker_bump(tid);
end $$;

revoke execute on function public.poker_rsvps(bigint), public.poker_rsvp(bigint, timestamptz, text), public.poker_schedule(bigint, timestamptz) from public, anon;
grant execute on function public.poker_rsvps(bigint), public.poker_rsvp(bigint, timestamptz, text), public.poker_schedule(bigint, timestamptz) to authenticated;
