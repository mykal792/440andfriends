-- 040: Rock Paper Scissors challenges nobody answered just go away (owner, Dec 2026).
--
--   * A challenge the other guy never answers (he hasn't thrown once) is deleted after
--     7 days: no forfeit, no win, nothing in the records. The challenger gets a bell
--     notice that it expired; the "challenged you" notices for it are removed.
--   * A match he DID start playing still forfeits after 7 days with no throw, as before.
--   * The 5-day reminder for an unanswered challenge says it expires, not forfeits.
--   * Clean-up: old forfeits where the other guy never threw (e.g. Schilling's test
--     challenge to Garrett) are deleted the same way.
-- Run after 039. Running it again is harmless.

-- true while b has never thrown (only round 1, b's throw empty)
create or replace function public.rps_unanswered(mid bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select not exists (select 1 from public.rps_rounds where match_id = mid and (tb is not null or n > 1))
$$;

-- the reminder email, now with expire wording for an unanswered challenge
drop function if exists public.rps_email(text, text, int);
create or replace function public.rps_email(who text, actor text, left_days int, expires boolean default false) returns void
language plpgsql security definer set search_path = public as $$
declare api text; addr text; aname text; ok boolean; html text; line text; tail text;
begin
  select decrypted_secret into api from vault.decrypted_secrets where name = 'resend_api_key' limit 1;
  if api is null then return; end if;
  select mb.email, coalesce(not s.pause_email and coalesce((s.notify -> 'rps' ->> 'email')::boolean, true), true)
    into addr, ok from public.members mb left join public.member_settings s on s.member_key = mb.key where mb.key = who;
  if addr is null or not ok then return; end if;
  select initcap(display_name) into aname from public.members where key = actor;
  line := case when expires then coalesce(aname, 'Someone') || ' challenged you to Rock Paper Scissors.'
               else coalesce(aname, 'Your opponent') || ' is waiting on your throw.' end;
  tail := case when expires then ' days left before the challenge expires' else ' days left before you forfeit' end;
  html := '<a href="' || public.site_url() || '/rps/" style="display:block;text-decoration:none;color:#333333;margin:0 0 10px">'
    || '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f0f0ee;border-radius:18px"><tr>'
    || '<td width="62" valign="top" style="padding:14px 0 14px 14px;width:48px"><img src="https://mykal792.github.io/440-data/email/avatars/' || actor
    || '.png" width="48" height="48" alt="" style="display:block;width:48px;height:48px;border-radius:24px;border:0"></td>'
    || '<td valign="top" style="padding:15px 16px 14px 12px">'
    || '<div style="font:400 11px/1.3 ''Rotundo 440'',''Arial Black'',Arial,sans-serif;letter-spacing:1px;text-transform:uppercase;color:#6f6f6c">Rock Paper Scissors</div>'
    || '<div style="font:700 16px/1.4 Arial,Helvetica,sans-serif;color:#333333;margin-top:4px">' || public.html_esc(line) || '</div>'
    || '<div style="font:12px/1.4 Arial,Helvetica,sans-serif;color:#6f6f6c;margin-top:5px">' || left_days || tail
    || ' &nbsp;·&nbsp; <span style="color:#2eb57b;font-weight:700">Throw now &rsaquo;</span></div></td></tr></table></a>';
  html := replace(replace(public.alert_html('Your throw', 'A Rock Paper Scissors match is waiting on you.', html, false),
            public.site_url() || '/updates/"', public.site_url() || '/rps/"'), 'OPEN UPDATES', 'THROW NOW');
  perform net.http_post(
    url := 'https://api.resend.com/emails',
    headers := jsonb_build_object('Authorization', 'Bearer ' || api, 'Content-Type', 'application/json'),
    body := jsonb_build_object('from', '440 & Friends <no-reply@440andfriends.com>', 'to', jsonb_build_array(addr),
      'subject', line || ' ' || left_days || ' days left.', 'html', html,
      'text', line || ' ' || left_days || tail || '.' || E'\n\n' || public.site_url() || '/rps/'
              || E'\n\nChange what you get emailed: ' || public.site_url() || '/settings/'));
end $$;

-- Hourly: unanswered challenges expire after 7 days, started matches forfeit, the 5-day reminder.
create or replace function public.rps_tick() returns void
language plpgsql security definer set search_path = public as $$
declare m public.rps_matches; due text; other text; fresh boolean;
begin
  for m in select * from public.rps_matches where status = 'live' and last_at < now() - interval '7 days' for update loop
    if public.rps_unanswered(m.id) then
      delete from public.notifications where kind = 'rps' and rps_match = m.id;
      delete from public.rps_matches where id = m.id;           -- rounds + chat go with it
      perform public.rps_note(m.a, m.b, 'didn''t answer your Rock Paper Scissors challenge in 7 days, so it''s off. No result.');
      update public.notifications set rps_match = null                -- the trigger tied it to an older match of theirs
        where id = (select max(id) from public.notifications where member_key = m.a and actor = m.b and kind = 'rps');
      continue;
    end if;
    due := case public.rps_due_side(m.id) when 'a' then m.a else m.b end;
    other := case when due = m.a then m.b else m.a end;
    update public.rps_matches set status = 'forfeit', winner = other, ended_at = now() where id = m.id;
    perform public.rps_note(due, other, 'wins your Rock Paper Scissors match by forfeit. No throw in 7 days.');
    perform public.rps_note(other, due, 'forfeited your Rock Paper Scissors match. No throw in 7 days, so you win.');
  end loop;
  for m in select * from public.rps_matches where status = 'live' and reminded_at is null and last_at < now() - interval '5 days' for update loop
    due := case public.rps_due_side(m.id) when 'a' then m.a else m.b end;
    other := case when due = m.a then m.b else m.a end;
    fresh := public.rps_unanswered(m.id);
    update public.rps_matches set reminded_at = now() where id = m.id;
    perform public.rps_note(due, other, case when fresh then 'is still waiting on your answer. 2 days left before the challenge expires.'
                                             else 'is still waiting on your throw. 2 days left before you forfeit.' end);
    begin
      perform public.rps_email(due, other, 2, fresh);
    exception when others then null;     -- a failed email never stops the tick
    end;
  end loop;
end $$;

revoke execute on function public.rps_unanswered(bigint), public.rps_tick(),
  public.rps_email(text, text, int, boolean) from public, anon, authenticated;

-- Clean-up: forfeits that were really unanswered challenges come out of the records.
do $$
declare mid bigint;
begin
  for mid in select id from public.rps_matches where status = 'forfeit' and public.rps_unanswered(id) loop
    delete from public.notifications where kind = 'rps' and rps_match = mid;
    delete from public.rps_matches where id = mid;
  end loop;
end $$;
