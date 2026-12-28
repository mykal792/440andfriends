-- 083: "You're up" for a press conference. The commish sets up the questions on /podium/ and sends them to one member:
-- one open invite per member at a time, his questions (words, who asks, the reporter's recorded voice, his face) in
-- `questions`. He gets one bell notice (kind 'press-up', bell only) that opens /podium/?up; the commish texts him the same link.
-- Only that member (or the commish) can read it, and only that member can submit it (press_submit), which posts it to the Press
-- Room and closes the invite. press_seen = which press conferences a member has opened (the number on the Press Room menu tile, the
-- same on every device). Run after 082. Running it again is harmless.

create table if not exists public.press_invites (
  id            uuid primary key default gen_random_uuid(),
  member_key    text not null references public.members(key) on delete cascade,
  topic         text not null check (length(topic) between 1 and 80),
  questions     jsonb not null check (jsonb_typeof(questions) = 'array' and jsonb_array_length(questions) between 1 and 8 and length(questions::text) < 20000),
  due           date,
  status        text not null default 'open' check (status in ('open', 'done', 'off')),
  conference_id uuid references public.press_conferences(id) on delete set null,
  sent_at       timestamptz not null default now()
);
create unique index if not exists press_invites_one_open on public.press_invites (member_key) where status = 'open';
alter table public.press_invites enable row level security;
revoke all on public.press_invites from anon, authenticated;
grant select on public.press_invites to authenticated;
drop policy if exists "own press invite" on public.press_invites;
create policy "own press invite" on public.press_invites for select to authenticated using (member_key = public.my_key() or public.is_commish());

-- the commish sends (or changes) a member's questions. Only a new one rings his bell. Gives the invite's id.
create or replace function public.press_invite(who text, about text, qs jsonb, by_day date) returns uuid
language plpgsql security definer set search_path = public as $$
declare it uuid; n int := jsonb_array_length(qs);
begin
  if not public.is_commish() then raise exception 'Commissioner only.'; end if;
  if not exists (select 1 from public.members where key = who and active) then raise exception 'No such member.'; end if;
  update public.press_invites set topic = about, questions = qs, due = by_day where member_key = who and status = 'open' returning id into it;
  if it is not null then return it; end if;
  insert into public.press_invites (member_key, topic, questions, due) values (who, about, qs, by_day) returning id into it;
  insert into public.notifications (member_key, kind, actor, body, link, emailed_at)
  values (who, 'press-up', public.my_key(), n || case when n = 1 then ' question' else ' questions' end || ' waiting for you'
    || case when by_day is null then '' else ', due ' || to_char(by_day, 'FMDay, Mon FMDD') end, '/podium/?up', now());
  return it;
end $$;

-- call it off: it's gone from his page, and so is the notice
create or replace function public.press_invite_off(it uuid) returns void
language plpgsql security definer set search_path = public as $$
declare who text;
begin
  if not public.is_commish() then raise exception 'Commissioner only.'; end if;
  update public.press_invites set status = 'off' where id = it and status = 'open' returning member_key into who;
  delete from public.notifications where member_key = who and kind = 'press-up';
end $$;

-- he's done: post it and close the invite. Gives the press conference's id.
create or replace function public.press_submit(it uuid, audio text, secs real, tape jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare inv public.press_invites; conf uuid;
begin
  select * into inv from public.press_invites where id = it for update;
  if inv.id is null or inv.member_key is distinct from public.my_key() then raise exception 'These questions aren''t yours.'; end if;
  if inv.status <> 'open' then raise exception 'These questions are closed.'; end if;
  if position('/storage/v1/object/public/uploads/' || inv.member_key || '/press/' in audio) = 0 then raise exception 'That recording didn''t come from the site.'; end if;
  insert into public.press_conferences (member_key, topic, audio_url, dur, clip) values (inv.member_key, inv.topic, audio, secs, tape) returning id into conf;
  update public.press_invites set status = 'done', conference_id = conf where id = it;
  update public.notifications set read_at = coalesce(read_at, now()) where member_key = inv.member_key and kind = 'press-up';
  return conf;
end $$;

revoke all on function public.press_invite(text, text, jsonb, date), public.press_invite_off(uuid), public.press_submit(uuid, text, real, jsonb) from public, anon;
grant execute on function public.press_invite(text, text, jsonb, date), public.press_invite_off(uuid), public.press_submit(uuid, text, real, jsonb) to authenticated;

-- what each member has opened
create table if not exists public.press_seen (
  member_key    text not null default public.my_key() references public.members(key) on delete cascade,
  conference_id uuid not null references public.press_conferences(id) on delete cascade,
  seen_at       timestamptz not null default now(),
  primary key (member_key, conference_id)
);
alter table public.press_seen enable row level security;
revoke all on public.press_seen from anon, authenticated;
grant select on public.press_seen to authenticated;
grant insert (conference_id) on public.press_seen to authenticated;
drop policy if exists "own press seen" on public.press_seen;
create policy "own press seen" on public.press_seen for select to authenticated using (member_key = public.my_key());
drop policy if exists "add own press seen" on public.press_seen;
create policy "add own press seen" on public.press_seen for insert to authenticated with check (member_key = public.my_key());
