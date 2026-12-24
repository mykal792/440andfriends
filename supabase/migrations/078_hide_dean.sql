-- 078: Dean is off the member list (owner, Dec 2026: he doesn't need the site). Hidden, not deleted: `active` is the one
-- switch. Off = my_key() is null for him (no log in as a member, nothing members-only), no bell notices, no emails, and he
-- drops out of every list of members (poker RSVPs, chat, @mentions, ...). His old comments, likes and votes stay.
-- To bring him back: update public.members set active = true where key = 'dean';
-- Running it again is harmless.
update public.members set active = false where key = 'dean';

-- any poker answer of his goes, and notices still waiting never get emailed
delete from public.poker_rsvps where member_key = 'dean';
update public.notifications set emailed_at = now() where member_key = 'dean' and emailed_at is null;
