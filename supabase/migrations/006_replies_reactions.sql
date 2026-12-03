-- 440 & Friends: replies to comments + reactions (run once in the Supabase SQL Editor).
-- A reply is a comment with a parent. Deleting a comment deletes its replies.
-- Reactions: every like now has a reaction (heart, laugh, up, down, fire, dead);
-- old likes become hearts. One reaction per member per post, poll or comment.
-- Running this twice is harmless.
begin;

alter table public.comments add column if not exists parent_id uuid references public.comments(id) on delete cascade;
create index if not exists comments_parent on public.comments (parent_id);

alter table public.likes add column if not exists reaction text not null default 'heart';
alter table public.likes drop constraint if exists likes_reaction_check;
alter table public.likes add constraint likes_reaction_check
  check (reaction in ('heart', 'laugh', 'up', 'down', 'fire', 'dead'));
grant update (reaction) on public.likes to authenticated;
drop policy if exists "change your reaction" on public.likes;
create policy "change your reaction" on public.likes for update to authenticated
  using (member_key = public.my_key()) with check (member_key = public.my_key());

-- notifications: the person you replied to hears about it ("reply"); the post or
-- poll owner still hears about every comment ("comment"), unless they're the one
-- being replied to (one bell, not two) or the one writing.
create or replace function public.notify_new_comment() returns trigger
language plpgsql security definer set search_path = public as $$
declare owner text; replied text; snippet text;
begin
  snippet := left(btrim(replace(replace(replace(replace(replace(
    regexp_replace(new.body_html, '<[^>]*>', ' ', 'g'), '&nbsp;', ' '), '&amp;', '&'), '&lt;', '<'), '&gt;', '>'), '&quot;', '"')), 140);
  snippet := regexp_replace(snippet, '\s+', ' ', 'g');
  if new.post_id is not null then select author into owner from public.posts where id = new.post_id;
  else select author into owner from public.polls where id = new.poll_id; end if;
  if new.parent_id is not null then
    select author into replied from public.comments where id = new.parent_id;
    if replied is not null and replied <> new.author then
      insert into public.notifications (member_key, kind, actor, post_id, poll_id, body)
      values (replied, 'reply', new.author, new.post_id, new.poll_id, snippet);
    end if;
  end if;
  if owner is not null and owner <> new.author and owner is distinct from replied then
    insert into public.notifications (member_key, kind, actor, post_id, poll_id, body)
    values (owner, 'comment', new.author, new.post_id, new.poll_id, snippet);
  end if;
  return new;
end $$;

commit;
