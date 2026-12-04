-- 018: Rock Paper Scissors. Challenge anyone in the league to a best of 3, 5 or 7
-- that plays out over days, one throw at a time.
--
--   * The challenger throws first. The other guy answers without seeing it. Whoever
--     answered a round throws first in the next one. Ties replay.
--   * A throw stays hidden until it's answered: nobody can read rps_rounds directly,
--     only through rps_load(), which masks an unanswered throw as 'x' for everyone
--     but the guy who threw it. Throws only go in through rps_throw().
--   * One live match per pair. Dean follows the league but doesn't play.
--   * Private matches stay between the two of them until they're over; public ones
--     (is_public, with an optional label like "Dot Pot tiebreaker") can be watched
--     by everyone, and the whole league gets a bell notice when one starts.
--   * Bell notices (kind 'rps'): challenged, your turn, round answered, match over,
--     nudges (one a day per match). They're marked emailed so the email robot
--     skips them. One reminder email if a throw has sat 5 days; after 7 days the
--     guy who was waiting wins by forfeit (rps_tick, hourly).
-- Run after 013. Running it again is harmless.

create table if not exists public.rps_matches (
  id          bigint generated always as identity primary key,
  a           text not null default public.my_key() references public.members(key),  -- challenger
  b           text not null references public.members(key),
  best_of     int  not null default 3 check (best_of in (3, 5, 7)),
  is_public   boolean not null default false,
  label       text check (label is null or char_length(label) <= 60),
  status      text not null default 'live' check (status in ('live', 'done', 'forfeit')),
  winner      text references public.members(key),
  sa          int  not null default 0,          -- round wins
  sb          int  not null default 0,
  created_at  timestamptz not null default now(),
  last_at     timestamptz not null default now(),   -- the last throw
  ended_at    timestamptz,
  nudged_at   timestamptz,
  reminded_at timestamptz,
  check (a <> b)
);
create unique index if not exists rps_one_live on public.rps_matches (least(a, b), greatest(a, b)) where status = 'live';
create index if not exists rps_matches_last on public.rps_matches (last_at desc);

create table if not exists public.rps_rounds (
  match_id bigint not null references public.rps_matches(id) on delete cascade,
  n        int  not null,
  first    text not null check (first in ('a', 'b')),
  ta       text check (ta in ('r', 'p', 's')),
  tb       text check (tb in ('r', 'p', 's')),
  primary key (match_id, n)
);

alter table public.rps_matches enable row level security;
alter table public.rps_rounds enable row level security;
revoke all on public.rps_rounds from public, anon, authenticated;     -- throws only through the functions
revoke all on public.rps_matches from public, anon, authenticated;
grant select on public.rps_matches to authenticated;                   -- for live updates (Realtime)

drop policy if exists "members see matches" on public.rps_matches;
create policy "members see matches" on public.rps_matches for select to authenticated
  using (public.my_key() is not null and (is_public or status <> 'live' or public.my_key() in (a, b)));

-- x beats y
create or replace function public.rps_beats(x text, y text) returns boolean
language sql immutable as $$ select (x, y) in (('r', 's'), ('s', 'p'), ('p', 'r')) $$;

-- whose throw it is in a live match: 'a' or 'b'
create or replace function public.rps_due_side(mid bigint) returns text
language sql stable security definer set search_path = public as $$
  select case when r.n is null then 'a'
              when r.ta is null then 'a'
              when r.tb is null then 'b'
              when r.first = 'a' then 'b' else 'a' end       -- whoever answered leads the next round
  from (select 1) z
  left join lateral (select * from public.rps_rounds where match_id = mid order by n desc limit 1) r on true
$$;

-- a bell notice (never emailed by the email robot)
create or replace function public.rps_note(who text, actor text, body text) returns void
language sql security definer set search_path = public as $$
  insert into public.notifications (member_key, kind, actor, body, emailed_at) values (who, 'rps', actor, body, now())
$$;

-- Everything the page shows: my matches, public live matches, every finished match.
-- An unanswered throw reads 'x' unless it's mine.
create or replace function public.rps_load() returns jsonb
language sql stable security definer set search_path = public as $$
  with me as (select public.my_key() k)
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', m.id, 'a', m.a, 'b', m.b, 'best', m.best_of, 'pub', m.is_public, 'label', m.label,
      'status', m.status, 'winner', m.winner, 'sa', m.sa, 'sb', m.sb,
      'created', m.created_at, 'last', m.last_at, 'ended', m.ended_at, 'nudged', m.nudged_at,
      'due', case when m.status = 'live' then case public.rps_due_side(m.id) when 'a' then m.a else m.b end end,
      'rounds', (select coalesce(jsonb_agg(jsonb_build_object('n', r.n, 'first', r.first,
                   'ta', case when r.ta is null then null when r.tb is not null or me.k = m.a then r.ta else 'x' end,
                   'tb', case when r.tb is null then null when r.ta is not null or me.k = m.b then r.tb else 'x' end) order by r.n), '[]'::jsonb)
                 from public.rps_rounds r where r.match_id = m.id)
    ) order by m.last_at desc), '[]'::jsonb)
  from public.rps_matches m, me
  where me.k is not null and (m.is_public or m.status <> 'live' or me.k in (m.a, m.b))
$$;

-- Start a match with my first throw. Returns the match id.
create or replace function public.rps_challenge(opp text, best int, pub boolean, lbl text, t text) returns bigint
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); mid bigint; oname text;
begin
  if me is null or me = 'dean' then raise exception 'Only league members can play.'; end if;
  select initcap(display_name) into oname from public.members where key = opp and active;
  if opp is null or opp = me or opp = 'dean' or oname is null then raise exception 'Pick someone in the league.'; end if;
  if best is null or best not in (3, 5, 7) then raise exception 'Best of 3, 5 or 7.'; end if;
  if t is null or t not in ('r', 'p', 's') then raise exception 'Pick rock, paper or scissors.'; end if;
  if exists (select 1 from public.rps_matches where status = 'live' and least(a, b) = least(me, opp) and greatest(a, b) = greatest(me, opp)) then
    raise exception 'You already have a match going with %.', oname;
  end if;
  lbl := case when coalesce(pub, false) then left(nullif(btrim(lbl), ''), 60) end;
  insert into public.rps_matches (a, b, best_of, is_public, label) values (me, opp, best, coalesce(pub, false), lbl) returning id into mid;
  insert into public.rps_rounds (match_id, n, first, ta) values (mid, 1, 'a', t);
  perform public.rps_note(opp, me, 'challenged you to Rock Paper Scissors, best of ' || best || '. Your throw.');
  if pub then
    insert into public.notifications (member_key, kind, actor, body, emailed_at)
    select key, 'rps', me, 'started a public Rock Paper Scissors match with ' || oname || coalesce(': ' || lbl, '') || '. Watch it live.', now()
      from public.members where active and key not in (me, opp);
  end if;
  return mid;
end $$;

-- My throw in a match: answer the open round, or lead the next one.
-- Returns {round, mine, theirs?, res? ('w'|'l'|'t'), sa, sb, over}.
create or replace function public.rps_throw(mid bigint, t text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me text := public.my_key(); m public.rps_matches; r public.rps_rounds;
  side text; opp text; theirs text; res text; need int; over boolean := false; nn int; my int; their int;
begin
  select * into m from public.rps_matches where id = mid for update;
  if m.id is null or me is null or me not in (m.a, m.b) then raise exception 'That''s not your match.'; end if;
  if m.status <> 'live' then raise exception 'This match is over.'; end if;
  if t is null or t not in ('r', 'p', 's') then raise exception 'Pick rock, paper or scissors.'; end if;
  side := case when me = m.a then 'a' else 'b' end;
  opp := case when side = 'a' then m.b else m.a end;
  if public.rps_due_side(mid) <> side then raise exception 'It''s not your throw yet.'; end if;
  select * into r from public.rps_rounds where match_id = mid order by n desc limit 1;

  if r.n is not null and (r.ta is null or r.tb is null) then
    -- answering
    if side = 'a' then update public.rps_rounds set ta = t where match_id = mid and rps_rounds.n = r.n returning * into r;
    else update public.rps_rounds set tb = t where match_id = mid and rps_rounds.n = r.n returning * into r; end if;
    theirs := case when side = 'a' then r.tb else r.ta end;
    if public.rps_beats(r.ta, r.tb) then m.sa := m.sa + 1; elsif public.rps_beats(r.tb, r.ta) then m.sb := m.sb + 1; end if;
    res := case when public.rps_beats(t, theirs) then 'w' when public.rps_beats(theirs, t) then 'l' else 't' end;
    need := (m.best_of + 1) / 2;
    my := case when side = 'a' then m.sa else m.sb end; their := case when side = 'a' then m.sb else m.sa end;
    over := m.sa >= need or m.sb >= need;
    if over then
      update public.rps_matches set sa = m.sa, sb = m.sb, status = 'done', winner = case when m.sa >= need then m.a else m.b end,
        last_at = now(), ended_at = now(), reminded_at = null where id = mid;
      perform public.rps_note(opp, me, case when my > their then 'beat you at Rock Paper Scissors, ' || my || '–' || their || '.'
                                            else 'lost to you at Rock Paper Scissors. You win ' || their || '–' || my || '!' end);
    else
      update public.rps_matches set sa = m.sa, sb = m.sb, last_at = now(), reminded_at = null where id = mid;
      perform public.rps_note(opp, me, 'answered round ' || r.n || ': ' ||
        case res when 'w' then 'he took it' when 'l' then 'you took it' else 'a tie' end || '. It''s ' || their || '–' || my || ', and he throws first next.');
    end if;
    return jsonb_build_object('round', r.n, 'mine', t, 'theirs', theirs, 'res', res, 'sa', m.sa, 'sb', m.sb, 'over', over);
  end if;

  -- leading a new round
  nn := coalesce(r.n, 0) + 1;
  insert into public.rps_rounds (match_id, n, first, ta, tb)
    values (mid, nn, side, case when side = 'a' then t end, case when side = 'b' then t end);
  update public.rps_matches set last_at = now(), reminded_at = null where id = mid;
  perform public.rps_note(opp, me, 'threw first in round ' || nn || '. Your throw.');
  return jsonb_build_object('round', nn, 'mine', t, 'sa', m.sa, 'sb', m.sb, 'over', false);
end $$;

-- Poke the other guy when it's his throw (once a day per match).
create or replace function public.rps_nudge(mid bigint) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); m public.rps_matches; opp text;
begin
  select * into m from public.rps_matches where id = mid for update;
  if m.id is null or me is null or me not in (m.a, m.b) or m.status <> 'live' then raise exception 'That''s not your match.'; end if;
  opp := case when me = m.a then m.b else m.a end;
  if (case public.rps_due_side(mid) when 'a' then m.a else m.b end) <> opp then raise exception 'It''s your throw.'; end if;
  if m.nudged_at > now() - interval '1 day' then raise exception 'One nudge a day.'; end if;
  update public.rps_matches set nudged_at = now() where id = mid;
  perform public.rps_note(opp, me, 'nudged you. Your Rock Paper Scissors throw is waiting.');
end $$;

-- The one email: a throw that has sat 5 days. Respects Settings (pause, the
-- Rock Paper Scissors email switch).
create or replace function public.rps_email(who text, actor text, left_days int) returns void
language plpgsql security definer set search_path = public as $$
declare api text; addr text; aname text; ok boolean; html text; line text;
begin
  select decrypted_secret into api from vault.decrypted_secrets where name = 'resend_api_key' limit 1;
  if api is null then return; end if;
  select mb.email, coalesce(not s.pause_email and coalesce((s.notify -> 'rps' ->> 'email')::boolean, true), true)
    into addr, ok from public.members mb left join public.member_settings s on s.member_key = mb.key where mb.key = who;
  if addr is null or not ok then return; end if;
  select initcap(display_name) into aname from public.members where key = actor;
  line := coalesce(aname, 'Your opponent') || ' is waiting on your throw.';
  html := '<a href="' || public.site_url() || '/rps/" style="display:block;text-decoration:none;color:#333333;margin:0 0 10px">'
    || '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f0f0ee;border-radius:18px"><tr>'
    || '<td width="62" valign="top" style="padding:14px 0 14px 14px;width:48px"><img src="https://mykal792.github.io/440-data/email/avatars/' || actor
    || '.png" width="48" height="48" alt="" style="display:block;width:48px;height:48px;border-radius:24px;border:0"></td>'
    || '<td valign="top" style="padding:15px 16px 14px 12px">'
    || '<div style="font:400 11px/1.3 ''Rotundo 440'',''Arial Black'',Arial,sans-serif;letter-spacing:1px;text-transform:uppercase;color:#6f6f6c">Rock Paper Scissors</div>'
    || '<div style="font:700 16px/1.4 Arial,Helvetica,sans-serif;color:#333333;margin-top:4px">' || public.html_esc(line) || '</div>'
    || '<div style="font:12px/1.4 Arial,Helvetica,sans-serif;color:#6f6f6c;margin-top:5px">' || left_days || ' days left before you forfeit'
    || ' &nbsp;·&nbsp; <span style="color:#2eb57b;font-weight:700">Throw now &rsaquo;</span></div></td></tr></table></a>';
  html := replace(replace(public.alert_html('Your throw', 'A Rock Paper Scissors match is waiting on you.', html, false),
            public.site_url() || '/updates/"', public.site_url() || '/rps/"'), 'OPEN UPDATES', 'THROW NOW');
  perform net.http_post(
    url := 'https://api.resend.com/emails',
    headers := jsonb_build_object('Authorization', 'Bearer ' || api, 'Content-Type', 'application/json'),
    body := jsonb_build_object('from', '440 & Friends <no-reply@440andfriends.com>', 'to', jsonb_build_array(addr),
      'subject', line || ' ' || left_days || ' days left.', 'html', html,
      'text', line || ' ' || left_days || ' days left before you forfeit.' || E'\n\n' || public.site_url() || '/rps/'
              || E'\n\nChange what you get emailed: ' || public.site_url() || '/settings/'));
end $$;

-- Hourly: forfeits after 7 days with no throw, the 5-day reminder email.
create or replace function public.rps_tick() returns void
language plpgsql security definer set search_path = public as $$
declare m public.rps_matches; due text; other text;
begin
  for m in select * from public.rps_matches where status = 'live' and last_at < now() - interval '7 days' for update loop
    due := case public.rps_due_side(m.id) when 'a' then m.a else m.b end;
    other := case when due = m.a then m.b else m.a end;
    update public.rps_matches set status = 'forfeit', winner = other, ended_at = now() where id = m.id;
    perform public.rps_note(due, other, 'wins your Rock Paper Scissors match by forfeit. No throw in 7 days.');
    perform public.rps_note(other, due, 'forfeited your Rock Paper Scissors match. No throw in 7 days, so you win.');
  end loop;
  for m in select * from public.rps_matches where status = 'live' and reminded_at is null and last_at < now() - interval '5 days' for update loop
    due := case public.rps_due_side(m.id) when 'a' then m.a else m.b end;
    other := case when due = m.a then m.b else m.a end;
    update public.rps_matches set reminded_at = now() where id = m.id;
    perform public.rps_note(due, other, 'is still waiting on your throw. 2 days left before you forfeit.');
    begin
      perform public.rps_email(due, other, 2);
    exception when others then null;     -- a failed email never stops the forfeits
    end;
  end loop;
end $$;

revoke execute on function public.rps_due_side(bigint), public.rps_note(text, text, text), public.rps_tick(),
  public.rps_email(text, text, int) from public, anon, authenticated;
revoke execute on function public.rps_load(), public.rps_challenge(text, int, boolean, text, text),
  public.rps_throw(bigint, text), public.rps_nudge(bigint) from public, anon;
grant execute on function public.rps_load(), public.rps_challenge(text, int, boolean, text, text),
  public.rps_throw(bigint, text), public.rps_nudge(bigint) to authenticated;

do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'rps_matches') then
    alter publication supabase_realtime add table public.rps_matches;
  end if;
end $$;

select cron.unschedule(jobid) from cron.job where jobname = '440-rps';
select cron.schedule('440-rps', '17 * * * *', 'select public.rps_tick()');
