-- 084: comments + reactions under each press conference (owner, Dec 2026), like Updates. Members only, the site's one reaction set,
-- one reaction per member per press conference and per comment. A comment bells the speaker (kind 'press-c', bell only) and anyone
-- @mentioned (046); a mention wins, so nobody gets two for the same comment. Run after 083. Running it again is harmless.

create table if not exists public.press_comments (
  id            uuid primary key default gen_random_uuid(),
  conference_id uuid not null references public.press_conferences(id) on delete cascade,
  author        text not null default public.my_key() references public.members(key),
  body          text not null check (length(btrim(body)) between 1 and 2000),
  created_at    timestamptz not null default now()
);
create index if not exists press_comments_conf on public.press_comments (conference_id, created_at);
alter table public.press_comments enable row level security;
revoke all on public.press_comments from anon, authenticated;
grant select, delete on public.press_comments to authenticated;
grant insert (conference_id, body) on public.press_comments to authenticated;
drop policy if exists "members read press comments" on public.press_comments;
create policy "members read press comments" on public.press_comments for select to authenticated using (public.my_key() is not null);
drop policy if exists "own press comments" on public.press_comments;
create policy "own press comments" on public.press_comments for insert to authenticated with check (author = public.my_key());
drop policy if exists "delete press comments" on public.press_comments;
create policy "delete press comments" on public.press_comments for delete to authenticated using (author = public.my_key() or public.is_commish());

-- comment_id empty = the press conference itself
create table if not exists public.press_reactions (
  conference_id uuid not null references public.press_conferences(id) on delete cascade,
  comment_id    uuid references public.press_comments(id) on delete cascade,
  member_key    text not null default public.my_key() references public.members(key),
  reaction      text not null check (reaction in ('heart', 'laugh', 'up', 'down', 'haha', 'bang', 'q', 'fire', 'dead')),
  created_at    timestamptz not null default now(),
  unique nulls not distinct (conference_id, comment_id, member_key)
);
alter table public.press_reactions enable row level security;
revoke all on public.press_reactions from anon, authenticated;
grant select, insert, update, delete on public.press_reactions to authenticated;
drop policy if exists "members read press reactions" on public.press_reactions;
create policy "members read press reactions" on public.press_reactions for select to authenticated using (public.my_key() is not null);
drop policy if exists "own press reactions" on public.press_reactions;
create policy "own press reactions" on public.press_reactions for all to authenticated using (member_key = public.my_key()) with check (member_key = public.my_key());

create or replace function public.press_comment_notice() returns trigger
language plpgsql security definer set search_path = public as $$
declare to_page text := '/press-room/?talk=1#p-' || new.conference_id; tagged text[];
begin
  tagged := public.notify_mentions(new.body, new.author, to_page);
  insert into public.notifications (member_key, kind, actor, body, link, emailed_at)
  select c.member_key, 'press-c', new.author, public.snippet(new.body), to_page, now()
    from public.press_conferences c join public.members m on m.key = c.member_key and m.active
   where c.id = new.conference_id and c.member_key <> new.author and not (c.member_key = any (tagged));
  return new;
end $$;
revoke all on function public.press_comment_notice() from public, anon, authenticated;
drop trigger if exists press_comment_notice on public.press_comments;
create trigger press_comment_notice after insert on public.press_comments for each row execute function public.press_comment_notice();

-- where a mention happened, for its email (080's list + the Press Room)
create or replace function public.mention_place(n public.notifications) returns text
language sql immutable as $$
  select case when n.link like '%?chat=league&%' then ' in the league chat'
              when n.link like '%?chat=cardroom&%' then ' in the poker chat'
              when n.link like '%?chat=cardroom:blackjack&%' then ' in the blackjack chat'
              when n.link like '%?chat=g:%' then ' in a group chat'
              when n.link like '/podcast/%' then ' on the podcast'
              when n.link like '/press-room/%' then ' in the Press Room'
              when n.link like '/draft/weekend/%' then ' on Draft Weekend'
              when n.poll_id is not null then ' on a poll'
              when n.post_id is not null then ' on a post'
              else '' end
$$;
