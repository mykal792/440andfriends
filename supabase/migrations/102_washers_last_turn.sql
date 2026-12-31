-- 102: Washers: 21 is the most a side can have, and once it is there the other one always gets four washers of its own to get there too and force overtime (owner, Dec 2026).
-- Before, a man who had already tossed in that round got nothing. washer_state = tally() in washers-core.js. Matches already over stay as they ended.
-- Running it again is harmless.
create or replace function public.washer_state(ts jsonb, target int, out sa int, out sb int, out oa int, out ob int, out side text, out man int, out winner text)
language plpgsql immutable set search_path = public as $$
declare x jsonb; p int; lead text := 'a'; j int := 0; k int := 0; me text; first text; reached boolean;      -- k = the turn: which of the two is up, first set = the last turn is on
begin
  sa := 0; sb := 0;
  for x in select e from jsonb_array_elements(ts) with ordinality q(e, o) order by o loop
    p := (x ->> 3)::int; me := case when j < 4 then lead when lead = 'a' then 'b' else 'a' end; j := j + 1;
    if oa is not null then
      if me = 'a' then oa := oa + p; else ob := ob + p; end if;
      if (case when me = 'a' then oa else ob end) >= 7 then winner := me; return; end if;
    else
      if me = 'a' then sa := least(target, sa + p); else sb := least(target, sb + p); end if;
      reached := (case when me = 'a' then sa else sb end) >= target;
      if first is not null and reached then oa := 0; ob := 0; lead := first; k := k + 1; j := 0; continue; end if;
      if reached then
        first := me;
        if me <> lead then k := k + 1; end if;       -- he led the round: the other side's man at this box is still to go
        lead := case when me = 'a' then 'b' else 'a' end; j := 0;
      end if;
      if first is not null then
        if (case when first = 'a' then sb else sa end) + (4 - j) * 3 < target then winner := first; return; end if;
      end if;
    end if;
    if j = 8 then lead := case when lead = 'a' then 'b' else 'a' end; k := k + 1; j := 0; end if;
  end loop;
  side := case when j < 4 then lead when lead = 'a' then 'b' else 'a' end; man := k % 2;
end $$;
