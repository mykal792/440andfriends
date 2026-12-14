-- Fix (Dec 2026): Supabase refuses an UPDATE with no WHERE when it comes through the website ("UPDATE requires a WHERE clause").
-- The bank calls (add, got it, undo, pay out, cash out) bumped every table's ver with a bare UPDATE; same functions, with a WHERE.

create or replace function public.poker_add(cents int, who text default null) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); k text := coalesce(nullif(who, ''), public.my_key());
begin
  if me is null then raise exception 'Log in first.'; end if;
  if k <> me and not public.is_commish() then raise exception 'Only the banker can add for someone else.'; end if;
  if not exists (select 1 from public.members where key = k) then raise exception 'Who?'; end if;
  if cents is null or cents < 100 or cents > 100000 then raise exception 'Add $1 to $1,000 at a time.'; end if;
  insert into public.poker_bank (member_key, kind, amt, by_key, ok, ok_at)
    values (k, 'add', cents, me, public.is_commish(), case when public.is_commish() then now() end);
  update public.poker_tables set ver = ver + 1 where id is not null;
end $$;

create or replace function public.poker_add_ok(mid bigint, on_off boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_commish() then raise exception 'Only the banker can do that.'; end if;
  update public.poker_bank set ok = coalesce(on_off, true), ok_at = case when coalesce(on_off, true) then now() end
    where id = mid and kind = 'add';
  update public.poker_tables set ver = ver + 1 where id is not null;
end $$;

create or replace function public.poker_undo(mid bigint) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); r public.poker_bank;
begin
  select * into r from public.poker_bank where id = mid;
  if r.id is null then return; end if;
  perform pg_advisory_xact_lock(hashtext('poker-bank-' || r.member_key));
  if not public.is_commish() and (r.member_key <> me or r.kind <> 'add' or r.ok) then
    raise exception 'Ask the banker to change that.';
  end if;
  if r.kind = 'add' and public.poker_bal(r.member_key) < r.amt then
    raise exception 'That money''s already at the table.';
  end if;
  delete from public.poker_bank where id = mid;
  update public.poker_tables set ver = ver + 1 where id is not null;
end $$;

create or replace function public.poker_payout(who text, cents int) returns void
language plpgsql security definer set search_path = public as $$
declare b int;
begin
  if not public.is_commish() then raise exception 'Only the banker can pay out.'; end if;
  perform pg_advisory_xact_lock(hashtext('poker-bank-' || who));
  b := public.poker_bal(who);
  if cents is null or cents <= 0 then raise exception 'Pick an amount.'; end if;
  if cents > b then raise exception 'Their bank only has %.', public.poker_usd(b); end if;
  insert into public.poker_bank (member_key, kind, amt, by_key, ok, ok_at) values (who, 'payout', cents, public.my_key(), true, now());
  update public.poker_bank set ok = true, ok_at = now() where member_key = who and kind = 'ask' and not ok;     -- his request is done
  if who <> public.my_key() then
    insert into public.notifications (member_key, kind, actor, body, link, emailed_at)
      values (who, 'poker', public.my_key(), 'paid you ' || public.poker_usd(cents) || ' from your poker bank.', '/poker/#bank', now());
  end if;
  update public.poker_tables set ver = ver + 1 where id is not null;
end $$;

create or replace function public.poker_ask(on_off boolean) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); b int;
begin
  if me is null then raise exception 'Log in first.'; end if;
  if not coalesce(on_off, true) then
    delete from public.poker_bank where member_key = me and kind = 'ask' and not ok;
  else
    b := public.poker_bal(me);
    if b <= 0 then raise exception 'Your bank is empty.'; end if;
    if not exists (select 1 from public.poker_bank where member_key = me and kind = 'ask' and not ok) then
      insert into public.poker_bank (member_key, kind, amt, by_key) values (me, 'ask', b, me);
      insert into public.notifications (member_key, kind, actor, body, link, emailed_at)
        select m.key, 'poker', me, 'wants to cash out of poker. Venmo him ' || public.poker_usd(b) || '.', '/poker/#bank', now()
        from public.members m where m.is_commish and m.active and m.key <> me;
    end if;
  end if;
  update public.poker_tables set ver = ver + 1 where id is not null;
end $$;
