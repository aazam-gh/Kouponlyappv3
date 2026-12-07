begin;

alter table public.couponly_verification_requests
  add column applicant_id uuid references auth.users(id) on delete set null,
  add column decision_email_pending boolean not null default false;

create index couponly_verification_applicant_idx
  on public.couponly_verification_requests (applicant_id, submitted_at desc)
  where applicant_id is not null;

-- Existing verified student records retain access.
create or replace function public.kouponly_has_verified_email(p_uid uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select exists (
    select 1 from auth.users u join public.couponly_students s on s.id=u.id
    where u.id=p_uid and not coalesce(u.is_anonymous,false)
      and u.email_confirmed_at is not null and s.verification_status='verified'
  );
$$;

create or replace function public.kouponly_student_email_allowed()
returns boolean language sql stable security definer set search_path='' as $$
  select public.kouponly_is_benefits_admin() or public.kouponly_has_verified_email(auth.uid());
$$;

create or replace function public.kouponly_guard_student_email()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if not exists (
    select 1 from auth.users
    where id=new.id and lower(trim(email))=lower(trim(new.email))
      and email_confirmed_at is not null and not coalesce(is_anonymous,false)
  ) then
    raise exception 'A confirmed email matching the account is required' using errcode='42501';
  end if;
  if tg_op='INSERT' and coalesce(auth.role(),'') in ('anon','authenticated')
    and not exists (select 1 from public.couponly_students where id=new.id) then
    raise exception 'Student verification approval is required' using errcode='42501';
  end if;
  return new;
end $$;

create or replace function public.kouponly_ensure_free_month(p_uid uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare sub uuid; period uuid;
  month_start timestamptz := date_trunc('month',now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';
  month_end timestamptz := (date_trunc('month',now() at time zone 'Asia/Kolkata')+interval '1 month') at time zone 'Asia/Kolkata';
begin
  if not public.kouponly_has_verified_email(p_uid) then
    raise exception 'Student verification approval is required' using errcode='42501';
  end if;
  perform public.kouponly_lock_account(p_uid);
  insert into public.kouponly_subscriptions(user_id,plan_id,provider,provider_subscription_id)
    values(p_uid,'free_mvp','free_mvp',p_uid::text) on conflict(provider,provider_subscription_id) do nothing;
  select id into sub from public.kouponly_subscriptions where user_id=p_uid and provider='free_mvp';
  insert into public.kouponly_subscription_periods(user_id,subscription_id,provider_period_key,starts_at,ends_at)
    values(p_uid,sub,to_char(month_start at time zone 'Asia/Kolkata','YYYY-MM'),month_start,month_end)
    on conflict(subscription_id,provider_period_key) do nothing;
  select id into period from public.kouponly_subscription_periods where subscription_id=sub and starts_at=month_start and revoked_at is null;
  if period is null then raise exception 'Account access unavailable'; end if;
  insert into public.kouponly_coupon_rounds(user_id,period_id,round_number) values(p_uid,period,0) on conflict(period_id,round_number) do nothing;
  return period;
end $$;


-- The old endpoint cannot create an unbound request or mark one approved.
revoke execute on function public.couponly_submit_verification_request(text,text,text,text,jsonb) from public,anon,authenticated,service_role;
revoke execute on function public.couponly_review_verification_request(uuid,text,text) from public,anon,authenticated,service_role;

create or replace function public.couponly_get_verification_status(p_request_id uuid,p_status_token text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.couponly_verification_requests%rowtype;
begin
  select * into r from public.couponly_verification_requests where id=p_request_id;
  if not found or p_status_token is null or r.status_token_hash is distinct from encode(extensions.digest(p_status_token,'sha256'),'hex') then raise exception 'Invalid status token' using errcode='42501'; end if;
  return jsonb_build_object('status',r.status,'requestId',r.id,'rejectionReason',r.rejection_reason,'role',r.requested_role);
end $$;
create or replace function public.couponly_cancel_verification_request(p_request_id uuid,p_status_token text)
returns void language plpgsql security definer set search_path='' as $$
declare r public.couponly_verification_requests%rowtype;
begin
  select * into r from public.couponly_verification_requests where id=p_request_id for update;
  if not found or p_status_token is null or r.status_token_hash is distinct from encode(extensions.digest(p_status_token,'sha256'),'hex') then raise exception 'Invalid status token' using errcode='42501'; end if;
  if r.status<>'pending' then raise exception 'Only pending requests can be cancelled' using errcode='55000'; end if;
  update public.couponly_verification_requests set status='cancelled',updated_at=now() where id=p_request_id;
end $$;

create function public.kouponly_decide_student_verification(
  p_request_id uuid, p_actor uuid, p_decision text, p_reason text, p_applicant uuid
) returns void language plpgsql security definer set search_path='' as $$
declare
  req public.couponly_verification_requests%rowtype;
  applicant uuid;
  profile jsonb;
begin
  if not exists (select 1 from public.couponly_user_roles where user_id=p_actor and role='admin') then
    raise exception 'Admin access required' using errcode='42501';
  end if;
  if p_decision is null or p_decision not in ('approved','rejected') then
    raise exception 'Invalid review decision' using errcode='22023';
  end if;
  select * into strict req from public.couponly_verification_requests where id=p_request_id for update;
  if req.status=p_decision then return; end if;
  if req.status<>'pending' or req.expires_at<=now() then
    raise exception 'This request can no longer be reviewed' using errcode='55000';
  end if;

  if p_decision='approved' then
    applicant := coalesce(req.applicant_id,p_applicant);
    if req.id_image_path is null or applicant is null or not exists (
      select 1 from auth.users
      where id=applicant and lower(email)=lower(req.email)
        and email_confirmed_at is not null and not coalesce(is_anonymous,false)
    ) then
      raise exception 'A document and confirmed applicant email are required' using errcode='42501';
    end if;
    profile := jsonb_strip_nulls(jsonb_build_object(
      'uid',applicant,'email',req.email,'firstName',coalesce(req.details->>'firstName',''),
      'lastName',coalesce(req.details->>'lastName',''),'dob',req.details->>'dob',
      'phone',req.details->>'phone','accountRole','student','role','student'
    ));
    insert into public.couponly_students(id,email,first_name,last_name,account_role,verification_status,profile)
    values(applicant,req.email,profile->>'firstName',profile->>'lastName','student','verified',profile)
    on conflict (id) do update set verification_status='verified';
  end if;

  update public.couponly_verification_requests
  set status=p_decision, student_id=case when p_decision='approved' then applicant else student_id end,
      rejection_reason=case when p_decision='rejected' then nullif(left(trim(p_reason),500),'') end,
      reviewed_by=p_actor, reviewed_at=now(), updated_at=now(), decision_email_pending=true
  where id=req.id;
  insert into public.couponly_admin_audit_log(actor_id,action,entity_type,entity_id,details)
  values(p_actor,p_decision,'verification_request',req.id::text,jsonb_build_object('studentId',applicant));
end $$;

revoke all on function public.kouponly_decide_student_verification(uuid,uuid,text,text,uuid) from public,anon,authenticated;
grant execute on function public.kouponly_decide_student_verification(uuid,uuid,text,text,uuid) to service_role;

-- Use enrollment approval for the eligibility column in the admin directory.
do $$
declare definition text := pg_get_functiondef('public.kouponly_admin_students(text,integer,integer,uuid,text)'::regprocedure);
begin
  execute replace(definition, 'public.kouponly_school_email(u.email) and u.email_confirmed_at is not null as eligible',
    'public.kouponly_has_verified_email(u.id) as eligible');
end $$;

notify pgrst,'reload schema';
commit;
