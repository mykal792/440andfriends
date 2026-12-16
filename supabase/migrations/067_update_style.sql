-- How Claude learns the commish's style (owner, Dec 2026). Two things:
--   update_drafts.bot_html  Claude's own last version of each draft. After the commish publishes, Claude compares it with
--                           what he published (his word edits + notes) and writes what it learned into the style notes.
--   update_style            ONE row of plain-text style notes ("What Claude has learned" in the inbox). Claude reads it before
--                           every draft and adds to it; the commish can read, change or clear it in the inbox.
alter table public.update_drafts add column if not exists bot_html text;

create table if not exists public.update_style (
  id         int primary key default 1 check (id = 1),
  notes      text not null default '',
  updated_at timestamptz not null default now(),
  updated_by text                                     -- 'claude' or the commish's key
);
alter table public.update_style enable row level security;
revoke all on public.update_style from anon, authenticated;
grant select, insert, update (notes, updated_at, updated_by) on public.update_style to authenticated;
create policy "commish reads style" on public.update_style for select to authenticated using (public.is_commish());
create policy "commish writes style" on public.update_style for insert to authenticated with check (public.is_commish());
create policy "commish edits style" on public.update_style for update to authenticated using (public.is_commish()) with check (public.is_commish());

-- Claude's drop now keeps its own copy too
create or replace function public.bot_draft_put(k text, p_season int, p_week int, p_title text, p_html text, p_reply text default null) returns bigint
language plpgsql security definer set search_path = public as $$
declare d bigint;
begin
  if not public.inbox_bot_ok(k) then raise exception 'Bad key.'; end if;
  if coalesce(btrim(p_title), '') = '' or coalesce(p_html, '') = '' then raise exception 'Title and page are needed.'; end if;
  if octet_length(p_html) > 3000000 then raise exception 'That page is too big.'; end if;
  select id into d from public.update_drafts
    where season = p_season and week is not distinct from p_week and status <> 'published' order by id desc limit 1;
  if d is null then
    insert into public.update_drafts (season, week, title, html, bot_html, reply) values (p_season, p_week, p_title, p_html, p_html, p_reply) returning id into d;
    perform public.inbox_ring('Your ' || p_title || ' is ready to read.');
  else
    update public.update_drafts set title = p_title, html = p_html, bot_html = p_html, reply = p_reply, status = 'review', version = version + 1,
      read_at = null, updated_at = now() where id = d;
    perform public.inbox_ring('Your ' || p_title || ' is back with your changes.');
  end if;
  return d;
end $$;

drop function if exists public.bot_drafts(text);
create function public.bot_drafts(k text) returns table (id bigint, season int, week int, title text, status text,
  notes text, html text, bot_html text, version int, post_id uuid, updated_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.inbox_bot_ok(k) then raise exception 'Bad key.'; end if;
  return query select d.id, d.season, d.week, d.title, d.status, d.notes, d.html, d.bot_html, d.version, d.post_id, d.updated_at
    from public.update_drafts d
    where d.status = 'changes' or (d.status = 'published' and d.wix_url is null and d.published_at > now() - interval '14 days')
    order by d.updated_at;
end $$;
revoke execute on function public.bot_drafts(text) from public;
grant execute on function public.bot_drafts(text) to anon, authenticated;

create or replace function public.bot_style(k text) returns text
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.inbox_bot_ok(k) then raise exception 'Bad key.'; end if;
  return coalesce((select notes from public.update_style where id = 1), '');
end $$;
revoke execute on function public.bot_style(text) from public;
grant execute on function public.bot_style(text) to anon, authenticated;

create or replace function public.bot_style_set(k text, p_notes text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.inbox_bot_ok(k) then raise exception 'Bad key.'; end if;
  if octet_length(coalesce(p_notes, '')) > 60000 then raise exception 'Style notes are too long. Tighten them up.'; end if;
  insert into public.update_style (id, notes, updated_at, updated_by) values (1, coalesce(p_notes, ''), now(), 'claude')
    on conflict (id) do update set notes = excluded.notes, updated_at = now(), updated_by = 'claude';
end $$;
revoke execute on function public.bot_style_set(text, text) from public;
grant execute on function public.bot_style_set(text, text) to anon, authenticated;
