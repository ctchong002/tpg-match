create or replace function app.normalize_residential_ehsan_jaya()
returns trigger
language plpgsql
set search_path = ''
as $fn$
declare
  canonical_area constant text := 'Taman Ehsan Jaya';
begin
  new.area := canonical_area;
  if lower(new.district) = 'kempas' then
    new.district := null;
  end if;
  new.rec := jsonb_set(new.rec, '{17}', to_jsonb(canonical_area), false);
  new.rec := jsonb_set(new.rec, '{27}', jsonb_build_array(canonical_area) || coalesce((
    select jsonb_agg(tag order by ord)
    from jsonb_array_elements(case when jsonb_typeof(new.rec->27) = 'array' then new.rec->27 else '[]'::jsonb end)
      with ordinality as tags(tag, ord)
    where lower(tag #>> '{}') not in ('kempas', 'ehsan jaya', 'taman ehsan jaya')
  ), '[]'::jsonb), false);
  if jsonb_typeof(new.rec->25) = 'string' then
    new.rec := jsonb_set(new.rec, '{25}', to_jsonb(btrim(regexp_replace(regexp_replace(new.rec->>25, '\mkempas\M', '', 'gi'), '[[:space:]]+', ' ', 'g'))), false);
  end if;
  return new;
end
$fn$;

revoke all on function app.normalize_residential_ehsan_jaya() from public, anon, authenticated;

create or replace trigger t_normalize_residential_ehsan_jaya
before insert or update of area, district, location, rec on public.listings
for each row
when (new.category = 'residential'
  and lower(new.area) = 'kempas'
  and new.location ~* '\mehsan[ -]+(jaya|heights?)\M'
  and jsonb_typeof(new.rec) = 'array'
  and new.rec->17 is not null
  and new.rec->27 is not null)
execute function app.normalize_residential_ehsan_jaya();

update public.listings
set rec = rec
where deleted_at is null and category = 'residential' and lower(area) = 'kempas'
  and location ~* '\mehsan[ -]+(jaya|heights?)\M'
  and jsonb_typeof(rec) = 'array' and rec->17 is not null and rec->27 is not null;
