-- Poker night email: a new night emails the league (through the usual 5-minute sender, so whoever already saw
-- the bell notice gets none). A moved or called off night stays bell only. Safe to run twice.

-- "set a poker night: Fri, Jan 1 at 8:30 PM ET. Are you in?" -> "Fri, Jan 1 at 8:30 PM ET"
create or replace function public.poker_night_text(t text) returns text
language sql immutable as $$
  select regexp_replace(coalesce(t, ''), '^(set a poker night: |moved poker night to )|\. Are you in\?$', '', 'g')
$$;

-- 076's, with the email left on for a new night
create or replace function public.poker_schedule(tid bigint, at timestamptz) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); was timestamptz; lnk text := '/poker/?live&rsvp'; msg text; owed text[];
begin
  select next_at into was from public.poker_tables where id = tid for update;
  if me is null then raise exception 'Log in first.'; end if;
  if at is not null and (at < now() - interval '1 hour' or at > now() + interval '120 days') then
    raise exception 'Pick a time in the next few months.';
  end if;
  update public.poker_tables set next_at = at, next_by = case when at is null then null else me end where id = tid;
  if was is not null and was < now() then was := null; end if;      -- the last one already happened: this is a new night
  if at is distinct from was then
    -- moved before its email went out: whoever is still owed one gets it with the new time
    select array_agg(n.member_key) into owed from public.notifications n
     where n.kind = 'poker' and n.link = lnk and n.emailed_at is null and n.read_at is null;
    delete from public.notifications n where n.kind = 'poker' and n.link = lnk;
    msg := case when at is null then 'called off poker night.'
      else case when was is null then 'set a poker night: ' else 'moved poker night to ' end
        || to_char(at at time zone 'America/New_York', 'Dy, Mon FMDD "at" FMHH12:MI AM') || ' ET. Are you in?' end;
    insert into public.notifications (member_key, actor, kind, body, link, emailed_at)
      select m.key, me, 'poker', msg, lnk,
             case when at is not null and (was is null or m.key = any(owed)) then null else now() end from public.members m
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

-- 046's line, card and sender, with poker nights added
create or replace function public.alert_line(n public.notifications) returns text
language sql stable security definer set search_path = public as $$
  select case n.kind
    when 'post' then case when p.kind = 'update' then 'New from the commish: ' || coalesce(p.title, n.body)
                          else coalesce(a.display_name, 'Someone') || ' posted: ' || coalesce(n.body, 'a new post') end
    when 'poll' then coalesce(a.display_name, 'Someone') || ' started a poll: ' || coalesce(n.body, '')
    when 'comment' then coalesce(a.display_name, 'Someone') || ' commented on your ' || case when n.poll_id is not null then 'poll' else 'post' end || ': “' || coalesce(n.body, '') || '”'
    when 'reply' then coalesce(a.display_name, 'Someone') || ' replied to your comment: “' || coalesce(n.body, '') || '”'
    when 'mention' then coalesce(a.display_name, 'Someone') || ' mentioned you' || public.mention_place(n) || ': “' || coalesce(n.body, '') || '”'
    when 'poker' then coalesce(a.display_name, 'Someone') || ' ' || coalesce(n.body, '')
    else coalesce(a.display_name, 'The commish') || ': ' || coalesce(n.body, '')
  end
  from (select 1) x
  left join public.members a on a.key = n.actor
  left join public.posts p on p.id = n.post_id
$$;

create or replace function public.alert_item(n public.notifications) returns text
language sql stable security definer set search_path = public as $$
  with x as (
    select public.alert_kind(n) k, upper(coalesce(a.display_name, 'The league')) who, p.week, p.title, public.alert_link(n) link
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
                              when 'mention' then who || ' mentioned you' || upper(public.mention_place(n))
                              when 'poker' then who || case when n.body like 'moved%' then ' moved poker night' else ' set a poker night' end
                              else who end) || '</div>'
    || '<div style="font:700 16px/1.4 Arial,Helvetica,sans-serif;color:#333333;margin-top:4px">'
    || public.html_esc(case when k in ('comment', 'reply', 'mention') then '“' || public.alert_text(n.body) || '”'
                            when k = 'update' then coalesce(title, n.body)
                            when k = 'poker' then public.poker_night_text(n.body) else public.alert_text(n.body) end) || '</div>'
    || '<div style="font:12px/1.4 Arial,Helvetica,sans-serif;color:#6f6f6c;margin-top:5px">'
    || to_char(n.created_at at time zone 'America/New_York', 'Dy FMHH12:MI AM')
    || ' &nbsp;·&nbsp; <span style="color:#333333;font-weight:700">'
    || case k when 'poll' then 'Vote now' when 'update' then 'Read it' when 'post' then 'Open it' when 'poker' then 'Are you in?' else 'Reply' end || ' &rsaquo;</span></div>'
    || '</td></tr></table></a>'
  from x
$$;

create or replace function public.email_alerts(digest boolean default false) returns int
language plpgsql security definer set search_path = public as $$
declare
  api text; m record; cnt int; items text; plain text; subj text; first text; k1 text; head text; sub text; html text; sent int := 0;
begin
  select decrypted_secret into api from vault.decrypted_secrets where name = 'resend_api_key' limit 1;
  if api is null then return 0; end if;
  for m in
    select mb.key, mb.email, s.notify from public.members mb join public.member_settings s on s.member_key = mb.key
     where mb.active and mb.email is not null and not s.pause_email
       and s.email_mode = case when digest then 'daily' else 'now' end
  loop
    select count(*), string_agg(public.alert_item(n), '' order by n.created_at desc),
           string_agg('- ' || public.alert_line(n) || E'\n  ' || public.alert_link(n), E'\n' order by n.created_at desc),
           (array_agg(public.alert_line(n) order by n.created_at desc))[1],
           (array_agg(public.alert_kind(n) order by n.created_at desc))[1]
      into cnt, items, plain, first, k1
      from public.notifications n
     where n.member_key = m.key and n.emailed_at is null and n.read_at is null
       and n.created_at > now() - interval '36 hours'
       and coalesce((m.notify -> public.alert_setting(n.kind) ->> 'email')::boolean, n.kind <> 'mention')
       and (n.kind <> 'poker' or exists (select 1 from public.poker_tables t where t.next_at > now()   -- not once it's over, or he answered
         and not exists (select 1 from public.poker_rsvps r where r.table_id = t.id and r.night = t.next_at and r.member_key = m.key)));
    update public.notifications set emailed_at = now() where member_key = m.key and emailed_at is null;
    continue when cnt = 0;
    subj := case when digest then 'Today on 440 & Friends: ' || cnt || ' new'
                 when cnt = 1 then left(first, 120)
                 else cnt || ' new on 440 & Friends' end;
    head := case when digest then 'Your daily roundup'
                 when cnt > 1 then cnt || ' new for you'
                 else case k1 when 'update' then 'New update' when 'poll' then 'New poll' when 'comment' then 'New comment'
                              when 'reply' then 'New reply' when 'mention' then 'You got mentioned' when 'poker' then 'Poker night' else 'New post' end end;
    sub := case when digest then cnt || ' new since yesterday.' when cnt > 1 then 'Here''s what you missed on the site.' else '' end;
    html := public.alert_html(head, sub, items, digest);
    if cnt = 1 and k1 = 'poker' then   -- the big button answers instead of opening Updates
      html := replace(replace(html, '/updates/"', '/poker/?live&amp;rsvp"'), 'OPEN UPDATES', 'RSVP');
    end if;
    perform net.http_post(
      url := 'https://api.resend.com/emails',
      headers := jsonb_build_object('Authorization', 'Bearer ' || api, 'Content-Type', 'application/json'),
      body := jsonb_build_object(
        'from', '440 & Friends <no-reply@440andfriends.com>',
        'to', jsonb_build_array(m.email),
        'subject', subj,
        'html', html,
        'text', plain || E'\n\nChange what you get emailed: ' || public.site_url() || '/settings/'));
    sent := sent + 1;
  end loop;
  return sent;
end $$;

revoke execute on function public.email_alerts(boolean), public.alert_line(public.notifications),
  public.alert_item(public.notifications), public.poker_night_text(text) from public, anon, authenticated;
