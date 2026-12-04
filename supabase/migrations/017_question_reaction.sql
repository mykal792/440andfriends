-- 017: a "?" reaction (posts, polls, comments and chat). Run after 014. Running it again is harmless.
alter table public.likes drop constraint if exists likes_reaction_check;
alter table public.likes add constraint likes_reaction_check
  check (reaction in ('heart', 'laugh', 'up', 'down', 'haha', 'bang', 'q', 'fire', 'dead'));
alter table public.chat_reactions drop constraint if exists chat_reactions_reaction_check;
alter table public.chat_reactions add constraint chat_reactions_reaction_check
  check (reaction in ('heart', 'laugh', 'up', 'down', 'haha', 'bang', 'q', 'fire', 'dead'));
