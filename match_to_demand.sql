alter table public.requirements
  add column shared_with_tpg boolean not null default false;

create table app.match_to_demand_settings (
  singleton boolean primary key default true check (singleton),
  enabled boolean not null
);
alter table app.match_to_demand_settings enable row level security;
revoke all on table app.match_to_demand_settings from public, anon, authenticated;
insert into app.match_to_demand_settings (enabled) values (true);

create function app.match_to_demand_enabled()
returns boolean language sql stable security definer set search_path = ''
as $$
  select auth.uid() is not null
    and coalesce(public.meeting_hub_role(), '') in ('owner','admin','editor','agent')
    and exists (select 1 from app.match_to_demand_settings where singleton and enabled)
$$;

create function app.set_match_to_demand_enabled(p_enabled boolean)
returns boolean language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or coalesce(public.meeting_hub_role(), '') not in ('owner','admin') then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  update app.match_to_demand_settings set enabled = p_enabled where singleton;
  return p_enabled;
end
$$;

create function app.find_team_demand(p_kind text, p_area text, p_price numeric)
returns table (
  kind text, category text, areas text[], property_types text[],
  price_min numeric, price_max numeric, updated_at timestamptz,
  agent_name text, agent_phone text
)
language sql stable security definer set search_path = ''
as $$
  select r.kind, r.category, r.areas, r.property_types,
         r.price_min, r.price_max, greatest(r.created_at, r.updated_at),
         coalesce(nullif(btrim(a.full_name), ''), 'TPG Agent'), a.phone
  from public.requirements r
  join auth.users u on u.id = r.owner_id
  join public.allowlist a on lower(a.email) = lower(u.email)
  where app.match_to_demand_enabled()
    and a.status = 'active' and a.role in ('owner','admin','editor','agent')
    and r.owner_id <> auth.uid()
    and r.shared_with_tpg and r.status = 'active' and r.expires_at > now()
    and greatest(r.created_at, r.updated_at) >= now() - interval '60 days'
    and p_kind in ('WTB','WTR') and r.kind = p_kind
    and length(btrim(p_area)) between 1 and 120 and p_price > 0
    and exists (
      select 1 from unnest(r.areas) as area(name)
      where lower(regexp_replace(btrim(area.name), '\s+', ' ', 'g')) =
            lower(regexp_replace(btrim(p_area), '\s+', ' ', 'g'))
    )
    and (r.price_min is null or r.price_min <= p_price)
    and (r.price_max is null or r.price_max >= p_price)
  order by greatest(r.created_at, r.updated_at) desc, r.id
  limit 100
$$;

create function public.match_to_demand_enabled()
returns boolean language sql stable security invoker set search_path = ''
as $$ select app.match_to_demand_enabled() $$;

create function public.set_match_to_demand_enabled(p_enabled boolean)
returns boolean language sql security invoker set search_path = ''
as $$ select app.set_match_to_demand_enabled(p_enabled) $$;

create function public.find_team_demand(p_kind text, p_area text, p_price numeric)
returns table (
  kind text, category text, areas text[], property_types text[],
  price_min numeric, price_max numeric, updated_at timestamptz,
  agent_name text, agent_phone text
)
language sql stable security invoker set search_path = ''
as $$ select * from app.find_team_demand(p_kind, p_area, p_price) $$;

revoke all on function app.match_to_demand_enabled(), app.set_match_to_demand_enabled(boolean),
  app.find_team_demand(text,text,numeric), public.match_to_demand_enabled(),
  public.set_match_to_demand_enabled(boolean), public.find_team_demand(text,text,numeric) from public, anon;
grant execute on function app.match_to_demand_enabled(), app.set_match_to_demand_enabled(boolean),
  app.find_team_demand(text,text,numeric), public.match_to_demand_enabled(),
  public.set_match_to_demand_enabled(boolean), public.find_team_demand(text,text,numeric) to authenticated;
