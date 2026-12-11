-- 035: Draft Weekend, the in-person draft (The Draft: countdown, league dues, draft order; The Weekend: the house,
-- meals, supplies, who pays what).
-- One plan per year (trip_plans.doc, a JSON document the page draws). Only the trip editors
-- (trip_editors: Schilling + Coyne to start; the commish can add more) change the plan.
-- Signed-in members read it and send ideas / "I'll bring it" claims (trip_ideas), which the
-- editors take or pass on. Nothing here is public: the house address and money stay members-only.
-- League dues: members tap "I paid" after paying the commish on PayPal (dues_claim); the commish gets a bell notice
-- (kind 'dues'; bell only: emailed_at is filled in so the email alerts skip it) and confirms it (dues_confirm), which marks them paid with the date.
-- Run after 034. Running it again is harmless.

create table if not exists public.trip_editors (
  member_key text primary key references public.members(key) on delete cascade
);
insert into public.trip_editors (member_key)
select k from (values ('schilling'), ('coyne')) v(k)
where exists (select 1 from public.members m where m.key = v.k)
on conflict do nothing;

create or replace function public.is_trip_editor() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_commish() or exists (select 1 from public.trip_editors where member_key = public.my_key())
$$;
revoke all on function public.is_trip_editor() from public, anon;
grant execute on function public.is_trip_editor() to authenticated;

create table if not exists public.trip_plans (
  year        int primary key,
  doc         jsonb not null default '{}'::jsonb,
  updated_by  text references public.members(key) default public.my_key(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.trip_ideas (
  id          uuid primary key default gen_random_uuid(),
  year        int not null,
  member_key  text not null references public.members(key) on delete cascade default public.my_key(),
  kind        text not null default 'idea' check (kind in ('idea', 'bring', 'cook')),
  ref         text,                                   -- what a claim is for: 'supply:<id>' / 'meal:<id>'
  body        text not null check (length(body) between 1 and 600),
  status      text not null default 'new' check (status in ('new', 'yes', 'no')),
  reply       text check (length(reply) <= 300),
  created_at  timestamptz not null default now()
);
create index if not exists trip_ideas_year on public.trip_ideas (year, created_at desc);

alter table public.trip_editors enable row level security;
alter table public.trip_plans enable row level security;
alter table public.trip_ideas enable row level security;
revoke all on public.trip_editors, public.trip_plans, public.trip_ideas from anon;
grant select on public.trip_editors to authenticated;
grant select, insert, update on public.trip_plans to authenticated;
grant select, insert, update, delete on public.trip_ideas to authenticated;
grant insert, delete on public.trip_editors to authenticated;

drop policy if exists "members read trip editors" on public.trip_editors;
create policy "members read trip editors" on public.trip_editors for select to authenticated using (public.my_key() is not null);
drop policy if exists "commish sets trip editors" on public.trip_editors;
create policy "commish sets trip editors" on public.trip_editors for all to authenticated
  using (public.is_commish()) with check (public.is_commish());

drop policy if exists "members read trip" on public.trip_plans;
create policy "members read trip" on public.trip_plans for select to authenticated using (public.my_key() is not null);
drop policy if exists "editors write trip" on public.trip_plans;
create policy "editors write trip" on public.trip_plans for insert to authenticated with check (public.is_trip_editor());
drop policy if exists "editors update trip" on public.trip_plans;
create policy "editors update trip" on public.trip_plans for update to authenticated
  using (public.is_trip_editor()) with check (public.is_trip_editor());

drop policy if exists "members read ideas" on public.trip_ideas;
create policy "members read ideas" on public.trip_ideas for select to authenticated using (public.my_key() is not null);
drop policy if exists "members send ideas" on public.trip_ideas;
create policy "members send ideas" on public.trip_ideas for insert to authenticated
  with check (member_key = public.my_key() and status = 'new' and reply is null);
drop policy if exists "editors answer ideas" on public.trip_ideas;
create policy "editors answer ideas" on public.trip_ideas for update to authenticated
  using (public.is_trip_editor()) with check (public.is_trip_editor());
drop policy if exists "delete own or editor" on public.trip_ideas;
create policy "delete own or editor" on public.trip_ideas for delete to authenticated
  using (member_key = public.my_key() or public.is_trip_editor());

-- who saved last + when, set by the database
create or replace function public.trip_plans_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.updated_by := public.my_key();
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists trip_plans_stamp on public.trip_plans;
create trigger trip_plans_stamp before insert or update on public.trip_plans for each row execute function public.trip_plans_stamp();

-- 2027 plan, taken from Coyne's sheet (2027_PSU_FF_440_AUG, Dec 2026). The editors change it on the site.
insert into public.trip_plans (year, doc) values (2027, $json${
  "year": 2027,
  "start": "2027-08-27",
  "end": "2027-08-29",
  "tagline": "The in-person draft",
  "draftAt": "2027-08-28T20:30",
  "dues": {"amount": 210, "payLink": ""},
  "draftOrder": [],
  "house": {
    "name": "",
    "address": "",
    "link": "",
    "checkin": "Friday 3:30 PM",
    "checkout": "Sunday 11:30 AM",
    "bedrooms": "",
    "note": "House not booked yet"
  },
  "money": {
    "payTo": "Coyne",
    "costs": [
      {"id": "c1", "label": "House", "total": 2120, "note": "Taxes and fees in"},
      {"id": "c2", "label": "Supplies", "total": 0, "auto": "supplies", "note": "From the supply list"},
      {"id": "c3", "label": "Food", "total": 250, "note": "Settled after the trip"}
    ],
    "rules": [
      "Food money isn't collected until after the trip",
      "Venmo the Wednesday after",
      "You can check what your food money went to",
      "Coyne buys back extra supplies; guests take whatever they want"
    ]
  },
  "people": [
    {"id": "p1", "name": "Coyne", "key": "coyne", "job": "Paper towels", "bed": "", "paid": 0},
    {"id": "p2", "name": "Gangus", "key": "gangus", "job": "Grill", "bed": "", "paid": 0},
    {"id": "p3", "name": "Scarps", "key": "scarpitti", "job": "Water", "bed": "", "paid": 0},
    {"id": "p4", "name": "Mykal", "key": "schilling", "job": "Commish", "bed": "", "paid": 0},
    {"id": "p5", "name": "Greg", "key": "greg", "job": "Firewood", "bed": "", "paid": 0},
    {"id": "p6", "name": "Scottie", "key": "scotty", "job": "Breakfast", "bed": "", "paid": 0},
    {"id": "p7", "name": "Spanier", "key": "graham", "job": "Air mattress", "bed": "Bringing an air mattress", "paid": 0},
    {"id": "p8", "name": "Panty", "key": "anthony", "job": "Toilet paper", "bed": "", "paid": 0},
    {"id": "p9", "name": "Jeremy", "key": "", "job": "Air mattress", "bed": "Bringing an air mattress", "paid": 0},
    {"id": "p10", "name": "Carone", "key": "cam", "job": "Air mattress", "bed": "Bringing an air mattress", "paid": 0}
  ],
  "byo": ["Chips + dip", "Full beer cooler", "Gatorade", "Ice", "Soda", "Your own candy + snacks"],
  "byoNote": "Pay for your own beer",
  "days": [
    {"id": "d1", "day": "Friday", "slots": [
      {"id": "m1", "time": "3:30 PM", "title": "House opens", "text": "Eat lunch before you get there", "who": ""},
      {"id": "m2", "time": "", "title": "Snacks", "text": "BYO chips + dip", "who": ""},
      {"id": "m3", "time": "", "title": "Dinner", "text": "Pizza + wings. 5 XL pies and 48 wings was perfect for 10", "who": ""}
    ]},
    {"id": "d2", "day": "Saturday", "slots": [
      {"id": "m4", "time": "Late AM", "title": "Breakfast", "text": "Amish breakfast meat, 3 dozen eggs, cheese, OJ, butter, English muffins, donuts", "who": "Scottie + Coyne"},
      {"id": "m5", "time": "", "title": "No real lunch", "text": "Late breakfast, early dinner", "who": ""},
      {"id": "m6", "time": "7:00 PM", "title": "Dinner", "text": "Burgers + Hebrew National dogs, mac n cheese, PB&J Uncrustables", "who": "Carone (burgers), Gangus (rolls), Coyne (mac n cheese)"},
      {"id": "m7", "time": "8:30 PM", "title": "The Draft", "text": "", "who": ""}
    ]},
    {"id": "d3", "day": "Sunday", "slots": [
      {"id": "m8", "time": "", "title": "Breakfast", "text": "Keep it basic: 16 donuts (more crumb, less chocolate), 12 English muffins, OJ, bagels", "who": ""},
      {"id": "m9", "time": "11:30 AM", "title": "House closes", "text": "People leave early", "who": ""}
    ]}
  ],
  "supplies": [
    {"id": "s1", "item": "Poker cards", "status": "packed", "who": "", "cost": 0, "note": "3 decks, rarely used but bring them"},
    {"id": "s2", "item": "Ping pong balls", "status": "need", "who": "", "cost": 0, "note": "Bought in 2023, need new in 2027"},
    {"id": "s3", "item": "Bug spray", "status": "packed", "who": "", "cost": 0, "note": "Deep Woods + Picaridin"},
    {"id": "s4", "item": "Grape jelly", "status": "packed", "who": "", "cost": 4, "note": "For the muffins"},
    {"id": "s5", "item": "Water", "status": "bringing", "who": "Scarps", "cost": 14, "note": "About 100 waters for 11 guys"},
    {"id": "s6", "item": "Paper towels", "status": "packed", "who": "Coyne", "cost": 9, "note": "House has some; 8-pack backup"},
    {"id": "s7", "item": "Aluminum foil", "status": "packed", "who": "", "cost": 0, "note": "One good box, 50 ft is enough"},
    {"id": "s8", "item": "Heavy trash bags", "status": "packed", "who": "", "cost": 5, "note": "Stocked through 2030"},
    {"id": "s9", "item": "Plates", "status": "packed", "who": "", "cost": 5, "note": "9 inch, 96 plates"},
    {"id": "s10", "item": "Citronella candle", "status": "packed", "who": "", "cost": 0, "note": "Plenty left"},
    {"id": "s11", "item": "Lysol air freshener", "status": "need", "who": "", "cost": 1.25, "note": "Need 1 more, have 3"},
    {"id": "s12", "item": "Gallon food bags", "status": "packed", "who": "", "cost": 0, "note": ""},
    {"id": "s13", "item": "Utensils", "status": "packed", "who": "", "cost": 5, "note": "42 of each, might need more"},
    {"id": "s14", "item": "Toilet wipes", "status": "packed", "who": "", "cost": 8, "note": ""},
    {"id": "s15", "item": "Sunscreen spray", "status": "packed", "who": "", "cost": 0, "note": "Plenty left"},
    {"id": "s16", "item": "Lysol wipes", "status": "packed", "who": "", "cost": 4, "note": "80 large was perfect"},
    {"id": "s17", "item": "Solo cups (pong)", "status": "packed", "who": "", "cost": 6, "note": ""},
    {"id": "s18", "item": "Toilet paper", "status": "bringing", "who": "Panty", "cost": 10, "note": "6 is plenty, 8 is ideal"},
    {"id": "s19", "item": "Salsa + chips", "status": "packed", "who": "", "cost": 10, "note": "Big hit in 2025"},
    {"id": "s20", "item": "Doritos", "status": "packed", "who": "", "cost": 4, "note": ""},
    {"id": "s21", "item": "Ketchup + mustard", "status": "packed", "who": "", "cost": 7, "note": "Already budgeted, don't bring your own"},
    {"id": "s22", "item": "Napkins", "status": "packed", "who": "", "cost": 3, "note": ""},
    {"id": "s23", "item": "Box candy", "status": "packed", "who": "", "cost": 32, "note": "Nerds gum, Laffy Taffy, Swedish Fish, Twix, M&Ms, Reese's"},
    {"id": "s24", "item": "Dry firewood", "status": "bringing", "who": "Greg", "cost": 10, "note": "Huge hit"},
    {"id": "s25", "item": "Meat thermometer", "status": "need", "who": "", "cost": 0, "note": "Asked for in 2026"},
    {"id": "s26", "item": "Two ashtrays", "status": "need", "who": "", "cost": 0, "note": ""}
  ],
  "lessons": [
    "Krucken, skill games, yard games, footballs, baseballs and wiffle ball were all great",
    "K-Cup machine for coffee, plus flavored creamer",
    "Garlic pretzels made a comeback in 2026",
    "Scotty's dozen donuts are always a huge hit",
    "Lawn furniture and the wifi were bad in 2026",
    "Retired: Twizzlers, Tupperware, charcuterie, Popcorners"
  ],
  "wishlist": [
    "More chips",
    "A meat thermometer",
    "Condiments for the steak",
    "More side dishes",
    "Confirm a clean grill and no mice"
  ],
  "foodMath": [
    "5 XL pizzas + 48 wings feeds 10 (half a pie and 4 wings a guy)",
    "6 lb of meat is plenty, 7 leaves extra, 8 is waste",
    "2 wings a guy is normal, 3 plenty, 4 waste",
    "3 lb of breakfast meat was right in 2026",
    "Gangus: 4.5 lb each of beef and chicken fed 10"
  ]
}$json$::jsonb)
on conflict (year) do nothing;

-- ---------------------------------------------------------------- league dues
create table if not exists public.league_dues (
  year          int not null,
  member_key    text not null references public.members(key) on delete cascade,
  claimed_at    timestamptz,           -- the member tapped "I paid"
  confirmed_at  timestamptz,           -- the commish saw the money (= paid, with this date)
  confirmed_by  text references public.members(key),
  primary key (year, member_key)
);
alter table public.league_dues enable row level security;
revoke all on public.league_dues from anon;
grant select on public.league_dues to authenticated;
drop policy if exists "members read dues" on public.league_dues;
create policy "members read dues" on public.league_dues for select to authenticated using (public.my_key() is not null);
-- changes only through the functions below

-- a member says they paid: the commish gets a bell notice (kind 'dues', no email)
create or replace function public.dues_claim(y int) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key();
begin
  if me is null then raise exception 'Log in first'; end if;
  insert into public.league_dues (year, member_key, claimed_at) values (y, me, now())
  on conflict (year, member_key) do update set claimed_at = now() where league_dues.confirmed_at is null;
  insert into public.notifications (member_key, kind, actor, body, emailed_at)
  select m.key, 'dues', me, 'paid ' || y || ' dues. Check PayPal and confirm.', now()
  from public.members m where m.is_commish and m.active and m.key <> me;
end $$;

-- take back an "I paid" that isn't confirmed yet
create or replace function public.dues_unclaim(y int) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.league_dues where year = y and member_key = public.my_key() and confirmed_at is null;
end $$;

-- the commish confirms (paid = true, dated now) or takes it back (paid = false); works without a claim too (cash)
create or replace function public.dues_confirm(y int, who text, paid boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_commish() then raise exception 'Only the commish confirms dues'; end if;
  if paid then
    insert into public.league_dues (year, member_key, confirmed_at, confirmed_by) values (y, who, now(), public.my_key())
    on conflict (year, member_key) do update set confirmed_at = now(), confirmed_by = public.my_key();
    if who <> public.my_key() then
      insert into public.notifications (member_key, kind, actor, body, emailed_at) values (who, 'dues', public.my_key(), 'confirmed your ' || y || ' dues. You’re paid up.', now());
    end if;
  else
    update public.league_dues set confirmed_at = null, confirmed_by = null where year = y and member_key = who;
    delete from public.league_dues where year = y and member_key = who and claimed_at is null;
  end if;
end $$;
revoke all on function public.dues_claim(int), public.dues_unclaim(int), public.dues_confirm(int, text, boolean) from public, anon;
grant execute on function public.dues_claim(int), public.dues_unclaim(int), public.dues_confirm(int, text, boolean) to authenticated;



-- ---------------------------------------------------------------- T-shirt sizes (we usually make shirts)
-- each member sets their own size for the year; the commish can set anyone's
create table if not exists public.trip_shirts (
  year        int not null,
  member_key  text not null references public.members(key) on delete cascade,
  size        text not null check (size in ('S', 'M', 'L', 'XL', '2XL', '3XL', '4XL')),
  updated_at  timestamptz not null default now(),
  primary key (year, member_key)
);
alter table public.trip_shirts enable row level security;
revoke all on public.trip_shirts from anon;
grant select, insert, update, delete on public.trip_shirts to authenticated;
drop policy if exists "members read shirts" on public.trip_shirts;
create policy "members read shirts" on public.trip_shirts for select to authenticated using (public.my_key() is not null);
drop policy if exists "own shirt" on public.trip_shirts;
create policy "own shirt" on public.trip_shirts for all to authenticated
  using (member_key = public.my_key() or public.is_commish())
  with check (member_key = public.my_key() or public.is_commish());
