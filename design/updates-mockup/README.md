# Updates section mockup (design reference)

`template2.html` is the clickable mockup the owner signed off on for the Updates
section: posts, polls, comments, likes, Roll Call, the bell, the avatar menu,
settings, the bank popup and live chat (who's online, incognito, emoji and GIF).
All its data is fake and lives in the page itself.

`build2.py` fills its `__PLACEHOLDERS__` (fonts, avatars, logo, pills, menu
tiles, bank) from this repo and writes `updates-mockup.html`. Run it from a folder
containing an `upd/` copy of these files.

The real Updates page is built from this design on top of the Supabase database
in `supabase/migrations/`. This folder isn't part of the site build.
