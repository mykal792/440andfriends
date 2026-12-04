-- 013: email alerts in the official league palette (charcoal #333333, official grays).
-- Same look as 010, colors only. Run after 010. Running it again is harmless.

create or replace function public.alert_item(n public.notifications) returns text
language sql stable security definer set search_path = public as $$
  with x as (
    select public.alert_kind(n) k, upper(coalesce(a.display_name, 'The league')) who, p.week, p.title,
      public.site_url() || '/updates/#' || case when n.post_id is not null then 'post-' || n.post_id else 'poll-' || n.poll_id end link
    from (select 1) z left join public.members a on a.key = n.actor left join public.posts p on p.id = n.post_id
  )
  select '<a href="' || link || '" style="display:block;text-decoration:none;color:#333333;margin:0 0 10px">'
    || '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f0f0ee;border-radius:18px"><tr>'
    || '<td width="62" valign="top" style="padding:14px 0 14px 14px;width:48px">'
    || case when k = 'update' and week is not null then
         '<table role="presentation" cellpadding="0" cellspacing="0"><tr><td width="48" height="48" align="center" valign="middle" style="width:48px;height:48px;border-radius:24px;background:#333333;text-align:center">'
         || '<div style="font:400 8px/1 ''Rotundo 440'',''Arial Black'',Arial,sans-serif;letter-spacing:1px;color:#8aebc1">WEEK</div>'
         || '<div style="font:400 19px/1 ''Rotundo 440'',''Arial Black'',Arial,sans-serif;color:#8aebc1;margin-top:2px">' || week || '</div></td></tr></table>'
       else '<img src="https://mykal792.github.io/440-data/email/avatars/' || coalesce(n.actor, '_league') || '.png" width="48" height="48" alt="" style="display:block;width:48px;height:48px;border-radius:24px;border:0">' end
    || '</td><td valign="top" style="padding:15px 16px 14px 12px">'
    || '<div style="font:400 11px/1.3 ''Rotundo 440'',''Arial Black'',Arial,sans-serif;letter-spacing:1px;text-transform:uppercase;color:#6f6f6c">'
    || public.html_esc(case k when 'update' then 'New from the commish'
                              when 'post' then who || ' posted'
                              when 'poll' then who || ' started a poll'
                              when 'comment' then who || ' commented on your ' || case when n.poll_id is not null then 'poll' else 'post' end
                              when 'reply' then who || ' replied to you'
                              else who end) || '</div>'
    || '<div style="font:700 16px/1.4 Arial,Helvetica,sans-serif;color:#333333;margin-top:4px">'
    || public.html_esc(case when k in ('comment', 'reply') then '“' || public.alert_text(n.body) || '”'
                            when k = 'update' then coalesce(title, n.body) else public.alert_text(n.body) end) || '</div>'
    || '<div style="font:12px/1.4 Arial,Helvetica,sans-serif;color:#6f6f6c;margin-top:5px">'
    || to_char(n.created_at at time zone 'America/New_York', 'Dy FMHH12:MI AM')
    || ' &nbsp;·&nbsp; <span style="color:#333333;font-weight:700">'
    || case k when 'poll' then 'Vote now' when 'update' then 'Read it' when 'post' then 'Open it' else 'Reply' end || ' &rsaquo;</span></div>'
    || '</td></tr></table></a>'
  from x
$$;

-- the whole email around the cards
create or replace function public.alert_html(head text, sub text, items text, digest boolean) returns text
language sql stable as $$
  select '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
  || '<meta name="color-scheme" content="light only"><style>@font-face{font-family:''Rotundo 440'';src:url(' || public.site_url() || '/fonts/rotundo.otf) format(''opentype'')}</style></head>'
  || '<body style="margin:0;padding:0;background:#e4e4e4">'
  || '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#e4e4e4"><tr><td align="center" style="padding:24px 12px">'
  || '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:26px;overflow:hidden;font-family:Arial,Helvetica,sans-serif;color:#333333">'
  -- charcoal band with the league logo
  || '<tr><td align="center" style="background:#333333;padding:26px 24px 24px"><a href="' || public.site_url() || '/" style="text-decoration:none">'
  || '<img src="https://mykal792.github.io/440-data/email/440-logo-white.png" width="220" alt="440 &amp; FRIENDS" style="display:block;width:220px;max-width:100%;height:auto;border:0;color:#ffffff;font:400 20px Arial Black,Arial,sans-serif"></a></td></tr>'
  -- headline
  || '<tr><td align="center" style="padding:28px 24px 4px;font:400 28px/1.1 ''Rotundo 440'',''Arial Black'',Arial,sans-serif;letter-spacing:1px;text-transform:uppercase;color:#333333">' || public.html_esc(head) || '</td></tr>'
  || case when coalesce(sub, '') <> '' then '<tr><td align="center" style="padding:6px 24px 0;font:15px/1.5 Arial,Helvetica,sans-serif;color:#6f6f6c">' || public.html_esc(sub) || '</td></tr>' else '' end
  -- the cards
  || '<tr><td style="padding:20px 18px 6px">' || items || '</td></tr>'
  -- button
  || '<tr><td align="center" style="padding:10px 24px 30px"><a href="' || public.site_url() || '/updates/" style="display:inline-block;background:#333333;color:#ffffff;text-decoration:none;border-radius:999px;padding:15px 28px;font:400 14px/1 ''Rotundo 440'',''Arial Black'',Arial,sans-serif;letter-spacing:1.5px">OPEN UPDATES</a></td></tr>'
  -- footer
  || '<tr><td align="center" style="background:#333333;padding:18px 24px 20px;font:12px/1.6 Arial,Helvetica,sans-serif;color:#bababa">'
  || case when digest then 'Your once-a-day roundup from 440 &amp; Friends.<br>' else 'You get these because you''re in 440 &amp; Friends.<br>' end
  || '<a href="' || public.site_url() || '/settings/" style="color:#8aebc1;text-decoration:underline">Change what you get emailed</a></td></tr>'
  || '</table></td></tr></table></body></html>'
$$;

-- the sender, now with a headline per email
