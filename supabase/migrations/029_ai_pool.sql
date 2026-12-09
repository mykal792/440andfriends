-- 029: Football Gods questions come from ONE league pool per month instead of 20 a day each (owner, Dec 2026).
-- Every question from the home bar and the Constitution box counts. The pool resets on the 1st (Eastern time).
-- Size: league setting 'ai-monthly-pool' (a number, default 600; the commish sets it in Settings > Commissioner).
-- No daily cap by default; a commish-set 'ai-daily-limit' still works as an emergency brake.
-- Run after 028. Running it again is harmless.

create or replace function public.ai_month_start() returns timestamptz
language sql stable as $$ select (date_trunc('month', now() at time zone 'America/New_York')) at time zone 'America/New_York' $$;

-- the pool as the site shows it: { used, pool, resets } (+ by member for the commish)
create or replace function public.ai_pool() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare pool int; used int; m timestamptz := public.ai_month_start(); out jsonb;
begin
  if public.my_key() is null then raise exception 'members only'; end if;
  select coalesce((select (value #>> '{}')::int from public.league_settings where key = 'ai-monthly-pool'), 600) into pool;
  select count(*) into used from public.ai_questions where created_at >= m;
  out := jsonb_build_object('used', used, 'pool', pool,
    'resets', to_char((m at time zone 'America/New_York') + interval '1 month', 'YYYY-MM-DD'));
  if public.is_commish() then
    out := out || jsonb_build_object('by', coalesce((select jsonb_object_agg(member_key, n) from
      (select member_key, count(*) n from public.ai_questions where created_at >= m group by member_key) t), '{}'::jsonb));
  end if;
  return out;
end $$;
revoke all on function public.ai_pool() from public, anon;
grant execute on function public.ai_pool() to authenticated;

-- ai_ask(q) logs the question and returns its id, or raises 'monthly pool' when the league's pool is used up
create or replace function public.ai_ask(q text, feat text default 'constitution') returns bigint
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); pool int; used int; lim int; mine int; new_id bigint;
begin
  if me is null then raise exception 'members only'; end if;
  perform pg_advisory_xact_lock(hashtext('ai-pool'));
  select coalesce((select (value #>> '{}')::int from public.league_settings where key = 'ai-monthly-pool'), 600) into pool;
  select count(*) into used from public.ai_questions where created_at >= public.ai_month_start();
  if used >= pool then raise exception 'monthly pool'; end if;
  select (value #>> '{}')::int into lim from public.league_settings where key = 'ai-daily-limit';
  if lim is not null then
    select count(*) into mine from public.ai_questions where member_key = me and created_at > now() - interval '1 day';
    if mine >= lim then raise exception 'daily limit'; end if;
  end if;
  insert into public.ai_questions (member_key, feature, question) values (me, feat, left(btrim(q), 400)) returning id into new_id;
  return new_id;
end $$;
revoke all on function public.ai_ask(text, text) from public, anon;
grant execute on function public.ai_ask(text, text) to authenticated;
