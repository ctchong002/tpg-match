create table app.meeting_incentive_posters (
  trip_year smallint not null check (trip_year between 2027 and 2100),
  tier smallint not null check (tier between 1 and 4),
  image_webp bytea not null check (
    octet_length(image_webp) between 1 and 5242880
    and substring(image_webp from 1 for 4) = decode('52494646', 'hex')
    and substring(image_webp from 9 for 4) = decode('57454250', 'hex')
  ),
  primary key (trip_year, tier)
);
alter table app.meeting_incentive_posters enable row level security;
revoke all on app.meeting_incentive_posters from public, anon, authenticated;

create function app.meeting_incentive_poster(p_year integer, p_tier integer)
returns text language sql stable security definer set search_path = ''
as $$
  select encode(p.image_webp, 'base64')
  from app.meeting_incentive_posters p
  where auth.uid() is not null
    and (select public.meeting_hub_role()) in ('owner','admin','editor','agent')
    and p.trip_year = p_year and p.tier = p_tier
$$;

create function public.meeting_incentive_poster(p_year integer, p_tier integer)
returns text language sql stable security invoker set search_path = ''
as $$ select app.meeting_incentive_poster(p_year, p_tier) $$;

revoke all on function app.meeting_incentive_poster(integer, integer),
  public.meeting_incentive_poster(integer, integer) from public, anon, authenticated;
grant execute on function app.meeting_incentive_poster(integer, integer),
  public.meeting_incentive_poster(integer, integer) to authenticated;
