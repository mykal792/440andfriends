-- 038: a heart on each podcast comment (one per member per comment). Run after 036.
create table if not exists public.podcast_comment_likes (
  comment_id uuid not null references public.podcast_comments(id) on delete cascade,
  member_key text not null default public.my_key(),
  created_at timestamptz not null default now(),
  primary key (comment_id, member_key)
);
alter table public.podcast_comment_likes enable row level security;
grant select, insert, delete on public.podcast_comment_likes to authenticated;
drop policy if exists "members read podcast comment likes" on public.podcast_comment_likes;
create policy "members read podcast comment likes" on public.podcast_comment_likes for select to authenticated using (public.my_key() is not null);
drop policy if exists "own podcast comment likes" on public.podcast_comment_likes;
create policy "own podcast comment likes" on public.podcast_comment_likes for insert to authenticated with check (member_key = public.my_key());
drop policy if exists "remove own podcast comment likes" on public.podcast_comment_likes;
create policy "remove own podcast comment likes" on public.podcast_comment_likes for delete to authenticated using (member_key = public.my_key());
