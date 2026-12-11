-- 044: Draft Weekend: ANY member can add to "Bring your own" or "Up for grabs" (owner), not just the trip editors.
-- trip_plans stays editor-write; this one function appends a single line to the year's plan and nothing else.
-- kind 'byo' = a bring-your-own line (doc.byo, skipped if already there); kind 'grab' = a supply anyone can take
-- (doc.supplies, open, nobody on it). Returns the new doc + its time. Run after 035. Running it again is harmless.
create or replace function public.trip_add(p_year int, p_kind text, p_item text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me text := public.my_key(); t text := left(btrim(coalesce(p_item, '')), 80); d jsonb; at timestamptz;
begin
  if me is null then raise exception 'Members only'; end if;
  if t = '' then raise exception 'Type something first'; end if;
  if p_kind not in ('byo', 'grab') then raise exception 'Unknown kind'; end if;
  select doc into d from public.trip_plans where year = p_year for update;
  if d is null then raise exception 'No plan for %', p_year; end if;
  if p_kind = 'byo' then
    if exists (select 1 from jsonb_array_elements_text(coalesce(d->'byo', '[]'::jsonb)) x where lower(x) = lower(t)) then
      raise exception '% is already on the list', t;
    end if;
    d := jsonb_set(d, '{byo}', coalesce(d->'byo', '[]'::jsonb) || to_jsonb(t));
  else
    d := jsonb_set(d, '{supplies}', coalesce(d->'supplies', '[]'::jsonb) || jsonb_build_object(
      'id', 's' || substr(md5(random()::text || clock_timestamp()::text), 1, 8), 'item', t, 'status', 'need',
      'who', '', 'cost', 0, 'note', '', 'open', true, 'by', me));
  end if;
  update public.trip_plans set doc = d, updated_at = now(), updated_by = me where year = p_year returning updated_at into at;
  return jsonb_build_object('doc', d, 'at', at);
end $$;
revoke all on function public.trip_add(int, text, text) from public, anon;
grant execute on function public.trip_add(int, text, text) to authenticated;
