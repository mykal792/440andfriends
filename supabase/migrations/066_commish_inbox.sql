-- Commissioner's inbox (owner, Dec 2026). Two things land in it, both shown in Settings > Commissioner > Inbox:
--   1. Messages: the footer's mail icon opens a form (name, return email, message). Anyone can send one, logged in
--      or not. The commish reads them on the site and answers from his own email; there is no reply from here.
--   2. Weekly update drafts: Claude writes the week's update on Tuesday morning and drops it here, NOT on the
--      Updates page. The commish reads it, fixes words in place, and either sends it back with notes (Claude picks
--      those up, redoes it and drops the new version here) or publishes it (a normal kind 'update' post).
-- Claude gets in with a key the commish makes in the inbox (only its sha-256 is kept, in inbox_bot); the key lives
-- in the Claude environment's secrets as INBOX_BOT_KEY. The key can write drafts and read the ones sent back. It
-- can never publish and never reads messages.
-- Bell notices are kind 'inbox' (bell only: emailed_at is filled in, so the email alerts skip them).

create table if not exists public.inbox_messages (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  name       text not null,
  email      text not null,
  body       text not null,
  member_key text references public.members(key) on delete set null,   -- who was signed in, if anyone
  page       text,                                                       -- the page it was sent from
  read_at    timestamptz
);
create index if not exists inbox_messages_new on public.inbox_messages (created_at desc);
alter table public.inbox_messages enable row level security;
revoke all on public.inbox_messages from anon, authenticated;
grant select, update (read_at), delete on public.inbox_messages to authenticated;
create policy "commish reads inbox" on public.inbox_messages for select to authenticated using (public.is_commish());
create policy "commish marks inbox" on public.inbox_messages for update to authenticated using (public.is_commish()) with check (public.is_commish());
create policy "commish clears inbox" on public.inbox_messages for delete to authenticated using (public.is_commish());

create table if not exists public.update_drafts (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  season     int not null,
  week       int,                       -- the week in the update's title ("Week 15 Update")
  title      text not null,
  html       text not null,             -- the whole page, same as an update's .html file
  status     text not null default 'review' check (status in ('review', 'changes', 'published')),
  notes      text,                      -- the commish's notes when he sends it back
  reply      text,                      -- Claude's note on what it wrote / changed
  version    int not null default 1,
  read_at    timestamptz,
  post_id    uuid references public.posts(id) on delete set null,
  published_at timestamptz,
  wix_url    text                       -- the 440-data copy for the Wix site, once Claude has put it there
);
create index if not exists update_drafts_new on public.update_drafts (updated_at desc);
alter table public.update_drafts enable row level security;
revoke all on public.update_drafts from anon, authenticated;
grant select, update (html, status, notes, read_at, post_id, published_at, updated_at), delete on public.update_drafts to authenticated;
create policy "commish reads drafts" on public.update_drafts for select to authenticated using (public.is_commish());
create policy "commish edits drafts" on public.update_drafts for update to authenticated using (public.is_commish()) with check (public.is_commish());
create policy "commish deletes drafts" on public.update_drafts for delete to authenticated using (public.is_commish());

create table if not exists public.inbox_bot (
  id       int primary key default 1 check (id = 1),
  key_hash text not null,
  made_at  timestamptz not null default now()
);
alter table public.inbox_bot enable row level security;
revoke all on public.inbox_bot from anon, authenticated;   -- no grants: only the functions below touch it

-- the commish's bell: one notice per new message / draft
create or replace function public.inbox_ring(what text) returns void
language sql security definer set search_path = public as $$
  insert into public.notifications (member_key, kind, body, link, emailed_at)
  select m.key, 'inbox', left(what, 160), '/settings/#inbox', now() from public.members m where m.is_commish and m.active;
$$;
revoke execute on function public.inbox_ring(text) from public, anon, authenticated;

-- the footer form
create or replace function public.inbox_send(p_name text, p_email text, p_body text, p_page text default null) returns void
language plpgsql security definer set search_path = public as $$
declare n text := btrim(coalesce(p_name, '')); e text := btrim(coalesce(p_email, '')); b text := btrim(coalesce(p_body, ''));
begin
  if n = '' then raise exception 'Add your name.'; end if;
  if e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'That email doesn''t look right.'; end if;
  if length(b) < 2 then raise exception 'Write a message first.'; end if;
  if length(n) > 80 or length(e) > 200 or length(b) > 5000 then raise exception 'That''s too long. Keep it under 5,000 characters.'; end if;
  -- flood guard: a sender can't send more than 5 in 10 minutes, and the box takes at most 40 an hour
  if (select count(*) from public.inbox_messages where lower(email) = lower(e) and created_at > now() - interval '10 minutes') >= 5
     or (select count(*) from public.inbox_messages where created_at > now() - interval '1 hour') >= 40 then
    raise exception 'Too many messages right now. Try again in a few minutes.';
  end if;
  insert into public.inbox_messages (name, email, body, member_key, page) values (n, e, b, public.my_key(), left(p_page, 200));
  perform public.inbox_ring('Message from ' || n || ': ' || b);
end $$;
revoke execute on function public.inbox_send(text, text, text, text) from public;
grant execute on function public.inbox_send(text, text, text, text) to anon, authenticated;

-- the commish makes Claude's key in the inbox (the browser makes it; only its hash comes here)
create or replace function public.inbox_bot_set(p_hash text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_commish() then raise exception 'Commissioner only.'; end if;
  if p_hash !~ '^[0-9a-f]{64}$' then raise exception 'Bad key.'; end if;
  insert into public.inbox_bot (id, key_hash, made_at) values (1, p_hash, now())
    on conflict (id) do update set key_hash = excluded.key_hash, made_at = now();
end $$;
revoke execute on function public.inbox_bot_set(text) from public, anon;
grant execute on function public.inbox_bot_set(text) to authenticated;

create or replace function public.inbox_bot_info() returns timestamptz
language sql stable security definer set search_path = public as $$
  select made_at from public.inbox_bot where id = 1 and public.is_commish();
$$;
revoke execute on function public.inbox_bot_info() from public, anon;
grant execute on function public.inbox_bot_info() to authenticated;

create or replace function public.inbox_bot_ok(k text) returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select exists (select 1 from public.inbox_bot where id = 1 and key_hash = encode(extensions.digest(convert_to(coalesce(k, ''), 'utf8'), 'sha256'), 'hex'));
$$;
revoke execute on function public.inbox_bot_ok(text) from public, anon, authenticated;

-- Claude drops a draft. A draft for the same season + week that isn't published yet is replaced (a new version),
-- so a redo after notes lands on the same row. Returns the draft's id.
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
    insert into public.update_drafts (season, week, title, html, reply) values (p_season, p_week, p_title, p_html, p_reply) returning id into d;
    perform public.inbox_ring('Your ' || p_title || ' is ready to read.');
  else
    update public.update_drafts set title = p_title, html = p_html, reply = p_reply, status = 'review', version = version + 1,
      read_at = null, updated_at = now() where id = d;
    perform public.inbox_ring('Your ' || p_title || ' is back with your changes.');
  end if;
  return d;
end $$;
revoke execute on function public.bot_draft_put(text, int, int, text, text, text) from public;
grant execute on function public.bot_draft_put(text, int, int, text, text, text) to anon, authenticated;

-- what's waiting on Claude: drafts sent back with notes, and published ones not yet copied to 440-data for Wix
create or replace function public.bot_drafts(k text) returns table (id bigint, season int, week int, title text, status text,
  notes text, html text, version int, post_id uuid, updated_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.inbox_bot_ok(k) then raise exception 'Bad key.'; end if;
  return query select d.id, d.season, d.week, d.title, d.status, d.notes, d.html, d.version, d.post_id, d.updated_at
    from public.update_drafts d
    where d.status = 'changes' or (d.status = 'published' and d.wix_url is null and d.published_at > now() - interval '14 days')
    order by d.updated_at;
end $$;
revoke execute on function public.bot_drafts(text) from public;
grant execute on function public.bot_drafts(text) to anon, authenticated;

-- Claude says where the Wix copy is (440-data docs/updates/...), so the inbox can show the link
create or replace function public.bot_draft_wix(k text, p_id bigint, p_url text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.inbox_bot_ok(k) then raise exception 'Bad key.'; end if;
  update public.update_drafts set wix_url = left(p_url, 300) where id = p_id and status = 'published';
end $$;
revoke execute on function public.bot_draft_wix(text, bigint, text) from public;
grant execute on function public.bot_draft_wix(text, bigint, text) to anon, authenticated;
