-- 440 & Friends: each member can move his own menu tiles around (the menu's Edit button), saved on his account so it
-- follows him across phone / iPad / computer.
-- Holds {"top": ["", "profiles", ...], "in": {"games": ["rps", ...]}, "hide": [["podcast", 16], ...]}: page slugs in his order
-- ("" = Home); hide = the tiles he hid, each with the place it had, so it goes back there.
-- null = the league's own order (src/data/pages.js).
alter table public.member_settings add column if not exists menu_layout jsonb;
alter table public.member_settings drop constraint if exists menu_layout_small;
alter table public.member_settings add constraint menu_layout_small check (menu_layout is null or pg_column_size(menu_layout) < 8000);
