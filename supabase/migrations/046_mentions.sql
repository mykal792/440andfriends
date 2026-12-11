-- 046: @mentions. Typing @Name in a comment (Updates posts + polls, podcast comments, Draft Weekend house
-- comments) puts a bell notice (kind 'mention') in that member's bell. Email for mentions is OFF until the
-- member turns it on in Settings > Alerts (notify.mention.email).
-- A name matches a member's key or league name, any case, spaces/punctuation ignored (@coyne, @COYNE, @Panty).
-- notifications.link = the site path the notice opens ('/podcast/?talk=1#ep-<id>'), so any page can send one.
-- Run after 045 (or 044 if 045 isn't in yet: the Draft Weekend hook is added whenever this runs after it).
-- Running it again is harmless.

alter table public.notifications add column if not exists link text;

-- who a piece of text mentions (never the writer)
create or replace function public.mentioned(body text, actor text) returns setof text
language sql stable security definer set search_path = public as $$
  select distinct m.key
    from public.members m,
         lateral (select lower(x[1]) w from regexp_matches(
           regexp_replace(regexp_replace(coalesce(body, ''), '<[^>]*>', ' ', 'g'), '&nbsp;|&#160;', ' ', 'g'),
           '(?:^|[^A-Za-z0-9_@])@([A-Za-z][A-Za-z0-9_]*)', 'g') x) t
   where m.active and m.key <> coalesce(actor, '')
     and (lower(m.key) = t.w or lower(regexp_replace(m.display_name, '[^A-Za-z0-9_]', '', 'g')) = t.w)
$$;

-- a short plain-text snippet of a comment for the bell / email
create or replace function public.snippet(body text) returns text
language sql immutable as $$
  select left(regexp_replace(btrim(replace(replace(replace(replace(replace(
    regexp_replace(coalesce(body, ''), '<[^>]*>', ' ', 'g'), '&nbsp;', ' '), '&amp;', '&'), '&lt;', '<'), '&gt;', '>'), '&quot;', '"')), '\s+', ' ', 'g'), 140)
$$;

-- bell everyone a text mentions; returns who got one. skip = people already getting a notice for this.
create or replace function public.notify_mentions(body text, actor text, link text,
  post_id uuid default null, poll_id uuid default null, skip text[] default '{}') returns text[]
language plpgsql security definer set search_path = public as $$
declare who text[];
begin
  select coalesce(array_agg(k), '{}') into who from public.mentioned(body, actor) k where not (k = any (skip));
  if array_length(who, 1) > 0 then
    insert into public.notifications (member_key, kind, actor, post_id, poll_id, body, link)
    select k, 'mention', actor, post_id, poll_id, public.snippet(body), link from unnest(who) k;
  end if;
  return who;
end $$;
revoke all on function public.notify_mentions(text, text, text, uuid, uuid, text[]) from public, anon, authenticated;
revoke all on function public.mentioned(text, text) from public, anon, authenticated;

-- Updates comments: a mention is the more specific notice, so someone mentioned doesn't ALSO get
-- "commented on your post" / "replied to you" for the same comment (one bell, not two).
create or replace function public.notify_new_comment() returns trigger
language plpgsql security definer set search_path = public as $$
declare owner text; replied text; snip text; tagged text[];
begin
  snip := public.snippet(new.body_html);
  tagged := public.notify_mentions(new.body_html, new.author,
    '/updates/#' || case when new.post_id is not null then 'post-' || new.post_id else 'poll-' || new.poll_id end,
    new.post_id, new.poll_id);
  if new.post_id is not null then select author into owner from public.posts where id = new.post_id;
  else select author into owner from public.polls where id = new.poll_id; end if;
  if new.parent_id is not null then
    select author into replied from public.comments where id = new.parent_id;
    if replied is not null and replied <> new.author and not (replied = any (tagged)) then
      insert into public.notifications (member_key, kind, actor, post_id, poll_id, body)
      values (replied, 'reply', new.author, new.post_id, new.poll_id, snip);
    end if;
  end if;
  if owner is not null and owner <> new.author and owner is distinct from replied and not (owner = any (tagged)) then
    insert into public.notifications (member_key, kind, actor, post_id, poll_id, body)
    values (owner, 'comment', new.author, new.post_id, new.poll_id, snip);
  end if;
  return new;
end $$;

-- Podcast comments
create or replace function public.podcast_comment_mentions() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.notify_mentions(new.body, new.author, '/podcast/?talk=1#ep-' || new.episode_id);
  return new;
end $$;
drop trigger if exists podcast_comment_mentions on public.podcast_comments;
create trigger podcast_comment_mentions after insert on public.podcast_comments
  for each row execute function public.podcast_comment_mentions();

-- Draft Weekend house comments (045). Hooked only if that table is there when this runs.
create or replace function public.trip_comment_mentions() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.notify_mentions(new.body, new.member_key, '/draft/weekend/#house-' || new.house_id);
  return new;
end $$;
do $$ begin
  if to_regclass('public.trip_house_comments') is not null then
    execute 'drop trigger if exists trip_comment_mentions on public.trip_house_comments';
    execute 'create trigger trip_comment_mentions after insert on public.trip_house_comments for each row execute function public.trip_comment_mentions()';
  end if;
end $$;

-- ---------------------------------------------------------------- email
-- where a mention happened, as " in a comment on a poll" etc.
create or replace function public.mention_place(n public.notifications) returns text
language sql immutable as $$
  select case when n.link like '/podcast/%' then ' on the podcast'
              when n.link like '/draft/weekend/%' then ' on Draft Weekend'
              when n.poll_id is not null then ' on a poll'
              when n.post_id is not null then ' on a post'
              else '' end
$$;

-- the line (subject / plain text)
create or replace function public.alert_line(n public.notifications) returns text
language sql stable security definer set search_path = public as $$
  select case n.kind
    when 'post' then case when p.kind = 'update' then 'New from the commish: ' || coalesce(p.title, n.body)
                          else coalesce(a.display_name, 'Someone') || ' posted: ' || coalesce(n.body, 'a new post') end
    when 'poll' then coalesce(a.display_name, 'Someone') || ' started a poll: ' || coalesce(n.body, '')
    when 'comment' then coalesce(a.display_name, 'Someone') || ' commented on your ' || case when n.poll_id is not null then 'poll' else 'post' end || ': “' || coalesce(n.body, '') || '”'
    when 'reply' then coalesce(a.display_name, 'Someone') || ' replied to your comment: “' || coalesce(n.body, '') || '”'
    when 'mention' then coalesce(a.display_name, 'Someone') || ' mentioned you' || public.mention_place(n) || ': “' || coalesce(n.body, '') || '”'
    else coalesce(a.display_name, 'The commish') || ': ' || coalesce(n.body, '')
  end
  from (select 1) x
  left join public.members a on a.key = n.actor
  left join public.posts p on p.id = n.post_id
$$;

-- the page a notice opens
create or replace function public.alert_link(n public.notifications) returns text
language sql immutable as $$
  select public.site_url() || coalesce(n.link, '/updates/#' || case when n.post_id is not null then 'post-' || n.post_id else 'poll-' || n.poll_id end)
$$;

-- the card (013's look; mentions added, links from alert_link)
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
                              else who end) || '</div>'
    || '<div style="font:700 16px/1.4 Arial,Helvetica,sans-serif;color:#333333;margin-top:4px">'
    || public.html_esc(case when k in ('comment', 'reply', 'mention') then '“' || public.alert_text(n.body) || '”'
                            when k = 'update' then coalesce(title, n.body) else public.alert_text(n.body) end) || '</div>'
    || '<div style="font:12px/1.4 Arial,Helvetica,sans-serif;color:#6f6f6c;margin-top:5px">'
    || to_char(n.created_at at time zone 'America/New_York', 'Dy FMHH12:MI AM')
    || ' &nbsp;·&nbsp; <span style="color:#333333;font-weight:700">'
    || case k when 'poll' then 'Vote now' when 'update' then 'Read it' when 'post' then 'Open it' else 'Reply' end || ' &rsaquo;</span></div>'
    || '</td></tr></table></a>'
  from x
$$;

-- the sender (010's), with mentions: emailed only when the member switched it on (default off)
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
           string_agg('- ' || public.alert_line(n) || E'\n  ' || public.alert_link(n), E'\n' order by n.created_at desc),
           (array_agg(public.alert_line(n) order by n.created_at desc))[1],
           (array_agg(public.alert_kind(n) order by n.created_at desc))[1]
      into cnt, items, plain, first, k1
      from public.notifications n
     where n.member_key = m.key and n.emailed_at is null and n.read_at is null
       and n.created_at > now() - interval '36 hours'
       and coalesce((m.notify -> public.alert_setting(n.kind) ->> 'email')::boolean, n.kind <> 'mention');
    update public.notifications set emailed_at = now() where member_key = m.key and emailed_at is null;
    continue when cnt = 0;
    subj := case when digest then 'Today on 440 & Friends: ' || cnt || ' new'
                 when cnt = 1 then left(first, 120)
                 else cnt || ' new on 440 & Friends' end;
    head := case when digest then 'Your daily roundup'
                 when cnt > 1 then cnt || ' new for you'
                 else case k1 when 'update' then 'New update' when 'poll' then 'New poll' when 'comment' then 'New comment'
                              when 'reply' then 'New reply' when 'mention' then 'You got mentioned' else 'New post' end end;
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

revoke execute on function public.email_alerts(boolean), public.alert_line(public.notifications),
  public.alert_item(public.notifications), public.alert_link(public.notifications),
  public.mention_place(public.notifications) from public, anon, authenticated;
