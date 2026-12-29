-- 089: press conferences that belong together sit together in the Press Room (owner, Dec 2026: the playoff ones are one group, the
-- rest go by week). `event` = the group's name ("2026 Playoffs", "2026 Week 5"; src/lib/press-event.js), set when the commish sends the
-- questions and carried over when he answers. Also: Claude can add one more man to a week's plan after others were sent
-- (bot_press_add; press_inbox.py add); what's there stays as it is. Run after 088. Running it again is harmless.

alter table public.press_invites add column if not exists event text check (length(event) between 1 and 40);
alter table public.press_conferences add column if not exists event text check (length(event) between 1 and 40);

-- same as 083 + the group
drop function if exists public.press_invite(text, text, jsonb, date);
create or replace function public.press_invite(who text, about text, qs jsonb, by_day date, grp text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare it uuid; n int := jsonb_array_length(qs);
begin
  if not public.is_commish() then raise exception 'Commissioner only.'; end if;
  if not exists (select 1 from public.members where key = who and active) then raise exception 'No such member.'; end if;
  update public.press_invites set topic = about, questions = qs, due = by_day, event = coalesce(grp, event) where member_key = who and status = 'open' returning id into it;
  if it is not null then return it; end if;
  insert into public.press_invites (member_key, topic, questions, due, event) values (who, about, qs, by_day, grp) returning id into it;
  insert into public.notifications (member_key, kind, actor, body, link, emailed_at)
  values (who, 'press-up', public.my_key(), n || case when n = 1 then ' question' else ' questions' end || ' waiting for you'
    || case when by_day is null then '' else ', due ' || to_char(by_day, 'FMDay, Mon FMDD') end, '/podium/?up', now());
  return it;
end $$;
revoke all on function public.press_invite(text, text, jsonb, date, text) from public, anon;
grant execute on function public.press_invite(text, text, jsonb, date, text) to authenticated;

create or replace function public.press_submit(it uuid, audio text, secs real, tape jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare inv public.press_invites; conf uuid;
begin
  select * into inv from public.press_invites where id = it for update;
  if inv.id is null or inv.member_key is distinct from public.my_key() then raise exception 'These questions aren''t yours.'; end if;
  if inv.status <> 'open' then raise exception 'These questions are closed.'; end if;
  if position('/storage/v1/object/public/uploads/' || inv.member_key || '/press/' in audio) = 0 then raise exception 'That recording didn''t come from the site.'; end if;
  insert into public.press_conferences (member_key, topic, audio_url, dur, clip, event) values (inv.member_key, inv.topic, audio, secs, tape, inv.event) returning id into conf;
  update public.press_invites set status = 'done', conference_id = conf where id = it;
  update public.notifications set read_at = coalesce(read_at, now()) where member_key = inv.member_key and kind = 'press-up';
  return conf;
end $$;

-- one more man for a week's plan (or a new set for one already in it, unless his was sent). The others and what was sent stay put.
create or replace function public.bot_press_add(k text, p_season int, p_week int, p_pick jsonb) returns bigint
language plpgsql security definer set search_path = public as $$
declare d public.press_plans; q jsonb; who text := p_pick->>'key'; called text;
begin
  if not public.inbox_bot_ok(k) then raise exception 'Bad key.'; end if;
  select display_name into called from public.members where key = who and active;
  if called is null then raise exception 'No such member: %', who; end if;
  if length(coalesce(p_pick->>'why', '')) not between 1 and 240 or length(coalesce(p_pick->>'topic', '')) not between 1 and 80 then raise exception 'A pick needs a short reason and a topic.'; end if;
  if jsonb_typeof(p_pick->'questions') is distinct from 'array' or jsonb_array_length(p_pick->'questions') not between 1 and 8 then raise exception 'One to eight questions.'; end if;
  for q in select * from jsonb_array_elements(p_pick->'questions') loop
    if length(coalesce(q->>'text', '')) not between 1 and 320 then raise exception 'A question is empty or over 320 characters.'; end if;
  end loop;
  select * into d from public.press_plans where season = p_season and week = p_week for update;
  if d.id is null then raise exception 'No plan for that week yet.'; end if;
  if exists (select 1 from jsonb_array_elements(d.sent) s where s->>'to' = who) then raise exception 'His questions were already sent.'; end if;
  if (select count(*) from jsonb_array_elements(d.picks) x where x->>'key' <> who) >= 6 then raise exception 'That week is full.'; end if;
  update public.press_plans set updated_at = now(), read_at = null,
    picks = (select coalesce(jsonb_agg(x order by n), '[]'::jsonb) from jsonb_array_elements(d.picks) with ordinality t(x, n) where x->>'key' <> who) || jsonb_build_array(p_pick)
    where id = d.id;
  insert into public.notifications (member_key, kind, body, link, emailed_at)
    select m.key, 'inbox', initcap(called) || '''s press questions are ready.', '/podium/?setup', now() from public.members m where m.is_commish and m.active;
  return d.id;
end $$;
revoke execute on function public.bot_press_add(text, int, int, jsonb) from public;
grant execute on function public.bot_press_add(text, int, int, jsonb) to anon, authenticated;

-- the ones already out: the two finalists' (sent Dec 29, 2026) and the first one ever
update public.press_invites set event = '2026 Playoffs' where event is null and member_key in ('garrett', 'scarpitti') and sent_at between '2026-12-28' and '2027-01-05';
update public.press_conferences c set event = i.event from public.press_invites i where i.conference_id = c.id and c.event is null and i.event is not null;
update public.press_conferences set event = 'Site launch' where event is null and member_key = 'schilling' and posted_at < '2026-12-29';
