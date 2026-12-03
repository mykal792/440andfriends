-- 009: email alerts.
-- Every 5 minutes the database emails each member what's new for them (the same
-- things that light up their bell), through Resend, from no-reply@440andfriends.com.
-- Members choose what gets emailed, and "right away" or "once a day", on the
-- Settings page. Nothing is emailed until a Resend API key is saved in the Vault
-- under the name resend_api_key (Project Settings > Vault).
-- Running this again is harmless.

create extension if not exists pg_net;    -- lets the database call Resend
create extension if not exists pg_cron;   -- runs the job on a timer

-- Where the links in emails point. Change it on launch day.
create or replace function public.site_url() returns text
language sql immutable as $$ select 'https://mykal792.github.io/440andfriends' $$;

create or replace function public.html_esc(t text) returns text
language sql immutable as $$
  select replace(replace(replace(replace(coalesce(t, ''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;')
$$;

-- Start clean: notices already in people's bells don't get emailed.
update public.notifications set emailed_at = now() where emailed_at is null;

-- One notice as a line of text (used for the subject and the list).
create or replace function public.alert_line(n public.notifications) returns text
language sql stable security definer set search_path = public as $$
  select case n.kind
    when 'post' then case when p.kind = 'update' then 'New from the commish: ' || coalesce(p.title, n.body)
                          else coalesce(a.display_name, 'Someone') || ' posted: ' || coalesce(n.body, 'a new post') end
    when 'poll' then coalesce(a.display_name, 'Someone') || ' started a poll: ' || coalesce(n.body, '')
    when 'comment' then coalesce(a.display_name, 'Someone') || ' commented on your ' || case when n.poll_id is not null then 'poll' else 'post' end || ': “' || coalesce(n.body, '') || '”'
    when 'reply' then coalesce(a.display_name, 'Someone') || ' replied to your comment: “' || coalesce(n.body, '') || '”'
    else coalesce(a.display_name, 'The commish') || ': ' || coalesce(n.body, '')
  end
  from (select 1) x
  left join public.members a on a.key = n.actor
  left join public.posts p on p.id = n.post_id
$$;

-- Which setting a kind of notice follows.
create or replace function public.alert_setting(kind text) returns text
language sql immutable as $$
  select case kind when 'post' then 'posts' when 'poll' then 'polls' when 'comment' then 'mycm' else kind end
$$;

-- The email itself.
create or replace function public.alert_html(intro text, items text, digest boolean) returns text
language sql immutable as $$
  select '<!doctype html><html><body style="margin:0;padding:0;background:#e4e4e4">'
  || '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#e4e4e4"><tr><td align="center" style="padding:24px 12px">'
  || '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:22px;overflow:hidden;font-family:Arial,Helvetica,sans-serif;color:#2d2d2d">'
  || '<tr><td style="background:#2d2d2d;padding:18px 24px;font:900 20px/1 Arial Black,Arial,Helvetica,sans-serif;letter-spacing:1px;color:#8aebc1">440 &amp; FRIENDS</td></tr>'
  || '<tr><td style="padding:22px 24px 6px;font-size:15px;line-height:1.5;color:#6f6f6c">' || intro || '</td></tr>'
  || '<tr><td style="padding:6px 24px 8px">' || items || '</td></tr>'
  || '<tr><td style="padding:14px 24px 26px"><a href="' || public.site_url() || '/updates/" style="display:inline-block;background:#2d2d2d;color:#ffffff;text-decoration:none;border-radius:999px;padding:13px 22px;font:700 14px/1 Arial,Helvetica,sans-serif;letter-spacing:.5px">OPEN UPDATES</a></td></tr>'
  || '<tr><td style="padding:16px 24px;background:#f3f3f2;font-size:12px;line-height:1.5;color:#808285">'
  || case when digest then 'Your once-a-day roundup. ' else '' end
  || 'You get these because you''re in 440 &amp; Friends. <a href="' || public.site_url() || '/settings/" style="color:#2d2d2d">Change what you get emailed</a>.</td></tr>'
  || '</table></td></tr></table></body></html>'
$$;

create or replace function public.alert_item(n public.notifications) returns text
language sql stable security definer set search_path = public as $$
  select '<a href="' || public.site_url() || '/updates/#' || case when n.post_id is not null then 'post-' || n.post_id else 'poll-' || n.poll_id end
    || '" style="display:block;text-decoration:none;color:#2d2d2d;border-bottom:2px solid #e4e4e4;padding:13px 0;font-size:16px;line-height:1.45">'
    || public.html_esc(public.alert_line(n))
    || '<br><span style="font-size:12px;color:#808285">' || to_char(n.created_at at time zone 'America/New_York', 'Mon FMDD, FMHH12:MI AM') || '</span></a>'
$$;

-- Send everything waiting. digest=false: members on "right away"; true: the
-- once-a-day roundup. Returns how many emails went out.
create or replace function public.email_alerts(digest boolean default false) returns int
language plpgsql security definer set search_path = public as $$
declare
  api text; m record; cnt int; items text; plain text; subj text; first text; sent int := 0;
begin
  select decrypted_secret into api from vault.decrypted_secrets where name = 'resend_api_key' limit 1;
  if api is null then return 0; end if;
  for m in
    select mb.key, mb.email, s.notify from public.members mb join public.member_settings s on s.member_key = mb.key
     where mb.active and mb.email is not null and not s.pause_email
       and s.email_mode = case when digest then 'daily' else 'now' end
  loop
    select count(*), string_agg(public.alert_item(n), '' order by n.created_at desc),
           string_agg('- ' || public.alert_line(n) || E'\n  ' || public.site_url() || '/updates/#' || case when n.post_id is not null then 'post-' || n.post_id else 'poll-' || n.poll_id end, E'\n' order by n.created_at desc),
           (array_agg(public.alert_line(n) order by n.created_at desc))[1]
      into cnt, items, plain, first
      from public.notifications n
     where n.member_key = m.key and n.emailed_at is null and n.read_at is null
       and n.created_at > now() - interval '36 hours'
       and coalesce((m.notify -> public.alert_setting(n.kind) ->> 'email')::boolean, true);
    -- everything waiting for this member counts as handled, emailed or not
    update public.notifications set emailed_at = now() where member_key = m.key and emailed_at is null;
    continue when cnt = 0;
    subj := case when digest then 'Today on 440 & Friends: ' || cnt || ' new'
                 when cnt = 1 then left(first, 120)
                 else cnt || ' new on 440 & Friends' end;
    perform net.http_post(
      url := 'https://api.resend.com/emails',
      headers := jsonb_build_object('Authorization', 'Bearer ' || api, 'Content-Type', 'application/json'),
      body := jsonb_build_object(
        'from', '440 & Friends <no-reply@440andfriends.com>',
        'to', jsonb_build_array(m.email),
        'subject', subj,
        'html', public.alert_html(case when digest then 'Here''s what happened in the league today.' when cnt = 1 then 'Something new for you on the site.' else cnt || ' new things for you on the site.' end, items, digest),
        'text', plain || E'\n\nChange what you get emailed: ' || public.site_url() || '/settings/'));
    sent := sent + 1;
  end loop;
  return sent;
end $$;

-- A test email to one member, from the SQL Editor: select public.email_test('schilling');
create or replace function public.email_test(who text) returns text
language plpgsql security definer set search_path = public as $$
declare api text; addr text; rid bigint;
begin
  select decrypted_secret into api from vault.decrypted_secrets where name = 'resend_api_key' limit 1;
  if api is null then return 'No key yet: add resend_api_key in Project Settings > Vault.'; end if;
  select email into addr from public.members where key = who;
  if addr is null then return 'No email on file for ' || who || '.'; end if;
  select net.http_post(
    url := 'https://api.resend.com/emails',
    headers := jsonb_build_object('Authorization', 'Bearer ' || api, 'Content-Type', 'application/json'),
    body := jsonb_build_object('from', '440 & Friends <no-reply@440andfriends.com>', 'to', jsonb_build_array(addr),
      'subject', 'Test: email alerts are working',
      'html', public.alert_html('If you can read this, email alerts are set up.', '<p style="font-size:16px;margin:8px 0">Nothing else to do. 🏈</p>', false),
      'text', 'If you can read this, email alerts are set up.')) into rid;
  return 'Sent to ' || who || '. Check the inbox (and spam) in a minute.';
end $$;

-- Only the timer (and you, in the SQL Editor) can run these.
revoke execute on function public.email_alerts(boolean), public.email_test(text),
  public.alert_line(public.notifications), public.alert_item(public.notifications) from public, anon, authenticated;

-- The timers: right away = every 5 minutes; the daily roundup at 8 AM Eastern (13:00 UTC).
select cron.unschedule(jobid) from cron.job where jobname in ('440-email-now', '440-email-daily');
select cron.schedule('440-email-now', '*/5 * * * *', 'select public.email_alerts(false)');
select cron.schedule('440-email-daily', '0 13 * * *', 'select public.email_alerts(true)');
