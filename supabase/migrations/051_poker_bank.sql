-- 051: the running bank. The commish is the banker: guys Venmo him up front and tap Add (poker_add; he ticks it
-- off when it lands, poker_add_ok). Sitting down and rebuys take the buy-in out of your bank; standing up puts your
-- stack back. Winnings stay in the bank for the next game. He pays banks out (poker_payout) at the end of the season
-- or when someone asks: a guy taps Cash out (poker_ask), the banker gets a bell notice with the amount to send, and
-- his payout closes the request. The site never moves money; it keeps the books.
--   bank = adds - payouts - buy-ins + cash-outs   (poker_buyins rows with bank = true)

create table if not exists public.poker_bank (
  id         bigint generated always as identity primary key,
  member_key text not null references public.members(key),
  kind       text not null check (kind in ('add', 'payout', 'ask')),     -- ask = a cash-out request (no money moves)
  amt        int  not null check (amt > 0),
  at         timestamptz not null default now(),
  by_key     text,
  ok         boolean not null default false,     -- add: the banker has the money; payout: always true
  ok_at      timestamptz
);
create index if not exists poker_bank_who on public.poker_bank (member_key);
alter table public.poker_bank enable row level security;
revoke all on public.poker_bank from public, anon, authenticated;

-- play from before the bank doesn't count toward anyone's bank; a guy sitting right now keeps his stack:
-- it goes in as an add + buy-in, so standing up lands it in his bank
alter table public.poker_buyins add column if not exists bank boolean not null default true;
do $$ begin
  if not exists (select 1 from public.poker_bank) then
    update public.poker_buyins set bank = false;
    insert into public.poker_bank (member_key, kind, amt, by_key, ok, ok_at)
      select member_key, 'add', sum(stack), 'start', true, now() from public.poker_seats where stack > 0 group by member_key;
    insert into public.poker_buyins (table_id, member_key, kind, amt)
      select table_id, member_key, 'buy', stack from public.poker_seats where stack > 0;
  end if;
end $$;

create or replace function public.poker_bal(k text) returns int
language sql stable security definer set search_path = public as $$
  select (coalesce((select sum(case kind when 'add' then amt else -amt end) from public.poker_bank where member_key = k and kind <> 'ask'), 0)
        + coalesce((select sum(case kind when 'cash' then amt else -amt end) from public.poker_buyins where member_key = k and bank), 0))::int
$$;

create or replace function public.poker_usd(c bigint) returns text language sql immutable as $$
  select '$' || case when c % 100 = 0 then to_char(c / 100, 'FM999,990') else to_char(c / 100.0, 'FM999,990.00') end
$$;

-- every buy-in (sit, rebuy, set-up) comes out of the bank: not enough = no seat
create or replace function public.poker_buy_check() returns trigger
language plpgsql security definer set search_path = public as $$
declare b int;
begin
  if new.kind = 'buy' and new.bank then
    perform pg_advisory_xact_lock(hashtext('poker-bank-' || new.member_key));
    b := public.poker_bal(new.member_key);
    if b < new.amt then
      raise exception 'Your bank has %. Add money to play (the buy-in is %).', public.poker_usd(b), public.poker_usd(new.amt);
    end if;
  end if;
  return new;
end $$;
drop trigger if exists poker_buy_check on public.poker_buyins;
create trigger poker_buy_check before insert on public.poker_buyins for each row execute function public.poker_buy_check();

-- Add money: a member adds to his own bank (after he Venmos the banker); the commish can add for anyone (counts as received).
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
  update public.poker_tables set ver = ver + 1;
end $$;

-- The banker ticks an add off when the Venmo lands (or un-ticks it).
create or replace function public.poker_add_ok(mid bigint, on_off boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_commish() then raise exception 'Only the banker can do that.'; end if;
  update public.poker_bank set ok = coalesce(on_off, true), ok_at = case when coalesce(on_off, true) then now() end
    where id = mid and kind = 'add';
  update public.poker_tables set ver = ver + 1;
end $$;

-- Take back an add (your own before the banker ticks it; the banker any) or a payout (banker). Not if it's been played.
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
  update public.poker_tables set ver = ver + 1;
end $$;

-- The banker pays someone out (Venmo, outside the site): comes off his bank.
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
  update public.poker_tables set ver = ver + 1;
end $$;

create or replace function public.poker_load(tid bigint) returns jsonb
language sql stable security definer set search_path = public as $$
  with me as (select public.my_key() k),
  t as (select * from public.poker_tables where id = tid),
  h as (select hh.* from public.poker_hands hh, t where hh.id = t.hand_id)
  select case when (select k from me) is null then null else jsonb_build_object(
    'now', now(), 'me', (select k from me),
    'table', (select jsonb_build_object('id', id, 'name', name, 'sb', sb, 'bb', bb, 'buy_in', buy_in, 'seats', seats,
                'turn_s', turn_s, 'game', game, 'felt', felt, 'back', back, 'ver', ver,
                'mix_i', mix_i, 'mix_left', mix_left, 'next_at', next_at, 'next_by', next_by) from t),
    'seats', (select coalesce(jsonb_agg(jsonb_build_object('seat', seat, 'key', member_key, 'stack', stack,
                'away', away, 'leaving', leaving) order by seat), '[]'::jsonb) from public.poker_seats where table_id = tid),
    'hand', (select jsonb_build_object('id', h.id, 'n', h.n, 'game', h.game, 'street', h.street, 'button', h.button, 'sb', h.sb_seat, 'bb', h.bb_seat,
                'cur_bet', h.cur_bet, 'min_raise', h.min_raise, 'to_act', h.to_act, 'deadline', h.deadline, 'result', h.result,
                'board', case when h.game = 'draw' then '[]'::jsonb else to_jsonb(h.board[1 : h.shown]) end,
                'pot', (select coalesce(sum(total), 0) from public.poker_players where hand_id = h.id),
                'players', (select jsonb_agg(jsonb_build_object('seat', p.seat, 'key', p.member_key, 'bet', p.bet, 'total', p.total,
                   'folded', p.folded, 'all_in', p.all_in, 'last', p.last, 'won', p.won,
                   'cards', case when p.member_key = (select k from me)
                                   or (h.street = 'done' and (h.result ->> 'showdown')::boolean and not p.folded) then to_jsonb(p.hole) end,
                   'hand', case when h.street = 'done' and (h.result ->> 'showdown')::boolean and not p.folded
                                then public.poker_hand_name(public.poker_best(h.game, p.hole, h.board))
                                when p.member_key = (select k from me) and (h.game = 'draw' or h.shown >= 3)
                                then public.poker_hand_name(public.poker_best(h.game, p.hole, h.board[1 : h.shown])) end
                 ) order by p.seat) from public.poker_players p where p.hand_id = h.id))
              from h),
    'night', (select coalesce(max(public.poker_night(at)), public.poker_night(now())) from public.poker_buyins where table_id = tid),
    'money', (select coalesce(jsonb_agg(jsonb_build_object('key', k, 'night', night, 'in', bought, 'out', cashed + coalesce(
                 case when night = public.poker_night(now()) then (select stack from public.poker_seats where table_id = tid and member_key = k) end, 0))
                 order by night desc, k), '[]'::jsonb)
              from (select member_key k, public.poker_night(at) night,
                      coalesce(sum(amt) filter (where kind = 'buy'), 0) bought, coalesce(sum(amt) filter (where kind = 'cash'), 0) cashed
                    from public.poker_buyins where table_id = tid group by 1, 2) m),
    -- the bank: every member with money in it (bal = in the bank now, table = at the table now)
    'bank', (select coalesce(jsonb_agg(jsonb_build_object('key', k, 'bal', public.poker_bal(k),
                'table', coalesce((select sum(stack) from public.poker_seats where member_key = k), 0),
                'added', (select coalesce(sum(amt), 0) from public.poker_bank where member_key = k and kind = 'add'),
                'waiting', (select coalesce(sum(amt), 0) from public.poker_bank where member_key = k and kind = 'add' and not ok),
                'paid', (select coalesce(sum(amt), 0) from public.poker_bank where member_key = k and kind = 'payout'),
                'ask', (select max(at) from public.poker_bank where member_key = k and kind = 'ask' and not ok)) order by k), '[]'::jsonb)
              from (select distinct member_key k from public.poker_bank
                    union select member_key from public.poker_buyins where bank) ks),
    -- adds + payouts: the commish sees them all (to tick off), everyone else his own
    'moves', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'key', member_key, 'kind', kind, 'amt', amt, 'at', at, 'ok', ok, 'by', by_key)
                order by at desc), '[]'::jsonb)
              from (select * from public.poker_bank where public.is_commish() or member_key = (select k from me) order by at desc limit 300) b),
    'stats', (select coalesce(jsonb_agg(jsonb_build_object('key', member_key, 'hands', hands, 'won', won, 'net', net, 'best', best_pot)
                order by net desc), '[]'::jsonb) from public.poker_stats where hands > 0)
  ) end
$$;


-- Cash out: a guy asks the banker for his bank (on / off). The banker gets a bell notice (no email) with the amount.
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
  update public.poker_tables set ver = ver + 1;
end $$;

revoke execute on function public.poker_bal(text), public.poker_buy_check() from public, anon, authenticated;
revoke execute on function public.poker_add(int, text), public.poker_add_ok(bigint, boolean), public.poker_undo(bigint),
  public.poker_payout(text, int), public.poker_ask(boolean) from public, anon;
grant execute on function public.poker_add(int, text), public.poker_add_ok(bigint, boolean), public.poker_undo(bigint),
  public.poker_payout(text, int), public.poker_ask(boolean) to authenticated;
