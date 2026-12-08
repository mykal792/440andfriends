-- 026: Rock Paper Scissors bell notices: fewer of them, and each knows its match.
--
--   * notifications.rps_match: the match an RPS notice is about, filled in by a trigger
--     (the live match between the two, else their newest one). The bell uses it to open
--     that match in a pop-up on whatever page you're on.
--   * One notice per turn: when he answers a round and then throws first in the next one,
--     the "answered round N" notice (if you haven't read it) is folded into the new one:
--     'your turn in round N+1. Round N: he took it, it's 1–2.' A message sent with the
--     throw no longer rides on the notice.
--   * Match chat sends NO bell notices (owner, Dec 2026): the chat icon's dot on the match
--     card shows a new message. rps_say() below drops them; old 'said:' notices are hidden
--     by the bell.
-- Run after 025. Running it again is harmless.

alter table public.notifications add column if not exists rps_match bigint references public.rps_matches(id) on delete set null;

create or replace function public.rps_notice_fold() returns trigger
language plpgsql security definer set search_path = public as $$
declare old public.notifications; n int; res text; score text;
begin
  if new.kind <> 'rps' or new.actor is null then return new; end if;
  if new.rps_match is null then
    select id into new.rps_match from public.rps_matches
      where least(a, b) = least(new.member_key, new.actor) and greatest(a, b) = greatest(new.member_key, new.actor)
      order by (status = 'live') desc, last_at desc limit 1;
  end if;
  if new.rps_match is not null and new.body like 'threw first in round %' then
    select * into old from public.notifications
      where member_key = new.member_key and actor = new.actor and kind = 'rps' and read_at is null
        and rps_match = new.rps_match and body like 'answered round %'
      order by id desc limit 1;
    if old.id is not null then
      n := substring(old.body from 'answered round (\d+)')::int;
      res := case when old.body like '%he took it%' then 'he took it' when old.body like '%you took it%' then 'you took it' else 'a tie' end;
      score := substring(old.body from 'It''s (\d+–\d+)');
      new.body := 'your turn in round ' || (n + 1) || '. Round ' || n || ': ' || res || coalesce(', it''s ' || score, '') || '.';
      delete from public.notifications where id = old.id;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists rps_notice_fold on public.notifications;
create trigger rps_notice_fold before insert on public.notifications
  for each row when (new.kind = 'rps') execute function public.rps_notice_fold();

-- fill in the match on notices already in the bell
update public.notifications n set rps_match = (
  select id from public.rps_matches m
   where least(m.a, m.b) = least(n.member_key, n.actor) and greatest(m.a, m.b) = greatest(n.member_key, n.actor)
     and m.created_at <= n.created_at + interval '1 minute'
   order by m.created_at desc limit 1)
where n.kind = 'rps' and n.rps_match is null and n.actor is not null;

-- rps_say without bell notices (was in 025)
create or replace function public.rps_say(mid bigint, msg text, with_throw boolean default false) returns bigint
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); m public.rps_matches; rn int; msgid bigint; txt text := btrim(coalesce(msg, ''));
begin
  select * into m from public.rps_matches where id = mid;
  if m.id is null or me is null or me not in (m.a, m.b) then raise exception 'That''s not your match.'; end if;
  if txt = '' then raise exception 'Type something first.'; end if;
  if char_length(txt) > 280 then raise exception 'Keep it under 280 characters.'; end if;
  if (select count(*) from public.rps_messages where author = me and created_at > now() - interval '1 minute') >= 10 then
    raise exception 'Slow down a little.';
  end if;
  if with_throw then
    select n into rn from public.rps_rounds r where r.match_id = mid
      and ((me = m.a and r.ta is not null) or (me = m.b and r.tb is not null)) order by n desc limit 1;
  end if;
  insert into public.rps_messages (match_id, author, body, round) values (mid, me, txt, rn) returning id into msgid;
  return msgid;
end $$;
