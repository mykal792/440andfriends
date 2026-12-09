-- 025: Rock Paper Scissors match chat. A running back-and-forth inside one match,
-- seen only by the two players (never by watchers of a public match, never after
-- by the league). A message can ride along with a throw (round = the round it was
-- thrown in; the throw itself stays hidden until it's answered, same as always).
--
--   * Messages only go in through rps_say(); read them straight from the table
--     (RLS: the two players) and live through Realtime.
--   * A message sent on its own gives the other player a bell notice (kind 'rps').
--     One sent with a throw is tacked onto that throw's notice instead, so a
--     throw + message is still one notice.
--   * rps_load() now also gives each of my matches 'chat' = {n, last, by} (count,
--     newest id, who wrote it) so the page can mark unread messages.
-- Run after 018. Running it again is harmless.

create table if not exists public.rps_messages (
  id         bigint generated always as identity primary key,
  match_id   bigint not null references public.rps_matches(id) on delete cascade,
  author     text not null references public.members(key),
  body       text not null check (char_length(btrim(body)) between 1 and 280),
  round      int,                                  -- sent with my throw in this round
  created_at timestamptz not null default now()
);
create index if not exists rps_messages_match on public.rps_messages (match_id, id);

alter table public.rps_messages enable row level security;
revoke all on public.rps_messages from public, anon, authenticated;
grant select on public.rps_messages to authenticated;

drop policy if exists "players read their chat" on public.rps_messages;
create policy "players read their chat" on public.rps_messages for select to authenticated
  using (exists (select 1 from public.rps_matches m where m.id = match_id and public.my_key() in (m.a, m.b)));

-- Say something in my match. with_throw: it went with the throw I just made
-- (call right after rps_throw / rps_challenge). Returns the new message id.
create or replace function public.rps_say(mid bigint, msg text, with_throw boolean default false) returns bigint
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); m public.rps_matches; opp text; rn int; nid bigint; msgid bigint; txt text := btrim(coalesce(msg, ''));
begin
  select * into m from public.rps_matches where id = mid;
  if m.id is null or me is null or me not in (m.a, m.b) then raise exception 'That''s not your match.'; end if;
  if txt = '' then raise exception 'Type something first.'; end if;
  if char_length(txt) > 280 then raise exception 'Keep it under 280 characters.'; end if;
  opp := case when me = m.a then m.b else m.a end;
  if (select count(*) from public.rps_messages where author = me and created_at > now() - interval '1 minute') >= 10 then
    raise exception 'Slow down a little.';
  end if;
  if with_throw then
    select n into rn from public.rps_rounds r where r.match_id = mid
      and ((me = m.a and r.ta is not null) or (me = m.b and r.tb is not null)) order by n desc limit 1;
  end if;
  insert into public.rps_messages (match_id, author, body, round) values (mid, me, txt, rn) returning id into msgid;
  if with_throw then
    select id into nid from public.notifications where member_key = opp and actor = me and kind = 'rps'
      and created_at > now() - interval '2 minutes' order by id desc limit 1;
    if nid is not null then
      update public.notifications set body = body || ' “' || left(txt, 140) || '”' where id = nid;
    end if;
  else
    perform public.rps_note(opp, me, 'said: “' || left(txt, 140) || '”');
  end if;
  return msgid;
end $$;

-- rps_load, plus the chat summary on my own matches
create or replace function public.rps_load() returns jsonb
language sql stable security definer set search_path = public as $$
  with me as (select public.my_key() k)
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', m.id, 'a', m.a, 'b', m.b, 'best', m.best_of, 'pub', m.is_public, 'label', m.label,
      'status', m.status, 'winner', m.winner, 'sa', m.sa, 'sb', m.sb,
      'created', m.created_at, 'last', m.last_at, 'ended', m.ended_at, 'nudged', m.nudged_at,
      'due', case when m.status = 'live' then case public.rps_due_side(m.id) when 'a' then m.a else m.b end end,
      'rounds', (select coalesce(jsonb_agg(jsonb_build_object('n', r.n, 'first', r.first,
                   'ta', case when r.ta is null then null when r.tb is not null or me.k = m.a then r.ta else 'x' end,
                   'tb', case when r.tb is null then null when r.ta is not null or me.k = m.b then r.tb else 'x' end) order by r.n), '[]'::jsonb)
                 from public.rps_rounds r where r.match_id = m.id),
      'chat', case when me.k in (m.a, m.b) then
                 (select jsonb_build_object('n', count(*), 'last', max(c.id),
                    'by', (select c2.author from public.rps_messages c2 where c2.match_id = m.id order by c2.id desc limit 1))
                  from public.rps_messages c where c.match_id = m.id) end
    ) order by m.last_at desc), '[]'::jsonb)
  from public.rps_matches m, me
  where me.k is not null and (m.is_public or m.status <> 'live' or me.k in (m.a, m.b))
$$;

revoke execute on function public.rps_say(bigint, text, boolean) from public, anon;
grant execute on function public.rps_say(bigint, text, boolean), public.rps_load() to authenticated;

do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'rps_messages') then
    alter publication supabase_realtime add table public.rps_messages;
  end if;
end $$;
