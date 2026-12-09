-- 028: "Ask the Constitution" (Claude answers questions about the rules; Edge Function
-- supabase/functions/ask-constitution). Every question is logged here so each member gets a daily
-- allowance (cost control). Members read only their own questions; the commish reads all.
-- The Anthropic API key lives ONLY in Supabase secrets (ANTHROPIC_API_KEY), never in this repo.
-- Run after 027. Running it again is harmless.

create table if not exists public.ai_questions (
  id         bigint generated always as identity primary key,
  member_key text not null references public.members(key),
  feature    text not null default 'constitution',
  question   text not null check (char_length(question) between 2 and 400),
  answer     text,
  created_at timestamptz not null default now()
);
create index if not exists ai_questions_member_day on public.ai_questions (member_key, created_at desc);
alter table public.ai_questions enable row level security;
revoke all on public.ai_questions from public, anon, authenticated;
grant select on public.ai_questions to authenticated;
drop policy if exists "own questions" on public.ai_questions;
create policy "own questions" on public.ai_questions for select to authenticated
  using (member_key = public.my_key() or public.is_commish());

-- The daily allowance: a league setting ('ai-daily-limit', a number) or 20 by default.
-- ai_ask(q) logs the question and returns its id, or raises 'daily limit' once a member has used it up.
create or replace function public.ai_ask(q text, feat text default 'constitution') returns bigint
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); lim int; used int; new_id bigint;
begin
  if me is null then raise exception 'members only'; end if;
  select coalesce((select (value #>> '{}')::int from public.league_settings where key = 'ai-daily-limit'), 20) into lim;
  select count(*) into used from public.ai_questions
    where member_key = me and created_at > now() - interval '1 day';
  if used >= lim then raise exception 'daily limit'; end if;
  insert into public.ai_questions (member_key, feature, question) values (me, feat, left(btrim(q), 400)) returning id into new_id;
  return new_id;
end $$;
revoke all on function public.ai_ask(text, text) from public, anon;
grant execute on function public.ai_ask(text, text) to authenticated;

-- the function saves the answer on the member's own row
create or replace function public.ai_answered(qid bigint, a text) returns void
language sql security definer set search_path = public as $$
  update public.ai_questions set answer = left(a, 4000) where id = qid and member_key = public.my_key();
$$;
revoke all on function public.ai_answered(bigint, text) from public, anon;
grant execute on function public.ai_answered(bigint, text) to authenticated;
