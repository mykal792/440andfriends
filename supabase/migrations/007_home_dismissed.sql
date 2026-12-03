-- 440 & Friends: remember which home "What's new" buttons a member dismissed,
-- so the x follows their account across phone / laptop.
-- Holds {"u": <update post id>, "p": <poll id>}: the last one they hid of each.
alter table public.member_settings
  add column if not exists home_dismissed jsonb not null default '{}'::jsonb;
