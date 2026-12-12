-- 047: Draft Weekend houses get an area: one of the league's regions (src/data/league.js TRIP.regions, e.g. "Western PA")
-- or a state the poster typed. Shown as a pill on the card. Run after 045. Running it again is harmless.
alter table public.trip_houses add column if not exists region text check (region is null or length(region) <= 40);
