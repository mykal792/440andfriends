-- =============================================================================
-- 440 & Friends: database setup #1 (members, seasons, Updates, polls, comments,
-- likes, Roll Call, notifications, settings, live chat, image uploads)
--
-- HOW TO RUN: Supabase > SQL Editor > New query > paste this whole file > Run.
-- Run it ONCE on the fresh project. It is wrapped in a transaction, so if any
-- line fails nothing is saved and you can simply send the error to Claude.
--
-- Security model, in plain words:
--   * Anyone can READ posts, polls, comments, likes and Roll Call (like the old
--     Wix site). Live chat and notifications are members-only.
--   * Only the 12 people on the member list can sign in at all (see gate_signup).
--   * Members can only write as themselves, and only edit/delete their own
--     things. The commish (is_commish) can edit or delete anything.
--   * Votes on an anonymous poll stay hidden from everyone until it closes.
-- =============================================================================
begin;

-- ---------------------------------------------------------------- members ---
create table public.members (
  key          text primary key,                 -- 'schilling', matches the avatar files
  user_id      uuid unique references auth.users(id) on delete set null,
  email        text unique,                      -- the address they sign in with (private)
  display_name text not null,
  title        text,                             -- optional, e.g. 'Commissioner'
  first_name   text,
  last_name    text,
  team_name    text,                             -- written by the Yahoo sync, not by members
  is_commish   boolean not null default false,
  active       boolean not null default true,
  created_at   timestamptz not null default now()
);

insert into public.members (key, display_name, is_commish) values
  ('anthony','ANTHONY',false), ('coyne','COYNE',false), ('gangus','GANGUS',false),
  ('garrett','GARRETT',false), ('graham','GRAHAM',false), ('greg','GREG',false),
  ('hayden','HAYDEN',false), ('scarpitti','SCARPITTI',false), ('schilling','SCHILLING',true),
  ('scotty','SCOTTY',false), ('cam','CAM',false), ('chipper','CHIPPER',false);

-- Who is signed in, as a member key ('greg'), or null.
create function public.my_key() returns text
language sql stable security definer set search_path = public as $$
  select key from public.members where user_id = auth.uid() and active
$$;

create function public.is_commish() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_commish from public.members where user_id = auth.uid() and active), false)
$$;

-- Only emails on the member list can create an account. Anyone else who types
-- their email into the log-in box just gets an error.
create function public.gate_signup() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.members m where lower(m.email) = lower(new.email) and m.active) then
    raise exception 'This email is not on the 440 & Friends member list';
  end if;
  return new;
end $$;
create trigger gate_signup before insert on auth.users
  for each row execute function public.gate_signup();

-- When a member signs in for the first time, connect their account to their row.
create function public.link_member() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.members set user_id = new.id where lower(email) = lower(new.email);
  return new;
end $$;
create trigger link_member after insert on auth.users
  for each row execute function public.link_member();

-- ------------------------------------------------------- member settings ---
create table public.member_settings (
  member_key  text primary key references public.members(key) on delete cascade,
  notify      jsonb not null default '{
    "posts":{"site":true,"email":true}, "polls":{"site":true,"email":true},
    "closing":{"site":true,"email":true}, "mycm":{"site":true,"email":true},
    "reply":{"site":true,"email":true}, "likes":{"site":true,"email":false},
    "chat":{"site":true,"email":false}}'::jsonb,
  email_mode  text not null default 'now' check (email_mode in ('now','daily')),
  pause_email boolean not null default false,
  incognito   boolean not null default false,       -- look offline in live chat
  updated_at  timestamptz not null default now()
);
insert into public.member_settings (member_key) select key from public.members;

-- ---------------------------------------------------------------- seasons ---
-- The commish starts each new season; posts never switch years on Jan 1.
create table public.seasons (
  year       int primary key,
  is_current boolean not null default false,
  started_at timestamptz not null default now()
);
create unique index seasons_one_current on public.seasons (is_current) where is_current;
insert into public.seasons (year, is_current)
  select y, y = 2026 from generate_series(2018, 2026) as y;

create function public.current_season() returns int
language sql stable security definer set search_path = public as $$
  select year from public.seasons where is_current
$$;

create function public.start_season() returns int
language plpgsql security definer set search_path = public as $$
declare y int;
begin
  if not public.is_commish() then raise exception 'Only the commish can start a new season'; end if;
  select max(year) + 1 into y from public.seasons;
  update public.seasons set is_current = false where is_current;
  insert into public.seasons (year, is_current) values (y, true);
  return y;
end $$;

-- ------------------------------------------------------------------ posts ---
create table public.posts (
  id         uuid primary key default gen_random_uuid(),
  season     int not null default public.current_season() references public.seasons(year),
  author     text not null default public.my_key() references public.members(key),
  kind       text not null default 'post' check (kind in ('post','update')),  -- 'update' = commish weekly update
  title      text,
  body_html  text,
  week       int,
  cover_url  text,
  pinned     boolean not null default false,
  notify     boolean not null default true,     -- the "Notify the league" box
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index posts_season on public.posts (season, created_at desc);

-- ------------------------------------------------------------------ polls ---
create table public.polls (
  id         uuid primary key default gen_random_uuid(),
  post_id    uuid references public.posts(id) on delete cascade,   -- null = a stand-alone poll
  position   int not null default 0,                              -- order inside a post
  season     int not null default public.current_season() references public.seasons(year),
  author     text not null default public.my_key() references public.members(key),
  question   text not null,
  image_url  text,
  layout     text not null default 'list' check (layout in ('list','grid')),
  multi      boolean not null default false,     -- allow more than one answer
  anon       boolean not null default false,     -- hide who voted for what until it closes
  results    text not null default 'everyone' check (results in ('everyone','voters','me')),
  show_count boolean not null default true,
  show_who   boolean not null default true,
  closes_at  timestamptz,                        -- the timer (null = no timer)
  closed_at  timestamptz,                        -- closed by hand
  notify     boolean not null default true,
  created_at timestamptz not null default now()
);
create index polls_post on public.polls (post_id, position);
create index polls_season on public.polls (season, created_at desc);

create table public.poll_options (
  id         uuid primary key default gen_random_uuid(),
  poll_id    uuid not null references public.polls(id) on delete cascade,
  position   int not null default 0,             -- drag-to-reorder order
  label      text not null,
  image_url  text,
  member_key text references public.members(key) -- answers that are league members
);
create index poll_options_poll on public.poll_options (poll_id, position);

create table public.votes (
  poll_id    uuid not null references public.polls(id) on delete cascade,
  option_id  uuid not null references public.poll_options(id) on delete cascade,
  member_key text not null default public.my_key() references public.members(key),
  created_at timestamptz not null default now(),
  primary key (option_id, member_key)
);
create index votes_poll on public.votes (poll_id, member_key);

create function public.poll_is_closed(p public.polls) returns boolean
language sql stable as $$
  select p.closed_at is not null or (p.closes_at is not null and p.closes_at <= now())
$$;

create function public.has_voted(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.votes where poll_id = pid and member_key = public.my_key())
$$;

-- Total votes cast, which the poll can always show (even while anonymous).
create function public.poll_vote_count(pid uuid) returns int
language sql stable security definer set search_path = public as $$
  select count(distinct member_key)::int from public.votes where poll_id = pid
$$;

-- Can the signed-in member see the individual votes on this poll right now?
create function public.can_see_votes(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.polls p where p.id = pid
      and (not p.anon or public.poll_is_closed(p))
      and (  p.results = 'everyone'
          or (p.results = 'voters' and public.has_voted(pid))
          or (p.results = 'me' and p.author = public.my_key())
          or public.poll_is_closed(p) and p.results <> 'me'))
$$;

-- Votes: no voting on closed polls, answers must belong to the poll, and on a
-- single-answer poll a new vote replaces the old one.
create function public.before_vote() returns trigger
language plpgsql security definer set search_path = public as $$
declare p public.polls;
begin
  select * into p from public.polls where id = new.poll_id;
  if p.id is null then raise exception 'Poll not found'; end if;
  if public.poll_is_closed(p) then raise exception 'This poll is closed'; end if;
  if not exists (select 1 from public.poll_options where id = new.option_id and poll_id = new.poll_id) then
    raise exception 'That answer is not part of this poll';
  end if;
  if not p.multi then
    delete from public.votes where poll_id = new.poll_id and member_key = new.member_key;
  end if;
  return new;
end $$;
create trigger before_vote before insert on public.votes
  for each row execute function public.before_vote();

-- --------------------------------------------------------------- comments ---
create table public.comments (
  id         uuid primary key default gen_random_uuid(),
  post_id    uuid references public.posts(id) on delete cascade,
  poll_id    uuid references public.polls(id) on delete cascade,
  author     text not null default public.my_key() references public.members(key),
  body_html  text not null,
  created_at timestamptz not null default now(),
  edited_at  timestamptz,
  check ((post_id is null) <> (poll_id is null))    -- on a post OR a poll
);
create index comments_post on public.comments (post_id, created_at);
create index comments_poll on public.comments (poll_id, created_at);

-- ------------------------------------------------------------------ likes ---
create table public.likes (
  target_type text not null check (target_type in ('post','poll','comment')),
  target_id   uuid not null,
  member_key  text not null default public.my_key() references public.members(key),
  created_at  timestamptz not null default now(),
  primary key (target_type, target_id, member_key)
);

-- --------------------------------------------------------------- roll call ---
create table public.post_views (
  post_id         uuid not null references public.posts(id) on delete cascade,
  member_key      text not null default public.my_key() references public.members(key),
  first_viewed_at timestamptz not null default now(),
  primary key (post_id, member_key)
);

-- ----------------------------------------------------------- notifications ---
create table public.notifications (
  id         bigint generated always as identity primary key,
  member_key text not null references public.members(key) on delete cascade,  -- who gets it
  kind       text not null,           -- 'post' | 'poll' | 'comment' | 'season' | 'notice'
  actor      text references public.members(key),
  post_id    uuid references public.posts(id) on delete cascade,
  poll_id    uuid references public.polls(id) on delete cascade,
  body       text,
  created_at timestamptz not null default now(),
  read_at    timestamptz,
  emailed_at timestamptz
);
create index notifications_inbox on public.notifications (member_key, created_at desc);

create function public.notify_new_post() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.notify then
    insert into public.notifications (member_key, kind, actor, post_id, body)
    select m.key, 'post', new.author, new.id, coalesce(new.title, 'New post')
      from public.members m where m.active and m.key <> new.author;
  end if;
  return new;
end $$;
create trigger notify_new_post after insert on public.posts
  for each row execute function public.notify_new_post();

create function public.notify_new_poll() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.notify and new.post_id is null then          -- polls inside a post ride on the post's notice
    insert into public.notifications (member_key, kind, actor, poll_id, body)
    select m.key, 'poll', new.author, new.id, new.question
      from public.members m where m.active and m.key <> new.author;
  end if;
  return new;
end $$;
create trigger notify_new_poll after insert on public.polls
  for each row execute function public.notify_new_poll();

create function public.notify_new_comment() returns trigger
language plpgsql security definer set search_path = public as $$
declare owner text;
begin
  if new.post_id is not null then select author into owner from public.posts where id = new.post_id;
  else select author into owner from public.polls where id = new.poll_id; end if;
  if owner is not null and owner <> new.author then
    insert into public.notifications (member_key, kind, actor, post_id, poll_id, body)
    values (owner, 'comment', new.author, new.post_id, new.poll_id, left(regexp_replace(new.body_html, '<[^>]*>', '', 'g'), 140));
  end if;
  return new;
end $$;
create trigger notify_new_comment after insert on public.comments
  for each row execute function public.notify_new_comment();

-- -------------------------------------------------------------- live chat ---
create table public.chat_messages (
  id         bigint generated always as identity primary key,
  room       text not null default 'league',     -- room for DMs later: 'dm:greg:schilling'
  author     text not null default public.my_key() references public.members(key),
  body       text,
  gif_url    text,
  created_at timestamptz not null default now(),
  check (body is not null or gif_url is not null)
);
create index chat_room on public.chat_messages (room, created_at desc);

-- ============================================================ permissions ===
-- (New tables are not exposed automatically on this project, so each grant is
-- spelled out here.)
grant usage on schema public to anon, authenticated;

-- members: everyone sees names; emails and account ids stay private.
grant select (key, display_name, title, first_name, last_name, team_name, is_commish, active)
  on public.members to anon, authenticated;
grant update (display_name, title) on public.members to authenticated;  -- the Settings > Account tab

grant select, insert, update on public.member_settings to authenticated;
grant select on public.seasons to anon, authenticated;
grant select on public.posts, public.polls, public.poll_options, public.comments,
                public.likes, public.post_views to anon, authenticated;
grant select on public.votes to anon, authenticated;
grant insert, update, delete on public.posts, public.polls, public.poll_options,
                public.comments to authenticated;
grant insert, delete on public.votes, public.likes to authenticated;
grant insert on public.post_views to authenticated;
grant select, update on public.notifications to authenticated;
grant select, insert, delete on public.chat_messages to authenticated;

grant execute on function public.my_key(), public.is_commish(), public.current_season(),
  public.has_voted(uuid), public.poll_vote_count(uuid), public.can_see_votes(uuid)
  to anon, authenticated;
grant execute on function public.start_season() to authenticated;
revoke execute on function public.start_season() from anon;

-- ================================================= row level security ======
alter table public.members         enable row level security;
alter table public.member_settings enable row level security;
alter table public.seasons         enable row level security;
alter table public.posts           enable row level security;
alter table public.polls           enable row level security;
alter table public.poll_options    enable row level security;
alter table public.votes           enable row level security;
alter table public.comments        enable row level security;
alter table public.likes           enable row level security;
alter table public.post_views      enable row level security;
alter table public.notifications   enable row level security;
alter table public.chat_messages   enable row level security;

create policy "anyone reads members" on public.members for select using (true);
create policy "edit own profile" on public.members for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "own settings" on public.member_settings for all to authenticated
  using (member_key = public.my_key()) with check (member_key = public.my_key());

create policy "anyone reads seasons" on public.seasons for select using (true);

-- posts
create policy "anyone reads posts" on public.posts for select using (true);
create policy "members post as themselves" on public.posts for insert to authenticated
  with check (author = public.my_key() and (kind = 'post' or public.is_commish()));
create policy "edit own posts" on public.posts for update to authenticated
  using (author = public.my_key() or public.is_commish())
  with check (author = public.my_key() or public.is_commish());
create policy "delete own posts" on public.posts for delete to authenticated
  using (author = public.my_key() or public.is_commish());

-- polls + answers
create policy "anyone reads polls" on public.polls for select using (true);
create policy "members poll as themselves" on public.polls for insert to authenticated
  with check (author = public.my_key());
create policy "edit own polls" on public.polls for update to authenticated
  using (author = public.my_key() or public.is_commish())
  with check (author = public.my_key() or public.is_commish());
create policy "delete own polls" on public.polls for delete to authenticated
  using (author = public.my_key() or public.is_commish());

create policy "anyone reads answers" on public.poll_options for select using (true);
create policy "poll owner writes answers" on public.poll_options for all to authenticated
  using (exists (select 1 from public.polls p where p.id = poll_id and (p.author = public.my_key() or public.is_commish())))
  with check (exists (select 1 from public.polls p where p.id = poll_id and (p.author = public.my_key() or public.is_commish())));

-- votes: your own always; everyone else's only when the poll's settings allow it
create policy "see votes when allowed" on public.votes for select
  using (member_key = public.my_key() or public.can_see_votes(poll_id));
create policy "vote as yourself" on public.votes for insert to authenticated
  with check (member_key = public.my_key());
create policy "change your vote while open" on public.votes for delete to authenticated
  using (member_key = public.my_key()
         and not exists (select 1 from public.polls p where p.id = poll_id and public.poll_is_closed(p)));

-- comments
create policy "anyone reads comments" on public.comments for select using (true);
create policy "comment as yourself" on public.comments for insert to authenticated
  with check (author = public.my_key());
create policy "edit own comments" on public.comments for update to authenticated
  using (author = public.my_key()) with check (author = public.my_key());
create policy "delete own comments" on public.comments for delete to authenticated
  using (author = public.my_key() or public.is_commish());

-- likes + roll call
create policy "anyone reads likes" on public.likes for select using (true);
create policy "like as yourself" on public.likes for insert to authenticated
  with check (member_key = public.my_key());
create policy "unlike your own" on public.likes for delete to authenticated
  using (member_key = public.my_key());

create policy "anyone reads roll call" on public.post_views for select using (true);
create policy "log your own view" on public.post_views for insert to authenticated
  with check (member_key = public.my_key());

-- notifications: your inbox only (the triggers above write them)
create policy "read own notifications" on public.notifications for select to authenticated
  using (member_key = public.my_key());
create policy "mark own notifications read" on public.notifications for update to authenticated
  using (member_key = public.my_key()) with check (member_key = public.my_key());

-- chat: members only
create policy "members read chat" on public.chat_messages for select to authenticated
  using (public.my_key() is not null and (room = 'league' or room like '%:' || public.my_key() || '%'));
create policy "members chat as themselves" on public.chat_messages for insert to authenticated
  with check (author = public.my_key() and (room = 'league' or room like '%:' || public.my_key() || '%'));
create policy "delete own chat" on public.chat_messages for delete to authenticated
  using (author = public.my_key() or public.is_commish());

-- ============================================================== realtime ===
-- Live updates for chat, the bell, votes, comments and likes.
alter publication supabase_realtime add table
  public.chat_messages, public.notifications, public.votes, public.comments, public.likes;

-- ========================================================= image uploads ===
-- One public bucket for pictures in posts, polls, comments and chat.
insert into storage.buckets (id, name, public) values ('uploads', 'uploads', true)
  on conflict (id) do nothing;
create policy "members upload images" on storage.objects for insert to authenticated
  with check (bucket_id = 'uploads' and public.my_key() is not null);
create policy "delete own uploads" on storage.objects for delete to authenticated
  using (bucket_id = 'uploads' and (owner = auth.uid() or public.is_commish()));

commit;

-- =============================================================================
-- AFTER RUNNING: add each member's email (Table Editor > members > email
-- column), or run lines like these in a new query:
--   update public.members set email = 'someone@example.com' where key = 'greg';
-- Only emails on this list can sign in.
-- =============================================================================
