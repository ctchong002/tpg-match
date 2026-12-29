-- TA-56 meeting check-in finish, 2026-12-29
-- 1) owner/admin list of 2026 test check-ins
-- 2) test_mode flag so the portal can label test mode until 2027-01-01 MYT
-- 3) late joiners: active member missing from an open formal weekly roster is added on check-in;
--    owner/admin can add an active member while correcting a closed meeting
-- Does not change fines, time windows, listings, or matching.

create function tpg_meeting_private.admin_test_checkins()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  rows jsonb;
begin
  if auth.uid() is null or coalesce(public.meeting_hub_role(), '') not in ('owner','admin') then
    raise exception 'Attendance Admin access required' using errcode = '42501';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
      'id', ranked.id,
      'at', ranked.checked_in_at,
      'name', ranked.name,
      'first_of_day', ranked.first_of_day
    ) order by ranked.checked_in_at desc, ranked.id desc), '[]'::jsonb)
  into rows
  from (
    select t.id, t.checked_in_at,
      coalesce(nullif(btrim(p.full_name), ''), nullif(btrim(a.full_name), ''), p.email, a.email, t.agent_id::text) as name,
      t.checked_in_at = min(t.checked_in_at) over (
        partition by t.agent_id, (t.checked_in_at at time zone 'Asia/Kuala_Lumpur')::date
      ) as first_of_day
    from tpg_meeting_private.test_checkins t
    left join public.profiles p on p.id = t.agent_id
    left join public.allowlist a on lower(a.email) = lower(p.email)
  ) ranked;

  return jsonb_build_object(
    'test_mode', ((now() at time zone 'Asia/Kuala_Lumpur')::date < date '2027-01-01'),
    'rows', rows
  );
end;
$$;

revoke all on function tpg_meeting_private.admin_test_checkins() from public, anon;
grant execute on function tpg_meeting_private.admin_test_checkins() to authenticated;

create function public.admin_test_checkins()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select tpg_meeting_private.admin_test_checkins()
$$;

revoke all on function public.admin_test_checkins() from public, anon;
grant execute on function public.admin_test_checkins() to authenticated;

CREATE OR REPLACE FUNCTION tpg_meeting_private.my_meeting_attendance()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  member_email text;
  member_role text;
  counts jsonb;
  history jsonb;
  current_session jsonb;
begin
  select lower(a.email), a.role::text into member_email, member_role
  from public.my_access() a
  where auth.uid() is not null and a.status::text = 'active'
    and a.role::text in ('owner','admin','editor','agent')
  limit 1;
  if member_email is null then
    raise exception 'Active Agent access required' using errcode = '42501';
  end if;

  select jsonb_build_object('total',count(*) filter(where status<>'excused'),
      'attended',count(*) filter(where status in ('present','late')),
      'missed',count(*) filter(where status='absent'),
      'percent',round(100.0*count(*) filter(where status in ('present','late')) /
        nullif(count(*) filter(where status<>'excused'),0)))
    into counts
    from tpg_meeting_private.attendance_outcomes
    where email=member_email and confirmed_at is not null
      and day>=date_trunc('year',now() at time zone 'Asia/Kuala_Lumpur')::date;
  select coalesce(jsonb_agg(to_jsonb(recent) order by recent.meeting_day desc),'[]')
    into history
    from (
      select s.title,s.meeting_day,s.closes_at,r.checked_in_at,
        coalesce(case when o.confirmed_at is not null then o.status end,
          case when s.closes_at<=now() then 'review' else 'open' end) final_status
      from public.meeting_checkin_roster r join public.meeting_checkin_sessions s on s.id=r.session_id
      left join tpg_meeting_private.attendance_review v on v.day=s.meeting_day
      left join tpg_meeting_private.attendance_outcomes o on o.session_id=r.session_id and o.email=r.email
      where r.email=member_email and not coalesce(v.cancelled,false)
      order by s.meeting_day desc limit 30
    ) recent;

  if member_role in ('owner','admin') then
    select jsonb_build_object('id', s.id, 'title', s.title, 'closes_at', s.closes_at,
      'token', case when s.closes_at > now() then s.token end,
      'roster', coalesce((select jsonb_agg(jsonb_build_object('name', r.name, 'email', r.email,
        'checked_in_at', r.checked_in_at) order by r.name, r.email)
        from public.meeting_checkin_roster r where r.session_id = s.id), '[]'))
    into current_session
    from public.meeting_checkin_sessions s
    where s.meeting_day = (now() at time zone 'Asia/Kuala_Lumpur')::date
      and not exists(select 1 from tpg_meeting_private.attendance_review v where v.day=s.meeting_day and v.cancelled);
  end if;

  return jsonb_build_object('summary', counts, 'history', history, 'host_session', current_session,
    'test_mode', ((now() at time zone 'Asia/Kuala_Lumpur')::date < date '2027-01-01'),
    'team_total', (select count(*) from public.meeting_checkin_sessions s where s.closes_at <= now() and s.weekly and s.meeting_day>=date_trunc('year',now() at time zone 'Asia/Kuala_Lumpur')::date
      and not exists(select 1 from tpg_meeting_private.attendance_review v where v.day=s.meeting_day and v.cancelled)));
end;
$function$;

CREATE OR REPLACE FUNCTION tpg_meeting_private.submit_weekly_checkin()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  member_id uuid := auth.uid();
  checked_at timestamptz := clock_timestamp();
  local_at timestamp := checked_at at time zone 'Asia/Kuala_Lumpur';
  local_day date := local_at::date;
  first_checkin timestamptz;
  receipt jsonb;
  session_token uuid;
  testing boolean := local_day < date '2027-01-01';
begin
  if member_id is null or coalesce(public.meeting_hub_role(), '') not in ('owner','admin','editor','agent') then
    raise exception 'Active Agent access required' using errcode = '42501';
  end if;

  if testing then
    perform pg_advisory_xact_lock(hashtextextended(member_id::text || '/' || local_day::text, 149527));
    select t.checked_in_at into first_checkin from tpg_meeting_private.test_checkins t
    where t.agent_id = member_id
      and t.checked_in_at >= (local_day::timestamp at time zone 'Asia/Kuala_Lumpur')
      and t.checked_in_at < ((local_day + 1)::timestamp at time zone 'Asia/Kuala_Lumpur')
    order by t.checked_in_at, t.id limit 1;
    if first_checkin is null then
      insert into tpg_meeting_private.test_checkins(agent_id, checked_in_at) values (member_id, checked_at);
      receipt := jsonb_build_object('status', 'checked_in', 'at', checked_at);
    else
      receipt := jsonb_build_object('status', 'already_checked_in', 'at', first_checkin);
    end if;
  else
    if extract(isodow from local_day) <> 2 then
      return jsonb_build_object('status', 'unavailable', 'test_mode', false);
    end if;
    -- Session creation enforces Tuesday 07:00–12:00. An existing session
    -- can still return its prior receipt after noon, but accepts no new scans.
    perform tpg_meeting_private.ensure_weekly_checkin(checked_at);
    select s.token into session_token from public.meeting_checkin_sessions s
    where s.meeting_day = local_day and s.weekly;
    if session_token is null then return jsonb_build_object('status', 'closed', 'test_mode', false); end if;
    receipt := tpg_meeting_private.submit_meeting_checkin(session_token);
  end if;

  if receipt ? 'at' then
    return receipt || jsonb_build_object('late',
      ((receipt->>'at')::timestamptz at time zone 'Asia/Kuala_Lumpur')::time >= time '10:31',
      'test_mode', testing);
  end if;
  return receipt || jsonb_build_object('test_mode', testing);
end;
$function$;

CREATE OR REPLACE FUNCTION tpg_meeting_private.submit_meeting_checkin(p_token uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  member_email text;
  member_name text;
  entry public.meeting_checkin_sessions;
  first_checkin timestamptz;
  checked_at timestamptz;
  on_roster boolean;
begin
  select lower(a.email), coalesce(nullif(btrim(a.full_name), ''), lower(a.email))
    into member_email, member_name
  from public.my_access() a
  where auth.uid() is not null and a.status::text = 'active'
    and a.role::text in ('owner','admin','editor','agent')
  limit 1;
  if member_email is null then
    raise exception 'Active Agent access required' using errcode = '42501';
  end if;

  select * into entry from public.meeting_checkin_sessions s where s.token = p_token;
  if not found then return jsonb_build_object('status', 'unavailable'); end if;
  if entry.weekly and entry.meeting_day >= date '2027-01-01' then
    perform tpg_meeting_private.lock_attendance_day(entry.meeting_day);
    if exists(select 1 from tpg_meeting_private.attendance_review where day=entry.meeting_day and cancelled) then
      return jsonb_build_object('status','unavailable');
    end if;
  end if;
  select * into entry from public.meeting_checkin_sessions s where s.token=p_token for share;
  if not found then return jsonb_build_object('status','unavailable'); end if;
  select r.checked_in_at, true into first_checkin, on_roster from public.meeting_checkin_roster r
  where r.session_id = entry.id and r.email = member_email for update;
  if not coalesce(on_roster, false) then
    -- Late joiner: active member added after the Tuesday 07:00 roster, only while a formal weekly window is open.
    checked_at := clock_timestamp();
    if entry.weekly and entry.meeting_day >= date '2027-01-01'
       and checked_at >= entry.opens_at and checked_at < entry.closes_at then
      insert into public.meeting_checkin_roster(session_id, email, name)
      values (entry.id, member_email, member_name)
      on conflict (session_id, email) do nothing;
      select r.checked_in_at, true into first_checkin, on_roster from public.meeting_checkin_roster r
      where r.session_id = entry.id and r.email = member_email for update;
    end if;
    if not coalesce(on_roster, false) then
      return jsonb_build_object('status', 'unavailable');
    end if;
  end if;

  if first_checkin is not null then
    return jsonb_build_object('status', 'already_checked_in', 'at', first_checkin);
  end if;
  checked_at := clock_timestamp();
  if checked_at < entry.opens_at or checked_at >= entry.closes_at then
    return jsonb_build_object('status', 'closed');
  end if;

  update public.meeting_checkin_roster
  set checked_in_at = checked_at where session_id = entry.id and email = member_email;
  return jsonb_build_object('status', 'checked_in', 'at', checked_at);
end;
$function$;

CREATE OR REPLACE FUNCTION tpg_meeting_private.manage_attendance(p_action text, p_day date, p_email text, p_status text, p_note text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare entry public.meeting_checkin_sessions; selected date; report jsonb; member_email text; target_email text; target_name text;
begin
  if auth.uid() is null or coalesce(public.meeting_hub_role(),'') not in ('owner','admin','editor','agent') then
    raise exception 'Active member required' using errcode='42501';
  end if;

  if p_action='mine' then
    select lower(a.email) into member_email from public.my_access() a where a.status::text='active' limit 1;
    selected:=(now() at time zone 'Asia/Kuala_Lumpur')::date;
    return (select jsonb_build_object('year',extract(year from selected),'count',count(*),
        'history',coalesce(jsonb_agg(day order by day desc),'[]'::jsonb))
      from tpg_meeting_private.attendance_outcomes
      where email=member_email and status='absent' and confirmed_at is not null
        and day>=date_trunc('year',selected::timestamp)::date and day<=selected);
  end if;

  if coalesce(public.meeting_hub_role(),'') not in ('owner','admin') then
    raise exception 'Attendance Admin access required' using errcode='42501';
  end if;

  if p_action='read' then
    select coalesce(p_day,max(o.day)) into selected from tpg_meeting_private.attendance_outcomes o;
    select jsonb_build_object('day',selected,'confirmed',max(o.confirmed_at) is not null,
      'rows',jsonb_agg(jsonb_build_object('name',o.name,'email',o.email,'status',o.status,'at',o.checked_in_at,
        'note',o.note,'fine',case o.status when 'late' then 30 when 'absent' then 150 else 0 end,
        'annual', (select count(*) from tpg_meeting_private.attendance_outcomes y
          where y.email=o.email and y.status='absent' and y.day between date_trunc('year',selected::timestamp)::date and selected
            and (y.confirmed_at is not null or y.day=selected))) order by lower(o.name),o.email))
      into report from tpg_meeting_private.attendance_outcomes o where o.day=selected having count(*)>0;
    return jsonb_build_object('report',report,
      'dates',(select coalesce(jsonb_agg(day order by day desc),'[]'::jsonb) from (select distinct day from tpg_meeting_private.attendance_outcomes) d),
      'cancelled',(select coalesce(jsonb_agg(jsonb_build_object('day',day,'reason',reason) order by day),'[]'::jsonb)
        from tpg_meeting_private.attendance_review where cancelled),
      'addable', case when selected is null then '[]'::jsonb else (
        select coalesce(jsonb_agg(jsonb_build_object('email', lower(a.email),
          'name', coalesce(nullif(btrim(a.full_name), ''), lower(a.email))) order by lower(coalesce(nullif(btrim(a.full_name), ''), a.email)), lower(a.email)), '[]'::jsonb)
        from public.allowlist a
        join public.meeting_checkin_sessions s on s.meeting_day = selected and s.weekly
        where a.status = 'active' and a.role in ('owner','admin','editor','agent')
          and not exists (
            select 1 from public.meeting_checkin_roster r
            where r.session_id = s.id and r.email = lower(a.email)
          )
      ) end);
  end if;

  if p_day is null or p_day<date '2027-01-01' or extract(isodow from p_day)<>2 then
    raise exception 'Choose a Tuesday from 2027 onwards';
  end if;
  perform tpg_meeting_private.lock_attendance_day(p_day);
  insert into tpg_meeting_private.attendance_review(day) values(p_day) on conflict do nothing;
  if exists(select 1 from tpg_meeting_private.attendance_review where day=p_day and confirmed_at is not null) then
    if p_action='confirm' then return jsonb_build_object('saved',true); end if;
    raise exception 'This meeting has already been confirmed';
  end if;

  if p_action in ('cancel','restore') then
    if p_action='cancel' and nullif(btrim(p_note),'') is null then raise exception 'Enter a reason'; end if;
    if p_action='restore' and p_day<(now() at time zone 'Asia/Kuala_Lumpur')::date then
      raise exception 'Only upcoming cancelled meetings can be restored';
    end if;
    update tpg_meeting_private.attendance_review
      set cancelled=p_action='cancel', reason=left(btrim(p_note),500), changed_by=auth.uid()
      where day=p_day;
  else
    select * into entry from public.meeting_checkin_sessions where meeting_day=p_day and weekly and closes_at<=now();
    if not found or exists(select 1 from tpg_meeting_private.attendance_review where day=p_day and cancelled) then
      raise exception 'This meeting is unavailable for review';
    end if;

    if p_action='adjust' then
      if p_status is null or p_status not in ('present','late','absent','excused') or nullif(btrim(p_note),'') is null then
        raise exception 'Select a status and enter a reason';
      end if;
      target_email := lower(btrim(coalesce(p_email, '')));
      if target_email = '' then
        raise exception 'Choose a member';
      end if;
      if not exists (select 1 from public.meeting_checkin_roster r where r.session_id = entry.id and r.email = target_email) then
        select lower(a.email), coalesce(nullif(btrim(a.full_name), ''), lower(a.email))
          into target_email, target_name
        from public.allowlist a
        where lower(a.email) = lower(btrim(p_email))
          and a.status = 'active' and a.role in ('owner','admin','editor','agent')
        limit 1;
        if target_name is null then
          raise exception 'Only an active member can be added';
        end if;
        insert into public.meeting_checkin_roster(session_id, email, name)
        values (entry.id, target_email, target_name)
        on conflict (session_id, email) do nothing;
      end if;
      insert into tpg_meeting_private.attendance_adjustment(session_id,email,status,note)
      values(entry.id,target_email,p_status,left(btrim(p_note),500))
      on conflict(session_id,email) do update set status=excluded.status,note=excluded.note;
    elsif p_action='confirm' then
      if exists(select 1 from tpg_meeting_private.attendance_outcomes
                where day<p_day and confirmed_at is null and day>=date_trunc('year',p_day::timestamp)::date) then
        raise exception 'Review earlier meetings this year first';
      end if;
      update tpg_meeting_private.attendance_review set confirmed_at=now(),changed_by=auth.uid() where day=p_day;
      insert into public.notifications(user_id,kind,title,body,payload,email_status)
      select distinct p.id,'attendance_absence','缺席记录 · Meeting absence',
        p_day::text || ' · 本年度缺席 / Annual absences: ' || c.total || '/10' ||
        case when c.total>10 then ' · 超出上限 / Above limit'
             when c.total=10 then ' · 已达上限 / Limit reached'
             when c.total>=8 then ' · 接近上限 / Approaching limit' else '' end,
        jsonb_build_object('day',p_day,'annual',c.total),'skipped'
      from tpg_meeting_private.attendance_outcomes o
      join public.profiles p on lower(p.email)=o.email
      join public.allowlist a on lower(a.email)=o.email and a.status='active'
      cross join lateral (
        select count(*) total from tpg_meeting_private.attendance_outcomes y
        where y.email=o.email and y.status='absent' and y.confirmed_at is not null
          and y.day between date_trunc('year',p_day::timestamp)::date and p_day
      ) c
      where o.day=p_day and o.status='absent';
    else
      raise exception 'Unknown attendance action';
    end if;
  end if;

  insert into public.audit_log(actor_id,table_name,action,row_key,new_row)
  values(auth.uid(),'meeting_attendance','ATTENDANCE_'||upper(p_action),p_day::text,
    jsonb_build_object('email',p_email,'status',p_status,'note',left(p_note,500)));
  return jsonb_build_object('saved',true);
end $function$;
