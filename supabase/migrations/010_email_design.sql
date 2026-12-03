-- 010: email alerts in the league's look (charcoal, panel gray, mint, Rotundo).
-- Email apps can't show SVG, so faces and the logo are PNG copies in 440-data
-- docs/email/ (avatars/<key>.png; _league.png when nobody's behind a notice).
-- Run after 009. Running it again is harmless.

-- what kind of thing a notice is about ('update' = the commish's weekly update)
create or replace function public.alert_kind(n public.notifications) returns text
language sql stable security definer set search_path = public as $$
  select case when n.kind = 'post' and p.kind = 'update' then 'update' else n.kind end
  from (select 1) x left join public.posts p on p.id = n.post_id
$$;

-- stored comment snippets are cut from HTML; undo the common entities before escaping
create or replace function public.alert_text(t text) returns text
language sql immutable as $$
  select replace(replace(replace(replace(replace(coalesce(t, ''), '&nbsp;', ' '), '&#39;', ''''), '&quot;', '"'), '&lt;', '<'), '&amp;', '&')
$$;

-- one notice as a card: face (or the black-and-mint week circle), who did what, the thing itself
create or replace function public.alert_item(n public.notifications) returns text
language sql stable security definer set search_path = public as $$
  with x as (
    select public.alert_kind(n) k, upper(coalesce(a.display_name, 'The league')) who, p.week, p.title,
      public.site_url() || '/updates/#' || case when n.post_id is not null then 'post-' || n.post_id else 'poll-' || n.poll_id end link
    from (select 1) z left join public.members a on a.key = n.actor left join public.posts p on p.id = n.post_id
  )
  select '<a href="' || link || '" style="display:block;text-decoration:none;color:#2d2d2d;margin:0 0 10px">'
    || '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f3f2;border-radius:18px"><tr>'
    || '<td width="62" valign="top" style="padding:14px 0 14px 14px;width:48px">'
    || case when k = 'update' and week is not null then
         '<table role="presentation" cellpadding="0" cellspacing="0"><tr><td width="48" height="48" align="center" valign="middle" style="width:48px;height:48px;border-radius:24px;background:#2d2d2d;text-align:center">'
         || '<div style="font:400 8px/1 ''Rotundo 440'',''Arial Black'',Arial,sans-serif;letter-spacing:1px;color:#8aebc1">WEEK</div>'
         || '<div style="font:400 19px/1 ''Rotundo 440'',''Arial Black'',Arial,sans-serif;color:#8aebc1;margin-top:2px">' || week || '</div></td></tr></table>'
       else '<img src="https://mykal792.github.io/440-data/email/avatars/' || coalesce(n.actor, '_league') || '.png" width="48" height="48" alt="" style="display:block;width:48px;height:48px;border-radius:24px;border:0">' end
    || '</td><td valign="top" style="padding:15px 16px 14px 12px">'
    || '<div style="font:400 11px/1.3 ''Rotundo 440'',''Arial Black'',Arial,sans-serif;letter-spacing:1px;text-transform:uppercase;color:#808285">'
    || public.html_esc(case k when 'update' then 'New from the commish'
                              when 'post' then who || ' posted'
                              when 'poll' then who || ' started a poll'
                              when 'comment' then who || ' commented on your ' || case when n.poll_id is not null then 'poll' else 'post' end
                              when 'reply' then who || ' replied to you'
                              else who end) || '</div>'
    || '<div style="font:700 16px/1.4 Arial,Helvetica,sans-serif;color:#2d2d2d;margin-top:4px">'
    || public.html_esc(case when k in ('comment', 'reply') then '“' || public.alert_text(n.body) || '”'
                            when k = 'update' then coalesce(title, n.body) else public.alert_text(n.body) end) || '</div>'
    || '<div style="font:12px/1.4 Arial,Helvetica,sans-serif;color:#808285;margin-top:5px">'
    || to_char(n.created_at at time zone 'America/New_York', 'Dy FMHH12:MI AM')
    || ' &nbsp;·&nbsp; <span style="color:#1f9e6a;font-weight:700">'
    || case k when 'poll' then 'Vote now' when 'update' then 'Read it' when 'post' then 'Open it' else 'Reply' end || ' &rsaquo;</span></div>'
    || '</td></tr></table></a>'
  from x
$$;

-- the whole email around the cards
drop function if exists public.alert_html(text, text, boolean);
create function public.alert_html(head text, sub text, items text, digest boolean) returns text
language sql stable as $$
  select '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
  || '<meta name="color-scheme" content="light only"><style>@font-face{font-family:''Rotundo 440'';src:url(' || public.site_url() || '/fonts/rotundo.otf) format(''opentype'')}</style></head>'
  || '<body style="margin:0;padding:0;background:#e4e4e4">'
  || '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#e4e4e4"><tr><td align="center" style="padding:24px 12px">'
  || '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:26px;overflow:hidden;font-family:Arial,Helvetica,sans-serif;color:#2d2d2d">'
  -- charcoal band with the league logo
  || '<tr><td align="center" style="background:#2d2d2d;padding:26px 24px 24px"><a href="' || public.site_url() || '/" style="text-decoration:none">'
  || '<img src="https://mykal792.github.io/440-data/email/440-logo-white.png" width="220" alt="440 &amp; FRIENDS" style="display:block;width:220px;max-width:100%;height:auto;border:0;color:#ffffff;font:400 20px Arial Black,Arial,sans-serif"></a></td></tr>'
  -- headline
  || '<tr><td align="center" style="padding:28px 24px 4px;font:400 28px/1.1 ''Rotundo 440'',''Arial Black'',Arial,sans-serif;letter-spacing:1px;text-transform:uppercase;color:#2d2d2d">' || public.html_esc(head) || '</td></tr>'
  || case when coalesce(sub, '') <> '' then '<tr><td align="center" style="padding:6px 24px 0;font:15px/1.5 Arial,Helvetica,sans-serif;color:#6f6f6c">' || public.html_esc(sub) || '</td></tr>' else '' end
  -- the cards
  || '<tr><td style="padding:20px 18px 6px">' || items || '</td></tr>'
  -- button
  || '<tr><td align="center" style="padding:10px 24px 30px"><a href="' || public.site_url() || '/updates/" style="display:inline-block;background:#2d2d2d;color:#ffffff;text-decoration:none;border-radius:999px;padding:15px 28px;font:400 14px/1 ''Rotundo 440'',''Arial Black'',Arial,sans-serif;letter-spacing:1.5px">OPEN UPDATES</a></td></tr>'
  -- footer
  || '<tr><td align="center" style="background:#2d2d2d;padding:18px 24px 20px;font:12px/1.6 Arial,Helvetica,sans-serif;color:#b8b8b6">'
  || case when digest then 'Your once-a-day roundup from 440 &amp; Friends.<br>' else 'You get these because you''re in 440 &amp; Friends.<br>' end
  || '<a href="' || public.site_url() || '/settings/" style="color:#8aebc1;text-decoration:underline">Change what you get emailed</a></td></tr>'
  || '</table></td></tr></table></body></html>'
$$;

-- the sender, now with a headline per email
create or replace function public.email_alerts(digest boolean default false) returns int
language plpgsql security definer set search_path = public as $$
declare
  api text; m record; cnt int; items text; plain text; subj text; first text; k1 text; head text; sub text; sent int := 0;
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
           (array_agg(public.alert_line(n) order by n.created_at desc))[1],
           (array_agg(public.alert_kind(n) order by n.created_at desc))[1]
      into cnt, items, plain, first, k1
      from public.notifications n
     where n.member_key = m.key and n.emailed_at is null and n.read_at is null
       and n.created_at > now() - interval '36 hours'
       and coalesce((m.notify -> public.alert_setting(n.kind) ->> 'email')::boolean, true);
    update public.notifications set emailed_at = now() where member_key = m.key and emailed_at is null;
    continue when cnt = 0;
    subj := case when digest then 'Today on 440 & Friends: ' || cnt || ' new'
                 when cnt = 1 then left(first, 120)
                 else cnt || ' new on 440 & Friends' end;
    head := case when digest then 'Your daily roundup'
                 when cnt > 1 then cnt || ' new for you'
                 else case k1 when 'update' then 'New update' when 'poll' then 'New poll' when 'comment' then 'New comment' when 'reply' then 'New reply' else 'New post' end end;
    sub := case when digest then cnt || ' new since yesterday.' when cnt > 1 then 'Here''s what you missed on the site.' else '' end;
    perform net.http_post(
      url := 'https://api.resend.com/emails',
      headers := jsonb_build_object('Authorization', 'Bearer ' || api, 'Content-Type', 'application/json'),
      body := jsonb_build_object(
        'from', '440 & Friends <no-reply@440andfriends.com>',
        'to', jsonb_build_array(m.email),
        'subject', subj,
        'html', public.alert_html(head, sub, items, digest),
        'text', plain || E'\n\nChange what you get emailed: ' || public.site_url() || '/settings/'));
    sent := sent + 1;
  end loop;
  return sent;
end $$;

-- A test email showing someone's 3 latest notices in the new look (whether or
-- not they were already emailed). From the SQL Editor: select public.email_test('schilling');
create or replace function public.email_test(who text) returns text
language plpgsql security definer set search_path = public as $$
declare api text; addr text; items text; cnt int;
begin
  select decrypted_secret into api from vault.decrypted_secrets where name = 'resend_api_key' limit 1;
  if api is null then return 'No key yet: add resend_api_key in Integrations > Vault.'; end if;
  select email into addr from public.members where key = who;
  if addr is null then return 'No email on file for ' || who || '.'; end if;
  select count(*), string_agg(public.alert_item(n), '' order by n.created_at desc) into cnt, items
    from (select * from public.notifications where member_key = who order by created_at desc limit 3) n;
  perform net.http_post(
    url := 'https://api.resend.com/emails',
    headers := jsonb_build_object('Authorization', 'Bearer ' || api, 'Content-Type', 'application/json'),
    body := jsonb_build_object('from', '440 & Friends <no-reply@440andfriends.com>', 'to', jsonb_build_array(addr),
      'subject', 'Test: the new email look',
      'html', public.alert_html('Test email', case when cnt > 0 then 'Your ' || cnt || ' latest notices, in the new look.' else 'Email alerts are set up.' end,
                                coalesce(items, ''), false),
      'text', 'Test email from 440 & Friends.'));
  return 'Sent to ' || who || '. Check the inbox (and spam) in a minute.';
end $$;

revoke execute on function public.email_alerts(boolean), public.email_test(text),
  public.alert_line(public.notifications), public.alert_item(public.notifications),
  public.alert_kind(public.notifications) from public, anon, authenticated;
