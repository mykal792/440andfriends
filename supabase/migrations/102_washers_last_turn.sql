-- 102: Washers: once a side gets to 21, the other always gets four washers to match his score, whatever it is (21, 23, ...), and force overtime (owner, Dec 2026).
-- Before, a man who had already tossed in that round got nothing. washer_state = tally() in washers-core.js. Matches already over stay as they ended.
-- Running it again is harmless.
create or replace function public.washer_state(ts jsonb, target int, out sa int, out sb int, out oa int, out ob int, out side text, out man int, out winner text)
language plpgsql immutable set search_path = public as $$
declare x jsonb; p int; lead text := 'a'; j int := 0; k int := 0; me text; first text; had int := 0;
begin
  sa := 0; sb := 0;
  for x in select e from jsonb_array_elements(ts) with ordinality q(e, o) order by o loop
    p := (x ->> 3)::int; me := case when j < 4 then lead when lead = 'a' then 'b' else 'a' end; j := j + 1;
    if oa is not null then
      if me = 'a' then oa := oa + p; else ob := ob + p; end if;
      if (case when me = 'a' then oa else ob end) >= 7 then winner := me; return; end if;
    else
      if me = 'a' then sa := sa + p; else sb := sb + p; end if;
      if first is not null and me <> first then had := had + 1; end if;
      if first is null and (case when me = 'a' then sa else sb end) >= target then first := me; end if;
      if first is not null and (case when first = 'a' then sb >= sa else sa >= sb end) then oa := 0; ob := 0; lead := first; k := k + 1; j := 0; continue; end if;
      if first is not null then
        if (case when first = 'a' then sb else sa end) + (4 - had) * 3 < (case when first = 'a' then sa else sb end) then winner := first; return; end if;
      end if;
    end if;
    -- the side that isn't there yet tosses next, once more; otherwise whoever went second goes first
    if j = 8 then lead := case when coalesce(case when oa is null then first end, lead) = 'a' then 'b' else 'a' end; k := k + 1; j := 0; end if;
  end loop;
  side := case when j < 4 then lead when lead = 'a' then 'b' else 'a' end; man := k % 2;
end $$;
