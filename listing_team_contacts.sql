begin;

create or replace function app.listing_team_directory()
returns table (name text, phone text)
language sql stable security definer set search_path = ''
as $$
  select contacts.name, a.phone
  from public.allowlist a
  cross join lateral (
    values (a.full_name),
           (case a.full_name
              when 'Chong Wei Hong' then 'Daniel Chong WH'
              when 'Chong Voon Pin' then 'Daniel Chong VP'
            end)
  ) contacts(name)
  where app.is_active_member()
    and a.status = 'active'
    and a.role in ('owner', 'admin', 'editor', 'agent')
    and nullif(btrim(a.phone), '') is not null
    and nullif(btrim(contacts.name), '') is not null;
$$;

create or replace function public.listing_team_directory()
returns table (name text, phone text)
language sql stable security invoker set search_path = ''
as $$ select * from app.listing_team_directory(); $$;

revoke all on function app.listing_team_directory(), public.listing_team_directory() from public, anon, authenticated;
grant execute on function app.listing_team_directory(), public.listing_team_directory() to authenticated;

create or replace function app.listing_card(p_id bigint)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('id', l.id, 'src_id', l.src_id, 'category', l.category, 'deal', l.deal, 'type', f.ptype,
    'area', l.area, 'district', l.district, 'location', l.location, 'price_sale', f.price_sale, 'price_rent', f.price_rent,
    'built_up', f.built_up, 'land', f.land, 'amp', f.amp, 'ceiling_m', f.ceiling_m, 'ceiling_ft', f.ceiling_ft, 'floor_load', f.floor_load,
    'zoning', f.zoning, 'tenure', f.tenure, 'bedrooms', f.bedrooms, 'furnishing', f.furnishing, 'lot_type', f.lot_type,
    'agent_name', l.agent_name, 'agent_phone', l.agent_phone, 'last_post_date', l.last_post_date,
    'contacts', (
      select coalesce(jsonb_agg(entry->0 order by position), '[]'::jsonb)
      from jsonb_array_elements(
        case
          when l.category = 'residential' and jsonb_typeof(l.rec->22) = 'array'
            then jsonb_build_array(jsonb_build_array(l.rec->19)) || (l.rec->22)
          when l.category <> 'residential' and jsonb_typeof(l.rec->'ag') = 'array'
            then l.rec->'ag'
          else '[]'::jsonb
        end
      ) with ordinality as contacts(entry, position)
      where jsonb_typeof(entry->0) = 'array'
    ),
    'text', left(l.original_text, 1500), 'deleted', l.deleted_at is not null)
  from public.listings l join app.listing_facts f on f.id = l.id where l.id = p_id;
$$;

commit;
