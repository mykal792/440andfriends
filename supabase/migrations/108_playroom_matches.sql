-- 108: two kids playing each other from two houses (owner, Jan 2027: "for Izzy to be able to play Mark Scarpitti's kids"). Made for any game where two take turns:
-- Connect 4 now (game = 'connect-4'), tic-tac-toe and others later with nothing new in here. Run after 107 (playroom_kids).
-- A row starts as an ask (good for 2 minutes), turns live on a yes, and holds every move in order, so both screens draw the same board.
-- The game itself knows its rules (the page works out who won and says so with the last move); here: whose turn it is, and nothing can be taken back or sent twice.
-- Between the kids there are only the site's own little reactions, never typed words. Nothing rings a grown-up's bell. Running it again is harmless.
create table if not exists public.playroom_matches (
  id         bigint generated always as identity primary key,
  game       text not null check (game ~ '^[a-z0-9-]{2,30}$'),
  a          uuid not null references public.playroom_kids(id) on delete cascade,      -- asked
  b          uuid not null references public.playroom_kids(id) on delete cascade,
  a_look     text,                                                                     -- the piece each picked
  b_look     text,
  first      text not null default 'a' check (first in ('a', 'b')),
  moves      jsonb not null default '[]',
  status     text not null default 'ask' check (status in ('ask', 'no', 'live', 'done', 'off')),   -- no = said not now, off = somebody ended it
  winner     text check (winner in ('a', 'b', 'tie')),
  said       jsonb,                                                                    -- the last reaction: { by: 'a', what: 'fire', n: 3 }
  created_at timestamptz not null default now(),
  last_at    timestamptz not null default now(),
  check (a <> b)
);
create index if not exists playroom_matches_a on public.playroom_matches (a, last_at desc);
create index if not exists playroom_matches_b on public.playroom_matches (b, last_at desc);
alter table public.playroom_matches enable row level security;
revoke all on public.playroom_matches from public, anon, authenticated;
grant select on public.playroom_matches to authenticated;
drop policy if exists "members see kids' matches" on public.playroom_matches;
create policy "members see kids' matches" on public.playroom_matches for select to authenticated using (public.my_key() is not null);

-- is this kid on my log in?
create or replace function public.playroom_mine(kid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.playroom_kids k where k.id = kid and k.active and k.member_key = public.my_key()) $$;
-- the match, held for a change, if the kid is on my log in and in it; side = 'a' or 'b'
create or replace function public.playroom_get(mid bigint, kid uuid, out m public.playroom_matches, out side text) language plpgsql security definer set search_path = public as $$
begin
  if not public.playroom_mine(kid) then raise exception 'Log in first.'; end if;
  select * into m from public.playroom_matches x where x.id = mid and kid in (x.a, x.b) for update;
  if m.id is null then raise exception 'That''s not your game.'; end if;
  side := case when m.a = kid then 'a' else 'b' end;
end $$;

-- Ask a kid to play. If that kid just asked you the same thing, the game starts. The one who didn't go first last time goes first.
create or replace function public.playroom_ask(kid uuid, g text, opp uuid, look text default null) returns public.playroom_matches
language plpgsql security definer set search_path = public as $$
declare m public.playroom_matches; f text := 'a'; l public.playroom_matches;
begin
  if not public.playroom_mine(kid) then raise exception 'Log in first.'; end if;
  if opp is null or opp = kid or not exists (select 1 from public.playroom_kids where id = opp and active) then raise exception 'Pick somebody to play.'; end if;
  perform pg_advisory_xact_lock(hashtext('playroom'));
  delete from public.playroom_matches where (status in ('ask', 'no', 'off') and last_at < now() - interval '1 day') or (status = 'live' and last_at < now() - interval '14 days');
  select * into m from public.playroom_matches where game = g and a = opp and b = kid and status = 'ask' and created_at > now() - interval '2 minutes' order by id desc limit 1 for update;
  if m.id is not null then
    update public.playroom_matches set status = 'live', b_look = left(look, 30), last_at = now() where id = m.id returning * into m; return m;
  end if;
  update public.playroom_matches set status = 'off', last_at = now() where a = kid and status = 'ask';
  select * into l from public.playroom_matches where game = g and status = 'done' and ((a = kid and b = opp) or (a = opp and b = kid)) order by id desc limit 1;
  if l.id is not null and (case when l.first = 'a' then l.a else l.b end) = kid then f := 'b'; end if;
  insert into public.playroom_matches (game, a, b, a_look, first) values (g, kid, opp, left(look, 30), f) returning * into m;
  return m;
end $$;

create or replace function public.playroom_answer(mid bigint, kid uuid, yes boolean, look text default null) returns public.playroom_matches
language plpgsql security definer set search_path = public as $$
declare g record; m public.playroom_matches; side text;
begin
  select * into g from public.playroom_get(mid, kid); m := g.m; side := g.side;
  if side <> 'b' then raise exception 'That''s not your game.'; end if;
  if m.status <> 'ask' then return m; end if;
  if yes and m.created_at < now() - interval '3 minutes' then raise exception 'That one is too old. Ask again!'; end if;
  update public.playroom_matches set status = case when yes then 'live' else 'no' end, b_look = left(look, 30), last_at = now() where id = mid returning * into m;
  return m;
end $$;

-- Move number n (from 0). Sent twice = saved once. over = 'win' (the one moving just won) or 'tie'.
create or replace function public.playroom_move(mid bigint, kid uuid, n int, move jsonb, over text default null) returns public.playroom_matches
language plpgsql security definer set search_path = public as $$
declare g record; m public.playroom_matches; side text; k int;
begin
  select * into g from public.playroom_get(mid, kid); m := g.m; side := g.side; k := jsonb_array_length(m.moves);
  if n < k then return m; end if;
  if m.status <> 'live' then raise exception 'This game is over.'; end if;
  if n is null or n > k or move is null or length(move::text) > 200 or k >= 500 or (over is not null and over not in ('win', 'tie')) then raise exception 'That didn''t save. Try again.'; end if;
  if (case when k % 2 = 0 then m.first else case when m.first = 'a' then 'b' else 'a' end end) <> side then raise exception 'It''s not your turn yet.'; end if;
  update public.playroom_matches set moves = moves || jsonb_build_array(move), last_at = now(), status = case when over is null then 'live' else 'done' end,
    winner = case over when 'win' then side when 'tie' then 'tie' end where id = mid returning * into m;
  return m;
end $$;

create or replace function public.playroom_say(mid bigint, kid uuid, what text) returns void language plpgsql security definer set search_path = public as $$
declare g record; m public.playroom_matches; side text;
begin
  select * into g from public.playroom_get(mid, kid); m := g.m; side := g.side;
  if what is null or what !~ '^[a-z]{2,10}$' or m.status not in ('live', 'done') then raise exception 'That didn''t send.'; end if;
  update public.playroom_matches set said = jsonb_build_object('by', side, 'what', what, 'n', coalesce((said ->> 'n')::int, 0) + 1) where id = mid;
end $$;

-- take back an ask, or end a game nobody is going to finish
create or replace function public.playroom_end(mid bigint, kid uuid) returns void language plpgsql security definer set search_path = public as $$
declare g record; m public.playroom_matches; side text;
begin
  select * into g from public.playroom_get(mid, kid); m := g.m; side := g.side;
  update public.playroom_matches set status = 'off', last_at = now() where id = mid and status in ('ask', 'live');
end $$;

revoke execute on function public.playroom_mine(uuid), public.playroom_get(bigint, uuid) from public, anon, authenticated;
revoke execute on function public.playroom_ask(uuid, text, uuid, text), public.playroom_answer(bigint, uuid, boolean, text), public.playroom_move(bigint, uuid, int, jsonb, text), public.playroom_say(bigint, uuid, text), public.playroom_end(bigint, uuid) from public, anon;
grant execute on function public.playroom_ask(uuid, text, uuid, text), public.playroom_answer(bigint, uuid, boolean, text), public.playroom_move(bigint, uuid, int, jsonb, text), public.playroom_say(bigint, uuid, text), public.playroom_end(bigint, uuid) to authenticated;
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'playroom_matches') then alter publication supabase_realtime add table public.playroom_matches; end if;
end $$;
notify pgrst, 'reload schema';
