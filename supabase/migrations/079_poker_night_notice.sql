-- One time (owner, Dec 2026): the poker night already on the site was set before the bell notice (076) and the
-- email (077) existed, so send both for it now. The email goes through the usual 5-minute sender.
-- Skips Dean, whoever set it, anyone who already answered, and anyone who already has a notice for that night.
do $$
declare t record; lnk text := '/poker/?live&rsvp'; made int := 0; again int := 0; n int;
begin
  for t in select id, next_at, next_by from public.poker_tables where next_at > now() and next_by is not null loop
    -- a night set in the few minutes between 076 and 077: the bell went out, the email was marked as done with it
    update public.notifications x set emailed_at = null
     where x.kind = 'poker' and x.link = lnk and x.body like 'set a poker night%' and x.emailed_at = x.created_at and x.read_at is null;
    get diagnostics n = row_count; again := again + n;
    insert into public.notifications (member_key, actor, kind, body, link)
      select m.key, t.next_by, 'poker', 'set a poker night: '
             || to_char(t.next_at at time zone 'America/New_York', 'Dy, Mon FMDD "at" FMHH12:MI AM') || ' ET. Are you in?', lnk
        from public.members m
       where m.active and m.key <> 'dean' and m.key <> t.next_by
         and not exists (select 1 from public.notifications x where x.member_key = m.key and x.kind = 'poker' and x.link = lnk)
         and not exists (select 1 from public.poker_rsvps r where r.table_id = t.id and r.night = t.next_at and r.member_key = m.key);
    get diagnostics n = row_count; made := made + n;
  end loop;
  -- nothing to send = stop here, so a green run means it went out
  if made + again = 0 then raise exception 'No poker notice sent: no upcoming night, or everyone already has it.'; end if;
end $$;
