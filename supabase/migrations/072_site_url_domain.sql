-- Launch day (Dec 2026): the site moved from the GitHub Pages preview address to its own
-- domain, so links in alert emails (public.site_url()) point at www.440andfriends.com.
create or replace function public.site_url() returns text
language sql immutable as $$ select 'https://www.440andfriends.com' $$;
