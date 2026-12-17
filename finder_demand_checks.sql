-- Run as the database migration role. All test records are rolled back.
begin;
do $$
declare
  u uuid; other_agent uuid; admin_user uuid; rid uuid:=gen_random_uuid(); bad_id uuid:=gen_random_uuid();
  filters jsonb; saved jsonb; n int; listing public.listings; snap jsonb; denied boolean;
begin
  select p.id into u from public.profiles p join public.allowlist a on a.email=p.email
    where a.status='active' and a.role='agent' limit 1;
  select p.id into other_agent from public.profiles p join public.allowlist a on a.email=p.email
    where a.status='active' and a.role='agent' and p.id<>u limit 1;
  select p.id into admin_user from public.profiles p join public.allowlist a on a.email=p.email
    where a.status='active' and a.role in ('owner','admin') limit 1;
  assert u is not null and other_agent is not null and admin_user is not null,'Need real roles for permission checks';
  filters:=jsonb_build_object('kind','WTB','category','industry','property_types',jsonb_build_array('Industry'),
    'areas',jsonb_build_array('Kempas','Senai'),'fine_types','[]'::jsonb,'built_up_min',10000,
    'snapshot',jsonb_build_object('library','industry','cat','I','types',jsonb_build_array('C','S'),
      'groups','[]'::jsonb,'q','Kempas','kw','','q_phrase','','max_amp',400,'furnishing',''));
  perform set_config('request.jwt.claim.sub',u::text,true);
  execute 'set local role authenticated';
  saved:=public.create_finder_demand(rid,filters,'PRIVATE_QA_CLIENT_872','PRIVATE_QA_REMARK_872');
  assert (saved->>'created')::boolean,'First save must create one requirement';
  saved:=public.create_finder_demand(rid,filters,'PRIVATE_QA_CLIENT_872','PRIVATE_QA_REMARK_872');
  assert not (saved->>'created')::boolean,'Retry must be idempotent';
  select count(*) into n from public.requirements where id=rid;
  assert n=1,'Exactly one demand';
  assert exists(select 1 from public.requirements where id=rid and client_note is null and status='active'
    and source='portal' and areas @> array['Kempas','Senai'] and built_up_min=10000
    and title not like '%PRIVATE_QA%' and criteria::text not like '%PRIVATE_QA%'
    and expires_at between now()+interval '29 days' and now()+interval '31 days'), 'Public record / expiry / privacy incorrect';
  select count(*) into n from public.get_finder_private_notes(array[rid]);
  assert n=1,'Owner reads private note';
  perform public.set_finder_private_note(rid,'PRIVATE_QA_CLIENT_EDITED','PRIVATE_QA_REMARK_EDITED');
  assert exists(select 1 from public.get_finder_private_notes(array[rid]) where client_ref='PRIVATE_QA_CLIENT_EDITED'),'Private edit failed';
  denied:=false;
  begin perform public.create_finder_demand(rid,filters,'different retry','');
    exception when invalid_parameter_value then denied:=true; end;
  assert denied,'Changed request must not replace an existing save';
  denied:=false;
  begin perform public.create_finder_demand(bad_id,filters||jsonb_build_object('areas','[]'::jsonb),'','');
    exception when check_violation then denied:=true; end;
  assert denied and not exists(select 1 from public.requirements where id=bad_id),'Invalid save must roll back';
  saved:=public.create_finder_demand(bad_id,filters,'','');
  assert (saved->>'created')::boolean,'Client label is optional';
  assert exists(select 1 from public.get_finder_private_notes(array[bad_id]) where client_ref=''),'Blank label should be preserved';
  perform set_config('request.jwt.claim.sub',other_agent::text,true);
  select count(*) into n from public.get_finder_private_notes(array[rid]);
  assert n=0,'Other agent must not read private note through RPC';
  select count(*) into n from app.finder_private_notes where requirement_id=rid;
  assert n=0,'Other agent must not read private note directly';
  denied:=false;
  begin perform public.set_finder_private_note(rid,'not mine','');
    exception when insufficient_privilege then denied:=true; end;
  assert denied,'Other agent must not edit private note';
  perform set_config('request.jwt.claim.sub',admin_user::text,true);
  assert app.is_admin(),'Must actually test the admin role';
  assert exists(select 1 from public.requirements where id=rid),'Admin control: shared requirement is readable';
  select count(*) into n from public.get_finder_private_notes(array[rid]);
  assert n=0,'App admin must not read private note through RPC';
  select count(*) into n from app.finder_private_notes where requirement_id=rid;
  assert n=0,'App admin must not read private note directly';
  denied:=false;
  begin perform public.set_finder_private_note(rid,'admin override','');
    exception when insufficient_privilege then denied:=true; end;
  assert denied,'App admin must not edit another owner private note';
  execute 'reset role';
  assert not has_function_privilege('anon','public.create_finder_demand(uuid,jsonb,text,text)','execute'),'Anonymous create permission';
  assert not has_function_privilege('anon','public.get_finder_private_notes(uuid[])','execute'),'Anonymous read permission';
  assert not has_table_privilege('anon','app.finder_private_notes','select'),'Anonymous table permission';
  assert app.finder_search_norm('Tmn Ehsan Jaya')=' taman ehsan jaya ','Abbreviation normalization';
  assert strpos(app.finder_search_body(E'SiLC factory\nNearby:\nNusa Cemerlang\nAeon\n\nRM 10000'),'cemerlang')=0,'Connectivity must not become a location';
  assert strpos(app.finder_search_body(E'SiLC factory\nNear Nusa Cemerlang'),'silc')>0,'Keep the actual listing location';
  assert app.finder_filter_extras('{}',-1),'Existing demands must keep previous matching';
  select * into listing from public.listings where category='industry' and deleted_at is null
    and jsonb_array_length(rec->'ag')>0 and jsonb_array_length(rec->'ag'->0->2)>0 limit 1;
  assert listing.id is not null,'Need an industrial listing for real catalog checks';
  snap:=jsonb_build_object('library','industry','types',jsonb_build_array(listing.rec->>'t'),
    'groups',jsonb_build_array(listing.rec->'ag'->0->2->>0),'q','','kw','');
  assert app.finder_filter_extras(jsonb_build_object('finder_snapshot',snap),listing.id),'Saved subtype and group must match';
  assert not app.finder_filter_extras(jsonb_build_object('finder_snapshot',snap||jsonb_build_object('groups',jsonb_build_array('NONEXISTENT_QA_GROUP'))),listing.id),'Group cannot be dropped';
  assert not app.finder_filter_extras(jsonb_build_object('finder_snapshot',snap||jsonb_build_object('types',jsonb_build_array('NOT_A_TYPE'))),listing.id),'Subtype cannot be dropped';
  assert not app.finder_filter_extras(jsonb_build_object('finder_snapshot',snap||jsonb_build_object('q','NONEXISTENT_QA_KEYWORD')) ,listing.id),'Query cannot be dropped';
  select * into listing from public.listings where category='residential' and deleted_at is null limit 1;
  snap:=jsonb_build_object('library','residential','types','[]'::jsonb,'groups',jsonb_build_array(listing.rec->>21),
    'q',listing.rec->>18,'kw','','furnishing',listing.rec->>11);
  assert app.finder_filter_extras(jsonb_build_object('finder_snapshot',snap),listing.id),'Residential query, group, furnishing preserved';
  assert not app.finder_filter_extras(jsonb_build_object('finder_snapshot',snap||jsonb_build_object('furnishing','NOT_A_FURNISHING')),listing.id),'Residential furnishing strict';
end $$;
rollback;
select 'Finder saved-demand and real-role privacy checks passed; no test records retained' as result;
