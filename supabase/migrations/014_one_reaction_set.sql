-- 014: one reaction set for the whole site. Posts, polls and comments get HA HA and !!;
-- chat gets the skull (dead) back. Run after 011. Running it again is harmless.
alter table public.likes drop constraint if exists likes_reaction_check;
alter table public.likes add constraint likes_reaction_check
  check (reaction in ('heart', 'laugh', 'up', 'down', 'fire', 'dead', 'haha', 'bang'));
alter table public.chat_reactions drop constraint if exists chat_reactions_reaction_check;
alter table public.chat_reactions add constraint chat_reactions_reaction_check
  check (reaction in ('heart', 'laugh', 'up', 'down', 'fire', 'dead', 'haha', 'bang'));
