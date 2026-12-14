-- 055 (owner, Dec 2026): play for fun, and a clean slate for test money.
--  * A table can be set to FOR FUN (poker_fun, set-up + Table settings, only while nobody's sitting): buy-ins and cash-outs there
--    never touch anyone's bank and stay off The money board (poker_buyins.fun). Real money is the default.
--  * The commish can reset a member's bank to nothing (poker_reset): every add, payout and cash-out request of his is deleted
--    and his past buy-ins stop counting toward his bank. Only while he isn't sitting. Meant for test money.

alter table public.poker_tables add column if not exists fun boolean not null default false;
alter table public.poker_buyins add column if not exists fun boolean not null default false;

-- runs before poker_buy_check (triggers go in name order): a for-fun table's money skips the bank
create or replace function public.poker_fun_mark() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.poker_tables where id = new.table_id and fun) then new.fun := true; new.bank := false; end if;
  return new;
end $$;
drop trigger if exists poker_0_fun on public.poker_buyins;
create trigger poker_0_fun before insert on public.poker_buyins for each row execute function public.poker_fun_mark();

create or replace function public.poker_fun(tid bigint, on_off boolean) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); t public.poker_tables;
begin
  select * into t from public.poker_tables where id = tid for update;
  if me is null or t.id is null then raise exception 'Log in first.'; end if;
  if exists (select 1 from public.poker_seats where table_id = tid) and t.fun is distinct from coalesce(on_off, false) then
    raise exception 'Everyone has to stand up before the table switches between real money and for fun.';
  end if;
  update public.poker_tables set fun = coalesce(on_off, false) where id = tid;
  perform public.poker_bump(tid);
end $$;

create or replace function public.poker_reset(who text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_commish() then raise exception 'Only the banker can reset a bank.'; end if;
  if exists (select 1 from public.poker_seats where member_key = who) then raise exception 'He has to stand up first.'; end if;
  perform pg_advisory_xact_lock(hashtext('poker-bank-' || who));
  delete from public.poker_bank where member_key = who;
  update public.poker_buyins set bank = false where member_key = who and bank;
  update public.poker_tables set ver = ver + 1 where id is not null;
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
                'mix_i', mix_i, 'mix_left', mix_left, 'next_at', next_at, 'next_by', next_by, 'fun', fun) from t),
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
    'night', (select coalesce(max(public.poker_night(at)), public.poker_night(now())) from public.poker_buyins where table_id = tid and not fun),
    'money', (select coalesce(jsonb_agg(jsonb_build_object('key', k, 'night', night, 'in', bought, 'out', cashed + coalesce(
                 case when night = public.poker_night(now()) then (select stack from public.poker_seats where table_id = tid and member_key = k) end, 0))
                 order by night desc, k), '[]'::jsonb)
              from (select member_key k, public.poker_night(at) night,
                      coalesce(sum(amt) filter (where kind = 'buy'), 0) bought, coalesce(sum(amt) filter (where kind = 'cash'), 0) cashed
                    from public.poker_buyins where table_id = tid and not fun group by 1, 2) m),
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

revoke execute on function public.poker_fun_mark() from public, anon, authenticated;
revoke execute on function public.poker_fun(bigint, boolean), public.poker_reset(text) from public, anon;
grant execute on function public.poker_fun(bigint, boolean), public.poker_reset(text) to authenticated;
