-- Finder saved searches, with customer information isolated from shared demands.
-- Existing requirements and notification preferences keep their current behavior.
create table if not exists app.finder_private_notes (
  requirement_id uuid primary key references public.requirements(id) on delete cascade,
  owner_id uuid not null references public.profiles(id),
  client_ref text not null default '' check (length(client_ref) <= 120),
  private_note text not null default '' check (length(private_note) <= 2000),
  request_fingerprint text not null,
  updated_at timestamptz not null default now()
);
create index if not exists finder_private_notes_owner_idx on app.finder_private_notes(owner_id);
alter table app.finder_private_notes enable row level security;
revoke all on app.finder_private_notes from public, anon, authenticated;
grant select, insert, update on app.finder_private_notes to authenticated;
create policy finder_note_select on app.finder_private_notes for select to authenticated
  using (owner_id = (select auth.uid()) and (select app.is_active_member()));
create policy finder_note_insert on app.finder_private_notes for insert to authenticated
  with check (owner_id = (select auth.uid()) and (select app.is_active_member())
    and exists(select 1 from public.requirements r where r.id=requirement_id and r.owner_id=(select auth.uid())));
create policy finder_note_update on app.finder_private_notes for update to authenticated
  using (owner_id = (select auth.uid()) and (select app.is_active_member()))
  with check (owner_id = (select auth.uid()) and (select app.is_active_member())
    and exists(select 1 from public.requirements r where r.id=requirement_id and r.owner_id=(select auth.uid())));

create or replace function public.create_finder_demand(
  p_request_id uuid, p_filters jsonb, p_client_ref text default '', p_private_note text default ''
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  v_id uuid; v_fp text; v_old text; v_snap jsonb; v_r public.requirements;
begin
  if auth.uid() is null or not app.is_active_member() then
    raise exception '请先登录团队账号 / Team login required' using errcode='42501';
  end if;
  if p_request_id is null or jsonb_typeof(p_filters) is distinct from 'object' or pg_column_size(p_filters)>24000 then
    raise exception '需求条件无效 / Invalid saved filters' using errcode='22023';
  end if;
  if length(coalesce(p_client_ref,''))>120 or length(coalesce(p_private_note,''))>2000 then
    raise exception '私人备注太长 / Private note is too long' using errcode='22023';
  end if;
  v_snap:=p_filters->'snapshot';
  if jsonb_typeof(v_snap) is distinct from 'object'
     or (v_snap->>'library') is distinct from (p_filters->>'category')
     or (p_filters->>'category') not in ('industry','residential')
     or (p_filters->>'kind') not in ('WTB','WTR')
     or exists(select 1 from jsonb_object_keys(v_snap) k where k not in
       ('library','cat','family','types','groups','q','kw','q_phrase','max_amp','furnishing'))
     or exists(select 1 from jsonb_object_keys(p_filters) k where k not in
       ('kind','category','property_types','fine_types','areas','price_min','price_max','built_up_min','built_up_max',
        'land_min','land_max','power_min','ceiling_min_m','floor_load_min','tenure','zonings','bedrooms_min',
        'furnishings','lot_types','lmc','snapshot'))
     or length(coalesce(v_snap->>'q',''))>500 or length(coalesce(v_snap->>'kw',''))>500
     or jsonb_typeof(v_snap->'types') is distinct from 'array'
     or jsonb_typeof(v_snap->'groups') is distinct from 'array'
     or jsonb_array_length(v_snap->'types')>20 or jsonb_array_length(v_snap->'groups')>100
  then raise exception '需求条件无效 / Invalid saved filters' using errcode='22023'; end if;
  if (v_snap->>'max_amp')::numeric < 0 or (v_snap->>'max_amp')::numeric < (p_filters->>'power_min')::numeric then
    raise exception '电力范围无效 / Invalid power range' using errcode='22023'; end if;
  v_fp:=md5(jsonb_build_array(p_filters,coalesce(p_client_ref,''),coalesce(p_private_note,''))::text);
  select n.request_fingerprint into v_old from app.finder_private_notes n where n.requirement_id=p_request_id;
  if found then
    if v_old<>v_fp then raise exception '请重新打开保存窗口 / Reopen Save as Demand' using errcode='22023'; end if;
    return jsonb_build_object('id',p_request_id,'created',false);
  end if;
  v_r:=jsonb_populate_record(null::public.requirements,p_filters-'snapshot');
  insert into public.requirements(id,owner_id,source,status,title,property_types,kind,category,areas,
    fine_types,price_min,price_max,built_up_min,built_up_max,land_min,land_max,power_min,ceiling_min_m,
    floor_load_min,tenure,zonings,bedrooms_min,furnishings,lot_types,lmc,criteria,client_note)
  values(p_request_id,auth.uid(),'portal','active',v_r.kind||' · '||array_to_string(v_r.property_types,' / ')||' · '||array_to_string(v_r.areas,' / '),
    v_r.property_types,v_r.kind,v_r.category,v_r.areas,coalesce(v_r.fine_types,'{}'),v_r.price_min,v_r.price_max,
    v_r.built_up_min,v_r.built_up_max,v_r.land_min,v_r.land_max,v_r.power_min,v_r.ceiling_min_m,v_r.floor_load_min,
    v_r.tenure,coalesce(v_r.zonings,'{}'),v_r.bedrooms_min,coalesce(v_r.furnishings,'{}'),coalesce(v_r.lot_types,'{}'),
    coalesce(v_r.lmc,false),jsonb_build_object('finder_snapshot',v_snap||jsonb_build_object('version',1)),null)
  on conflict(id) do nothing returning id into v_id;
  if v_id is null then
    select n.request_fingerprint into v_old from app.finder_private_notes n where n.requirement_id=p_request_id;
    if not found or v_old<>v_fp then raise exception '保存请求冲突 / Save request conflict' using errcode='22023'; end if;
    return jsonb_build_object('id',p_request_id,'created',false);
  end if;
  insert into app.finder_private_notes(requirement_id,owner_id,client_ref,private_note,request_fingerprint)
    values(v_id,auth.uid(),btrim(coalesce(p_client_ref,'')),btrim(coalesce(p_private_note,'')),v_fp);
  return jsonb_build_object('id',v_id,'created',true);
end $$;

create or replace function public.get_finder_private_notes(p_ids uuid[] default null)
returns table(requirement_id uuid,client_ref text,private_note text)
language sql stable security invoker set search_path='' as $$
  select n.requirement_id,n.client_ref,n.private_note from app.finder_private_notes n
  where n.owner_id=auth.uid() and (p_ids is null or n.requirement_id=any(p_ids))
$$;
create or replace function public.set_finder_private_note(p_requirement_id uuid,p_client_ref text,p_private_note text)
returns void language plpgsql security invoker set search_path='' as $$
begin
  if length(coalesce(p_client_ref,''))>120 or length(coalesce(p_private_note,''))>2000 then
    raise exception '私人备注太长 / Private note is too long' using errcode='22023'; end if;
  update app.finder_private_notes set client_ref=btrim(coalesce(p_client_ref,'')),
    private_note=btrim(coalesce(p_private_note,'')),updated_at=now()
    where requirement_id=p_requirement_id and owner_id=auth.uid();
  if not found then raise exception '无法修改此备注 / This note is not yours' using errcode='42501'; end if;
end $$;
revoke all on function public.create_finder_demand(uuid,jsonb,text,text),public.get_finder_private_notes(uuid[]),public.set_finder_private_note(uuid,text,text) from public,anon;
grant execute on function public.create_finder_demand(uuid,jsonb,text,text),public.get_finder_private_notes(uuid[]),public.set_finder_private_note(uuid,text,text) to authenticated;

-- Word boundaries and local place-name abbreviations match the Residential Finder.
create or replace function app.finder_search_norm(p_text text)
returns text language sql immutable set search_path='' as $$
 select ' '||coalesce(string_agg(case w
   when 'tmn' then 'taman' when 'tman' then 'taman' when 'jln' then 'jalan' when 'jaln' then 'jalan'
   when 'bdr' then 'bandar' when 'bndr' then 'bandar' when 'kg' then 'kampung' when 'kpg' then 'kampung'
   when 'btk' then 'bukit' when 'bkt' then 'bukit' when 'jj' then 'johor jaya' else w end,' ' order by ord),'')||' '
 from regexp_split_to_table(regexp_replace(lower(translate(coalesce(p_text,''),'‘’''','')),'[^a-z0-9一-鿿]+',' ','g'),'\s+') with ordinality as words(w,ord)
 where w<>''
$$;

-- Nearby destinations in connectivity paragraphs are never treated as the unit's location.
create or replace function app.finder_search_body(p_text text)
returns text language plpgsql immutable set search_path='' as $$
declare ln text; out_text text:=''; skip boolean:=false; ns int:=0; idx int:=0; hit text[];
  stop_rx text:='\mrm\s?\d|\d\s?(k|mil)\M|for\s*sale|for\s*rent|\mbed|\mbath|sq\s?ft|\msqf|freehold|leasehold|furnish|wa\.me|wasap|\+?60\d{8}|tenure|出售|出租|售价|租金';
  near_rx text:='(^|[^a-z])(nearby|near\s*by|near(est)?(\s+to)?|close[d]?\s+to|next\s+to|beside|opposite|opp\.?|adjacent(\s+to)?|adjoining|surround(ed)?\s+by|surroundings?|walking\s+distance|walk(able)?\s+to|steps?\s+to|(easy\s+)?access\s+to|minutes?\s+(to|from|away|drive|walk)|mins?\s+(to|from|away|drive|walk)|\d+(\.\d+)?\s*(km|kilometers?|mins?|minutes?)(?![a-z])|just\s+\d+\s*(min|km)|drive\s+to|view\s+of|close\s+by)(?![a-z])|附近|靠近|旁边|隔壁|对面|步行|距离|分钟|公里|周边|周围|邻近|临近|紧邻|毗邻';
begin
 for ln in select regexp_split_to_table(coalesce(p_text,''),E'\n') loop
   if skip then
     if btrim(ln)='' and ns=0 then continue; end if;
     if btrim(ln)='' or ln ~* stop_rx or ns>=14 then skip:=false;
     else ns:=ns+1; continue; end if;
   end if;
   if btrim(ln) ~* '^[^a-z0-9一-鿿]*(nearby|near\s*by|near|surroundings?|around|facilities|amenities|distance|附近|周边|周围|附近设施|生活配套|配套)(\s+(amenities|facilities|places?|attractions|landmarks|areas?|convenience|location|info|information|of interest|around|the area|设施|地点))*[^a-z0-9一-鿿]*([:：][^\n]{0,40})?$' then
     skip:=true; ns:=0; continue;
   end if;
   if btrim(ln)<>'' then idx:=idx+1; end if;
   hit:=regexp_match(ln,'('||near_rx||')','i');
   if hit is not null then
     ln:=left(ln,strpos(lower(ln),lower(hit[1]))-1);
     if ln !~ '[a-zA-Z一-鿿]' then continue; end if;
   elsif idx>4 and ln ~* '\maeon\M|\mlotus|\mgiant\M|\mmydin\M|econsave|hospital|\mschools?\M|sekolah|\mcollege\M|\mmall\M|商场|超市|学校|医院|\mtesco\M|\msupermarket\M|\msmk\M|\msjk\M|\mmrt\M|\mlrt\M|\mkfc\M|\mmcd\M|\mpetronas\M|\mhighway\M|\mlebuhraya\M|\msingapore\M|\mcustoms\M'
     and ln !~* stop_rx then continue;
   end if;
   out_text:=out_text||E'\n'||ln;
 end loop;
 return app.finder_search_norm(out_text);
end $$;

create or replace function app.finder_filter_extras(p_criteria jsonb,p_listing_id bigint)
returns boolean language plpgsql stable set search_path='' as $$
declare s jsonb:=p_criteria->'finder_snapshot'; x public.listings; rec jsonb;
 hay text; body text; tags text; contacts text; selected text; term text; phr text;
begin
 if s is null then return true; end if;
 select * into x from public.listings where id=p_listing_id;
 if not found then return false; end if;
 rec:=x.rec;
 if s->>'library'='industry' then
   if jsonb_array_length(coalesce(s->'types','[]'))>0 and not (s->'types' ? (rec->>'t')) then return false; end if;
   if nullif(s->>'max_amp','') is not null and not coalesce((rec->>'amp')::numeric>0 and (rec->>'amp')::numeric<=(s->>'max_amp')::numeric,false) then return false; end if;
   if jsonb_array_length(coalesce(s->'groups','[]'))>0 and not exists(
     select 1 from jsonb_array_elements(rec->'ag') a,jsonb_array_elements_text(a->2) g
     where s->'groups' ? g) then return false; end if;
   select string_agg(coalesce(a->0->>0,'')||' '||coalesce(a->0->>1,'')||' 0'||substring(coalesce(a->0->>1,'') from 3),' ') into contacts
     from jsonb_array_elements(rec->'ag') a;
   hay:=lower(regexp_replace(concat_ws(' ',rec->'a'->>0,rec->'a'->>1,rec->'a'->>2,rec->>'loc',rec->>'kw',
     case rec->>'t' when 'D' then 'Detached factory' when 'S' then 'Semi-D factory' when 'C' then 'Cluster factory'
       when 'T' then 'Terrace factory' when 'W' then 'Warehouse' when 'F' then 'Factory' when 'L' then 'Land'
       when 'P' then 'Shoplot' when 'K' then 'Commercial Building' when 'E' then 'Office' when 'H' then 'Hostel'
       when 'B' then 'Business Takeover' when 'O' then 'Open Shed' when 'X' then 'Data Centre' end,
     rec->>'kf',case rec->>'ind' when 'L' then 'light industrial' when 'M' then 'medium industrial' when 'H' then 'heavy industrial' end,
     case rec->>'ten' when 'F' then 'freehold' when 'L' then 'leasehold' end,contacts),'\s+',' ','g'));
   if nullif(s->>'q_phrase','') is not null then
     if strpos(hay,lower(s->>'q_phrase'))=0 then return false; end if;
   else
     for term in select regexp_split_to_table(lower(coalesce(s->>'q','')),'\s+') loop
       if term ~ '^0\d{8,}$' then term:='6'||term; end if;
       if term<>'' and strpos(hay,term)=0 then return false; end if;
     end loop;
   end if;
   for term in select regexp_split_to_table(lower(coalesce(s->>'kw','')),'[\s,，]+') loop
     if term<>'' and strpos(hay||' '||lower(coalesce(x.original_text,'')),term)=0 then return false; end if;
   end loop;
 else
   if jsonb_array_length(coalesce(s->'groups','[]'))>0 and not ((s->'groups' ? (rec->>21)) or exists(
     select 1 from jsonb_array_elements(rec->22) a where s->'groups' ? (a->>2))) then return false; end if;
   if nullif(s->>'furnishing','') is not null and (rec->>11) is distinct from (s->>'furnishing') then return false; end if;
   select string_agg(app.finder_search_norm(t),'|') into tags from jsonb_array_elements_text(coalesce(rec->27,jsonb_build_array(rec->>17))) t;
   hay:=concat_ws('|',app.finder_search_norm(rec->>18),tags,app.finder_search_norm(rec->19->>0),
     app.finder_search_norm(rec->19->>1),app.finder_search_norm(rec->>0),app.finder_search_norm(rec->>25));
   for selected in select unnest(array[s->>'q',s->>'kw']) loop
     if nullif(btrim(selected),'') is null then continue; end if;
     body:=null;
     for term in select regexp_split_to_table(selected,'[,;，；]+') loop
       phr:=app.finder_search_norm(term);
       if btrim(phr)<>'' and strpos(hay,phr)=0 then
         if body is null then body:=app.finder_search_body(x.original_text); end if;
         if strpos(body,phr)=0 then return false; end if;
       end if;
     end loop;
   end loop;
 end if;
 return true;
end $$;
revoke all on function app.finder_search_norm(text),app.finder_search_body(text),app.finder_filter_extras(jsonb,bigint) from public,anon;
grant execute on function app.finder_search_norm(text),app.finder_search_body(text),app.finder_filter_extras(jsonb,bigint) to authenticated;

create or replace function app.finder_public_summary(p_criteria jsonb)
returns text language sql immutable set search_path='' as $$
  select nullif(concat_ws(' · ',
    case when nullif(s->>'q','') is not null then 'Search: '||(s->>'q') end,
    case when nullif(s->>'kw','') is not null then 'Keywords: '||(s->>'kw') end,
    case when nullif(s->>'max_amp','') is not null then 'Power ≤ '||(s->>'max_amp')||'A' end,
    case when nullif(s->>'furnishing','') is not null then 'Furnishing: '||(s->>'furnishing') end,
    case when jsonb_array_length(coalesce(s->'groups','[]'))>0 then 'Source groups: '||
      (select string_agg(g,' / ') from jsonb_array_elements_text(s->'groups') g) end,
    case when s->>'library'='industry' and jsonb_array_length(coalesce(s->'types','[]'))>0 then 'Types: '||
      (select string_agg(case g when 'D' then 'Detached' when 'S' then 'Semi-D' when 'C' then 'Cluster'
        when 'T' then 'Terrace' when 'W' then 'Warehouse' when 'F' then 'Factory' when 'P' then 'Shoplot'
        when 'K' then 'Commercial Building' when 'E' then 'Office' when 'H' then 'Hostel'
        when 'B' then 'Business Takeover' when 'O' then 'Open Shed' when 'X' then 'Data Centre'
        when 'L' then 'Land' else g end,' / ') from jsonb_array_elements_text(s->'types') g) end
  ),'') from (select p_criteria->'finder_snapshot' s) f
$$;
revoke all on function app.finder_public_summary(jsonb) from public,anon;
grant execute on function app.finder_public_summary(jsonb) to authenticated;
CREATE OR REPLACE FUNCTION app.req_match(r requirements, f app.listing_facts)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select r.category = f.category
    and coalesce(f.deal = 'both' or f.deal = case r.kind when 'WTB' then 'sale' else 'rent' end, false)
    and coalesce(app.type_group(f.category, f.ptype) = any (r.property_types), false)
    and exists (select 1 from unnest(f.areas) a join unnest(r.areas) b on lower(a) = lower(b))
    and coalesce((r.price_min is null and r.price_max is null) or
        (case r.kind when 'WTB' then f.price_sale else f.price_rent end) between coalesce(r.price_min, 0) and coalesce(r.price_max, 'infinity'), false)
    and coalesce((r.built_up_min is null and r.built_up_max is null) or
        f.built_up between coalesce(r.built_up_min, 0) and coalesce(r.built_up_max, 'infinity'), false)
    and coalesce((r.land_min is null and r.land_max is null) or
        f.land between coalesce(r.land_min, 0) and coalesce(r.land_max, 'infinity'), false)
    and coalesce(r.power_min is null or f.amp >= r.power_min, false)
    and coalesce(r.ceiling_min_m is null or f.ceiling_m >= r.ceiling_min_m - 0.05, false)
    and coalesce(r.floor_load_min is null or f.floor_load >= r.floor_load_min, false)
    and coalesce(cardinality(r.zonings) = 0 or f.zoning = any (r.zonings), false)
    and coalesce(r.tenure is null or f.tenure = r.tenure, false)
    and coalesce(r.bedrooms_min is null or f.bedrooms >= r.bedrooms_min, false)
    -- Furnishing is only a rent (WTR) filter. WTB / non-residential: ignore, even if the array is set.
    and coalesce(r.kind is distinct from 'WTR' or cardinality(r.furnishings) = 0 or f.furnishing = any (r.furnishings), false)
    and coalesce(cardinality(r.lot_types) = 0 or f.lot_type = any (r.lot_types), false)
    -- tpg_026 fine filters: picked = strict (listing unknown = no match); empty / false = open. Low Medium Cost is ANDed with the type chips.
    and coalesce(cardinality(r.fine_types) = 0 or f.fine_type = any (r.fine_types), false)
    and coalesce(cardinality(r.storeys) = 0 or f.storeys = any (r.storeys), false)
    and coalesce(not r.lmc or f.lmc, false)
    and app.finder_filter_extras(r.criteria,f.id)
$function$
;
CREATE OR REPLACE FUNCTION app.find_team_demand_fine(p_kind text, p_top text, p_group text, p_fine text, p_storey integer, p_lmc boolean, p_zoning text, p_area text, p_price numeric)
 RETURNS TABLE(kind text, category text, property_types text[], fine_types text[], storeys numeric[], lmc boolean, zonings text[], areas text[], price_min numeric, price_max numeric, built_up_min numeric, built_up_max numeric, land_min numeric, land_max numeric, power_min numeric, bedrooms_min integer, tenure text, source text, meeting_date date, days_ago integer, note text, refreshed_at timestamp with time zone, agent_name text, agent_phone text, picked integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with me as (select p.email from public.profiles p where p.id = auth.uid()),
  u as (select nullif(lower(btrim(p_fine)), '') fine, nullif(btrim(p_zoning), '') zon,
               case when p_top = 'commercial' and lower(btrim(p_fine)) = 'takeover' then 'Business Takeover'
                    when p_top = 'commercial' and nullif(btrim(p_fine), '') is not null then 'Commercial' end com_group,
               (now() at time zone 'Asia/Kuala_Lumpur')::date today),
  d as (
    select r.*, coalesce(r.agent_email, pr.email) who
    from public.requirements r
    left join public.profiles pr on pr.id = r.owner_id
    where app.match_to_demand_enabled()
      and r.status = 'active' and r.expires_at > now()
      and (case when r.source = 'meeting' then r.meeting_date >= (select today from u) - 30
                else greatest(r.created_at, r.updated_at) >= now() - interval '60 days' end)
  )
  select r.kind, r.category, r.property_types, r.fine_types, r.storeys, r.lmc, r.zonings, r.areas, r.price_min, r.price_max,
         r.built_up_min, r.built_up_max, r.land_min, r.land_max, r.power_min, r.bedrooms_min, r.tenure,
         r.source, r.meeting_date, case when r.source = 'meeting' then (select today from u) - r.meeting_date end,
         case when r.source = 'meeting' then nullif(btrim(r.criteria->>'meeting_note'), '') else app.finder_public_summary(r.criteria) end,
         greatest(r.created_at, r.updated_at), coalesce(nullif(btrim(a.full_name), ''), 'TPG Agent'), a.phone,
         (cardinality(r.fine_types) > 0)::int + (cardinality(r.storeys) > 0)::int + r.lmc::int + (cardinality(r.zonings) > 0)::int
  from d r
  join public.allowlist a on a.email = r.who and a.status = 'active' and a.role in ('owner','admin','editor','agent')
  cross join u
  where r.who is distinct from (select email from me)
    and p_kind in ('WTB','WTR') and r.kind = p_kind
    and length(btrim(p_area)) between 1 and 120 and p_price > 0
    and case p_top
      when 'residential' then r.category = 'residential' and (nullif(p_group, '') is null or p_group = any (r.property_types))
      when 'industry' then r.category = 'industry' and 'Industry' = any (r.property_types)
      when 'commercial' then r.category = 'industry' and (case when u.com_group is null then r.property_types && array['Commercial','Business Takeover']
                                                             else u.com_group = any (r.property_types) end)
      when 'land' then r.category = 'industry' and 'Land' = any (r.property_types)
      else false end
    and (cardinality(r.fine_types) = 0 or coalesce(u.fine = any (r.fine_types), false))
    and (cardinality(r.storeys) = 0 or coalesce(p_storey = any (r.storeys), false))
    and (not r.lmc or coalesce(p_lmc, false))
    and (cardinality(r.zonings) = 0 or coalesce(u.zon = any (r.zonings), false))
    and exists (select 1 from unnest(r.areas) as area(name)
                where lower(regexp_replace(btrim(area.name), '\s+', ' ', 'g')) = lower(regexp_replace(btrim(p_area), '\s+', ' ', 'g')))
    and (r.price_min is null or r.price_min <= p_price)
    and (r.price_max is null or r.price_max >= p_price)
  order by 25 desc, (r.source = 'meeting') desc, greatest(r.created_at, r.updated_at) desc, r.id
  limit 100
$function$
;


