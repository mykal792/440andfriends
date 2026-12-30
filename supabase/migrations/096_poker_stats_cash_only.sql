-- 096: poker stats count cash games only (owner, Dec 2026: "only when it's an actual match for money").
-- A Friendly table's hands no longer add to poker_stats. Practice never did (its own tables, 095).
-- Same poker_finish as 092 and poker_count_hand as 093, plus one check each. The stats already there stay as they are.

create or replace function public.poker_finish(hid bigint) returns void
language plpgsql security definer set search_path = public as $$
declare
  h public.poker_hands; t public.poker_tables;
  top int; second int; topseat int; lv int; prev int := 0; amt int; best bigint; nw int; share int; rem int;
  pot int; paid int := 0; lastw int[]; live int; showdown boolean; w record; i int;
begin
  select * into h from public.poker_hands where id = hid for update;
  select * into t from public.poker_tables where id = h.table_id;

  -- a bet nobody matched goes back
  select total, seat into top, topseat from public.poker_players where hand_id = hid order by total desc limit 1;
  select coalesce(max(total), 0) into second from public.poker_players where hand_id = hid and seat <> topseat;
  if top > second then
    update public.poker_players set total = total - (top - second), bet = greatest(0, bet - (top - second)) where hand_id = hid and seat = topseat;
    update public.poker_seats set stack = stack + (top - second) where table_id = t.id and seat = topseat;
  end if;

  select coalesce(sum(total), 0), count(*) filter (where not folded) into pot, live from public.poker_players where hand_id = hid;
  showdown := live > 1;

  if not showdown then
    update public.poker_players set won = pot where hand_id = hid and not folded;
  else
    -- side pots: one per all-in level, each to the best hand that put in that much
    for lv in select distinct total from public.poker_players where hand_id = hid and not folded and total > 0 order by total loop
      select coalesce(sum(least(total, lv) - least(total, prev)), 0) into amt from public.poker_players where hand_id = hid;
      select max(public.poker_best(h.game, hole, h.board)) into best from public.poker_players where hand_id = hid and not folded and total >= lv;
      lastw := array(select seat from public.poker_players where hand_id = hid and not folded and total >= lv
                       and public.poker_best(h.game, hole, h.board) = best order by public.poker_after(seat, h.button, t.seats));
      nw := cardinality(lastw); share := amt / nw; rem := amt % nw;
      for i in 1 .. nw loop
        update public.poker_players set won = won + share + case when i <= rem then 1 else 0 end where hand_id = hid and seat = lastw[i];
      end loop;
      paid := paid + amt; prev := lv;
    end loop;
    if pot > paid and lastw is not null then   -- folded money above the last level
      update public.poker_players set won = won + (pot - paid) where hand_id = hid and seat = lastw[1];
    end if;
  end if;

  update public.poker_seats s set stack = s.stack + p.won from public.poker_players p
    where p.hand_id = hid and s.table_id = t.id and s.seat = p.seat and p.won > 0;

  if not t.fun then   -- cash games only (owner)
  insert into public.poker_stats (member_key, hands, won, net, best_pot)
    select member_key, 1, (won > 0)::int, won - total, case when won > total then won else 0 end from public.poker_players where hand_id = hid
  on conflict (member_key) do update set hands = poker_stats.hands + 1, won = poker_stats.won + excluded.won,
    net = poker_stats.net + excluded.net, best_pot = greatest(poker_stats.best_pot, excluded.best_pot), updated_at = now();
  end if;

  update public.poker_hands set street = 'done', to_act = null, ended_at = now(),
    deadline = now() + case when showdown then interval '10 seconds' else interval '5 seconds' end,
    shown = case when showdown and h.game <> 'draw' then 5 else shown end,
    result = jsonb_build_object('pot', pot, 'showdown', showdown, 'winners', (
      select coalesce(jsonb_agg(jsonb_build_object('seat', seat, 'key', member_key, 'amt', won,
               'hand', case when showdown then public.poker_hand_name(public.poker_best(h.game, hole, h.board)) end) order by won desc), '[]'::jsonb)
      from public.poker_players where hand_id = hid and won > 0))
    where id = hid;

  insert into public.poker_buyins (table_id, member_key, kind, amt)
    select t.id, member_key, 'cash', stack from public.poker_seats where table_id = t.id and leaving;
  delete from public.poker_seats where table_id = t.id and leaving;
end $$;

create or replace function public.poker_count_hand() returns trigger
language plpgsql security definer set search_path = public as $$
declare sd boolean; top bigint;
begin
  if new.street <> 'done' or old.street = 'done' or new.result is null or coalesce((new.result ->> 'closed')::boolean, false) then
    return new;
  end if;
  if exists (select 1 from public.poker_tables where id = new.table_id and fun) then return new; end if;   -- cash games only (owner)
  sd := coalesce((new.result ->> 'showdown')::boolean, false);
  if sd then
    select max(public.poker_best(new.game, hole, new.board)) into top from public.poker_players where hand_id = new.id and not folded;
  end if;
  insert into public.poker_stats as s (member_key, tracked, vpip, pfr, sd, sd_won, best_hand, folded_win)
    select p.member_key, 1, p.vpip::int, p.pfr::int,
           (sd and not p.folded)::int,
           (sd and not p.folded and p.won > 0)::int,
           case when sd and not p.folded then public.poker_best(new.game, p.hole, new.board) else 0 end,
           (sd and p.folded and public.poker_best(new.game, p.hole, new.board) > top)::int
      from public.poker_players p where p.hand_id = new.id
  on conflict (member_key) do update set
    tracked = s.tracked + 1, vpip = s.vpip + excluded.vpip, pfr = s.pfr + excluded.pfr,
    sd = s.sd + excluded.sd, sd_won = s.sd_won + excluded.sd_won,
    best_hand = greatest(s.best_hand, excluded.best_hand), folded_win = s.folded_win + excluded.folded_win, updated_at = now();
  return new;
end $$;
