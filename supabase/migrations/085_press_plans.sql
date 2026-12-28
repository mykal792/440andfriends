-- 085: Claude suggests who's up for the week's press conference and writes the questions. On Tuesday Claude drops one plan here with the
-- inbox key (066): up to three members, a one-line reason and a set of questions for each; `pair` = a two-man week (the title game),
-- the first two go together. The commish gets one bell notice, picks one man or two in Setup (/podium/?setup), changes whatever he likes and sends it from there (press_invite, 083), or asks Claude for
-- changes (status 'changes'; the redo lands on the same row). Nothing here ever reaches a member. Claude's key can write plans,
-- read the ones sent back, and see who has had a turn. Run after 084. Running it again is harmless.

create table if not exists public.press_plans (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  season     int not null,
  week       int not null,                                -- the week just played, which the questions are about
  picks      jsonb not null,                              -- [{ key, why, topic, questions: [{ by, intro, mood, text }] }], best first
  reply      text,                                        -- Claude's note
  status     text not null default 'review' check (status in ('review', 'changes', 'sent')),
  notes      text,                                        -- what the commish wants changed
  version    int not null default 1,
  read_at    timestamptz,
  pair       boolean not null default false,
  sent       jsonb not null default '[]',                 -- [{ to, topic, questions }] as he sent them, one per man, for Claude to learn from
  sent_at    timestamptz,
  learned_at timestamptz,
  unique (season, week)
);
alter table public.press_plans enable row level security;
revoke all on public.press_plans from anon, authenticated;
grant select, update (status, notes, read_at, sent, sent_at, updated_at), delete on public.press_plans to authenticated;
drop policy if exists "commish reads press plans" on public.press_plans;
create policy "commish reads press plans" on public.press_plans for select to authenticated using (public.is_commish());
drop policy if exists "commish edits press plans" on public.press_plans;
create policy "commish edits press plans" on public.press_plans for update to authenticated using (public.is_commish()) with check (public.is_commish());
drop policy if exists "commish deletes press plans" on public.press_plans;
create policy "commish deletes press plans" on public.press_plans for delete to authenticated using (public.is_commish());

-- Claude drops the week's plan. The same season + week again = the redo. Once something was sent the plan stays as it
-- is, unless he asks for more (a second man).
create or replace function public.bot_press_put(k text, p_season int, p_week int, p_picks jsonb, p_reply text default null, p_pair boolean default false) returns bigint
language plpgsql security definer set search_path = public as $$
declare d public.press_plans; p jsonb; q jsonb; it bigint;
begin
  if not public.inbox_bot_ok(k) then raise exception 'Bad key.'; end if;
  if jsonb_typeof(p_picks) is distinct from 'array' or jsonb_array_length(p_picks) not between 1 and 3 then raise exception 'One to three picks.'; end if;
  if p_pair and jsonb_array_length(p_picks) < 2 then raise exception 'A two-man week needs two picks.'; end if;
  if octet_length(p_picks::text) > 30000 then raise exception 'That plan is too long.'; end if;
  for p in select * from jsonb_array_elements(p_picks) loop
    if not exists (select 1 from public.members where key = p->>'key' and active) then raise exception 'No such member: %', p->>'key'; end if;
    if length(coalesce(p->>'why', '')) not between 1 and 240 or length(coalesce(p->>'topic', '')) not between 1 and 80 then raise exception 'Each pick needs a short reason and a topic.'; end if;
    if jsonb_typeof(p->'questions') is distinct from 'array' or jsonb_array_length(p->'questions') not between 1 and 8 then raise exception 'One to eight questions each.'; end if;
    for q in select * from jsonb_array_elements(p->'questions') loop
      if length(coalesce(q->>'text', '')) not between 1 and 320 then raise exception 'A question is empty or over 320 characters.'; end if;
    end loop;
  end loop;
  select * into d from public.press_plans where season = p_season and week = p_week for update;
  if d.status = 'sent' then raise exception 'This week''s questions were already sent.'; end if;
  insert into public.press_plans (season, week, picks, reply, pair) values (p_season, p_week, p_picks, left(p_reply, 1000), coalesce(p_pair, false))
    on conflict (season, week) do update set picks = excluded.picks, reply = excluded.reply, pair = excluded.pair, status = 'review', version = press_plans.version + 1,
      read_at = null, updated_at = now()
    returning id into it;
  delete from public.notifications where kind = 'inbox' and link = '/podium/?setup' and read_at is null;
  insert into public.notifications (member_key, kind, body, link, emailed_at)
    select m.key, 'inbox', case when d.id is null then 'Who''s up in the Press Room? Claude''s picks and their questions are ready.' else 'The press questions are back with your changes.' end,
      '/podium/?setup', now() from public.members m where m.is_commish and m.active;
  return it;
end $$;

-- what Claude needs before it writes: plans sent back or sent out and not learned from yet, and everyone's turns so far
create or replace function public.bot_press(k text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.inbox_bot_ok(k) then raise exception 'Bad key.'; end if;
  return jsonb_build_object(
    'waiting', coalesce((select jsonb_agg(to_jsonb(p) - 'read_at' - 'learned_at' order by p.updated_at) from public.press_plans p
      where p.status = 'changes' or (p.sent_at is not null and (p.learned_at is null or p.learned_at < p.sent_at) and p.sent_at > now() - interval '21 days')), '[]'::jsonb),
    'plans', coalesce((select jsonb_agg(jsonb_build_object('season', p.season, 'week', p.week, 'status', p.status, 'keys', (select jsonb_agg(x->>'key') from jsonb_array_elements(p.picks) x)) order by p.id desc)
      from public.press_plans p), '[]'::jsonb),
    'turns', coalesce((select jsonb_agg(t order by t.at desc) from (
      select member_key, topic, 'answered' as did, posted_at as at from public.press_conferences
      union all select member_key, topic, case when due < (now() at time zone 'America/New_York')::date then 'never answered' else 'waiting on him' end, sent_at from public.press_invites where status = 'open') t), '[]'::jsonb));
end $$;

create or replace function public.bot_press_done(k text, p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.inbox_bot_ok(k) then raise exception 'Bad key.'; end if;
  update public.press_plans set learned_at = now() where id = p_id and sent_at is not null;
end $$;

revoke execute on function public.bot_press_put(text, int, int, jsonb, text, boolean), public.bot_press(text), public.bot_press_done(text, bigint) from public;
grant execute on function public.bot_press_put(text, int, int, jsonb, text, boolean), public.bot_press(text), public.bot_press_done(text, bigint) to anon, authenticated;
