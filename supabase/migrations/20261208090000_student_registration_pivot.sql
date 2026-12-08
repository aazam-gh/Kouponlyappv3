begin;

alter table public.couponly_students
  add column date_of_birth date,
  add column reverification_requested_at timestamptz,
  add column verification_method text check (verification_method in ('institutional_email','document'));
alter table public.couponly_verification_requests
  add column is_reverification boolean not null default false,
  add column documents jsonb not null default '[]',
  add column previous_request_ids uuid[] not null default '{}',
  add column rejection_reasons text[] not null default '{}',
  add column reviewer_comments text,
  add column rejected_account_id uuid,
  add column decision_push_tokens text[] not null default '{}';

update public.couponly_students s
set verification_method=case when exists (
  select 1 from public.couponly_verification_requests r
  where r.student_id=s.id and r.status in ('approved','profile_completed')
) then 'document' else 'institutional_email' end
where s.verification_status='verified';

insert into public.couponly_universities(id,name)
select seed.id,seed.name from (values
  ('rajagiri-engineering','Rajagiri School of Engineering and Technology'),
  ('rajagiri-business','Rajagiri Business School'),
  ('rajagiri-social-sciences','Rajagiri College of Social Sciences'),
  ('rajagiri-management','Rajagiri College of Management and Applied Sciences')
) seed(id,name)
where not exists(select 1 from public.couponly_universities u where lower(trim(u.name))=lower(seed.name))
on conflict do nothing;

create table public.kouponly_registration_drafts (
  id uuid primary key default gen_random_uuid(),
  secret_hash text not null,
  -- Keep expiring drafts available for storage cleanup if their account is deleted.
  reverification_student_id uuid,
  details jsonb not null,
  documents jsonb not null default '[]',
  otp_hash text,
  otp_expires_at timestamptz,
  processing_until timestamptz,
  expires_at timestamptz not null default now()+interval '2 hours',
  completed_request_id uuid references public.couponly_verification_requests(id) on delete cascade
);
create table public.kouponly_duplicate_registrations (
  id uuid primary key default gen_random_uuid(),
  details jsonb not null,
  matches jsonb not null,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null,
  comments text,
  resolution text check (resolution in ('confirmed','mistaken_name_match'))
);
revoke all on public.couponly_verification_requests from anon,authenticated;
do $$
begin
  if to_regclass('public.kouponly_verification_requests') is not null then
    revoke all on public.kouponly_verification_requests from anon,authenticated;
  end if;
end $$;

alter table public.kouponly_registration_drafts enable row level security;
alter table public.kouponly_duplicate_registrations enable row level security;
revoke all on public.kouponly_registration_drafts,public.kouponly_duplicate_registrations from public,anon,authenticated;
grant select,insert,update,delete on public.kouponly_registration_drafts,public.kouponly_duplicate_registrations to service_role;
create index kouponly_registration_draft_expiry on public.kouponly_registration_drafts(expires_at);
create index kouponly_duplicate_attempt_time on public.kouponly_duplicate_registrations(created_at desc);

drop policy if exists kouponly_student_doc_owner_insert on storage.objects;
drop policy if exists kouponly_student_doc_owner_read on storage.objects;
drop policy if exists kouponly_student_doc_admin_delete on storage.objects;
update storage.buckets set public=false,file_size_limit=5242880,
  allowed_mime_types=array['image/jpeg','image/png','image/heic','application/pdf']
where id='kouponly-student-documents';

create function public.kouponly_identity_phone(value text)
returns text language sql immutable set search_path='' as $$
  select case when cleaned like '00%' then substr(cleaned,3)
    when length(cleaned)=10 and trim(value) not like '+%' then '91'||cleaned else cleaned end
  from (select regexp_replace(coalesce(value,''),'[^0-9]','','g') as cleaned) x;
$$;
create function public.kouponly_identity_name(value text)
returns text language sql immutable set search_path='' as $$
  select lower(trim(regexp_replace(normalize(coalesce(value,''),NFKC),'[[:space:]]+',' ','g')));
$$;

-- One transaction lock also covers changes from the admin directory and profile editor.
create function public.kouponly_registration_matches(details jsonb, excluded uuid default null)
returns jsonb language sql stable security definer set search_path='' as $$
  with identities as (
    select s.id, lower(trim(coalesce(s.email,u.email))) email, lower(trim(u.email)) auth_email,
      concat_ws(' ',s.first_name,s.last_name) name, p.full_name profile_name,
      coalesce(nullif(s.phone,''),nullif(p.mobile,''),s.profile->>'phone') phone, u.phone auth_phone,
      s.profile->>'fullName' registered_name,
      coalesce(s.date_of_birth::text,p.date_of_birth::text,s.profile->>'dob') dob
    from public.couponly_students s join auth.users u on u.id=s.id
    left join public.profiles p on p.user_id=s.id
    where s.id is distinct from excluded
  ), matches as (
    select id,name,email,array_remove(array[
      case when $1->>'email' in (email,auth_email) then 'email' end,
      case when nullif(public.kouponly_identity_phone($1->>'phone'),'') in (
        public.kouponly_identity_phone(phone),public.kouponly_identity_phone(auth_phone)
      ) then 'phone' end,
      case when $1->>'dob'=dob and public.kouponly_identity_name($1->>'fullName') in (
        public.kouponly_identity_name(name),public.kouponly_identity_name(profile_name),public.kouponly_identity_name(registered_name)
      ) and not exists (
        select 1 from public.kouponly_duplicate_registrations a
        where a.resolution='mistaken_name_match' and a.details->>'email'=$1->>'email'
          and a.details->>'phone'=$1->>'phone' and a.details->>'dob'=$1->>'dob'
          and public.kouponly_identity_name(a.details->>'fullName')=public.kouponly_identity_name($1->>'fullName')
          and a.matches @> jsonb_build_array(jsonb_build_object('accountId',identities.id))
      ) then 'name_and_date_of_birth' end
    ],null) reasons from identities
    union all
    select r.applicant_id,concat_ws(' ',r.details->>'firstName',r.details->>'lastName'),r.email,
      array_remove(array[
        case when lower(trim(r.email))=$1->>'email' then 'email' end,
        case when nullif(public.kouponly_identity_phone($1->>'phone'),'')=public.kouponly_identity_phone(r.details->>'phone') then 'phone' end,
        case when $1->>'dob'=r.details->>'dob' and public.kouponly_identity_name($1->>'fullName')=
          public.kouponly_identity_name(concat_ws(' ',r.details->>'firstName',r.details->>'lastName'))
          and not exists(select 1 from public.kouponly_duplicate_registrations a
            where a.resolution='mistaken_name_match' and a.details->>'email'=$1->>'email' and a.details->>'phone'=$1->>'phone'
              and a.details->>'dob'=$1->>'dob' and public.kouponly_identity_name(a.details->>'fullName')=public.kouponly_identity_name($1->>'fullName')
              and a.matches @> jsonb_build_array(jsonb_build_object('accountId',r.applicant_id)))
          then 'name_and_date_of_birth' end
      ],null)
    from public.couponly_verification_requests r
    where r.status in ('pending','approving') and r.student_id is null and (excluded is null or r.applicant_id is distinct from excluded)
  )
  select coalesce(jsonb_agg(jsonb_build_object('accountId',id,'name',name,'email',email,'reasons',reasons)),'[]')
  from matches where cardinality(reasons)>0;
$$;

create function public.kouponly_guard_linked_contacts()
returns trigger language plpgsql security definer set search_path='' as $$
declare student_id uuid; phone text; email text;
begin
  if tg_table_schema='auth' then
    if not exists (select 1 from public.couponly_students where id=new.id) then return new; end if;
    student_id:=new.id;
    if new.email is distinct from old.email then email:=lower(trim(new.email)); end if;
    if new.phone is distinct from old.phone then phone:=new.phone; end if;
  elsif tg_table_name='profiles' then
    if not exists (select 1 from public.couponly_students where id=new.user_id) then return new; end if;
    if tg_op='UPDATE' and new.mobile is not distinct from old.mobile then return new; end if;
    student_id:=new.user_id; phone:=new.mobile;
  else
    if tg_op='UPDATE' and (new.email,new.phone,new.profile->>'phone') is not distinct from (old.email,old.phone,old.profile->>'phone') then return new; end if;
    student_id:=new.id;
    if tg_op='INSERT' or new.email is distinct from old.email then email:=lower(trim(new.email)); end if;
    if tg_op='UPDATE' and new.phone is distinct from old.phone then
      new.profile:=coalesce(new.profile,'{}')||jsonb_build_object('phone',new.phone);
    end if;
    if tg_op='INSERT' or (new.phone,new.profile->>'phone') is distinct from (old.phone,old.profile->>'phone') then
      phone:=coalesce(nullif(new.phone,''),new.profile->>'phone');
    end if;
  end if;
  perform pg_advisory_xact_lock(71244832);
  if public.kouponly_registration_matches(jsonb_build_object('email',email,'phone',phone),student_id)<>'[]' then
    raise exception 'That contact information is already linked to another account' using errcode='23505';
  end if;
  return new;
end $$;
create trigger kouponly_linked_student_contacts before insert or update of email,phone,profile on public.couponly_students
for each row execute function public.kouponly_guard_linked_contacts();
create trigger kouponly_linked_profile_phone before update of mobile on public.profiles
for each row execute function public.kouponly_guard_linked_contacts();
create trigger kouponly_linked_auth_contacts before update of email,phone on auth.users
for each row when (old.email is distinct from new.email or old.phone is distinct from new.phone)
execute function public.kouponly_guard_linked_contacts();

create function public.kouponly_sync_confirmed_email()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  update public.couponly_students set email=lower(trim(new.email))
  where id=new.id and email is distinct from lower(trim(new.email));
  return new;
end $$;
create trigger kouponly_sync_confirmed_email after update of email,email_confirmed_at on auth.users
for each row when (new.email_confirmed_at is not null and new.email is not null and
  (old.email is distinct from new.email or old.email_confirmed_at is distinct from new.email_confirmed_at))
execute function public.kouponly_sync_confirmed_email();

create function public.kouponly_registration_auth_user(p_email text)
returns uuid language sql stable security definer set search_path='' as $$
  select id from auth.users where lower(trim(email))=p_email and not coalesce(is_anonymous,false) limit 1;
$$;

create function public.kouponly_registration_check(p_details jsonb,p_excluded uuid default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare matches jsonb;
begin
  if not exists (select 1 from public.couponly_universities where id=p_details->>'universityId' and active for share) then
    raise exception 'Select an enabled college or university';
  end if;
  matches:=public.kouponly_registration_matches(p_details,p_excluded);
  if matches='[]' then return true; end if;
  insert into public.kouponly_duplicate_registrations(details,matches) values(p_details,matches);
  return false;
end $$;

create function public.kouponly_add_registration_document(p_draft uuid,p_document jsonb)
returns boolean language sql security definer set search_path='' as $$
  update public.kouponly_registration_drafts
  set documents=documents||jsonb_build_array(p_document)
  where id=p_draft and expires_at>now() and otp_hash is null and jsonb_array_length(documents)<5
  returning true;
$$;

create function public.kouponly_claim_registration(p_draft uuid,p_otp_hash text)
returns text language plpgsql security definer set search_path='' as $$
declare d public.kouponly_registration_drafts%rowtype;
begin
  perform pg_advisory_xact_lock(71244832);
  select * into strict d from public.kouponly_registration_drafts where id=p_draft for update;
  if d.expires_at<=now() or coalesce(d.otp_expires_at<=now(),true) or d.otp_hash is distinct from p_otp_hash then
    raise exception 'The verification code has expired or is incorrect' using errcode='22023';
  end if;
  if d.completed_request_id is not null then return 'completed'; end if;
  if not public.kouponly_registration_check(d.details,d.reverification_student_id) then return 'duplicate'; end if;
  if exists(select 1 from public.kouponly_registration_drafts other
      where other.processing_until>now() and other.completed_request_id is null
      and (other.id=d.id or other.details->>'email'=d.details->>'email' or
        public.kouponly_identity_phone(other.details->>'phone')=public.kouponly_identity_phone(d.details->>'phone') or
        (other.details->>'dob'=d.details->>'dob' and
        public.kouponly_identity_name(other.details->>'fullName')=public.kouponly_identity_name(d.details->>'fullName'))))
  then return 'busy'; end if;
  update public.kouponly_registration_drafts set processing_until=now()+interval '2 minutes' where id=d.id;
  return 'claimed';
end $$;

create function public.kouponly_discard_registration_identity(p_draft uuid)
returns void language sql security definer set search_path='' as $$
  delete from auth.users u
  where u.raw_app_meta_data->>'student_registration_draft'=p_draft::text
    and not exists(select 1 from public.couponly_students s where s.id=u.id)
    and not exists(select 1 from public.couponly_user_roles r where r.user_id=u.id)
    and not exists(select 1 from public.couponly_verification_requests r where r.applicant_id=u.id or r.student_id=u.id);
$$;

create function public.kouponly_finish_registration(p_draft uuid,p_user uuid,p_otp_hash text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare d public.kouponly_registration_drafts%rowtype; req uuid; history uuid[]; birth date;
begin
  perform pg_advisory_xact_lock(71244832);
  select * into strict d from public.kouponly_registration_drafts where id=p_draft for update;
  if d.expires_at<=now() or coalesce(d.otp_expires_at<=now(),true) or d.otp_hash is distinct from p_otp_hash then
    raise exception 'The verification code has expired or is incorrect' using errcode='22023';
  end if;
  if d.completed_request_id is not null then
    if not exists(select 1 from public.kouponly_verification_requests where id=d.completed_request_id and student_id=p_user)
      then raise exception 'This application is no longer active'; end if;
    return jsonb_build_object('requestId',d.completed_request_id,'studentId',p_user);
  end if;
  if coalesce(d.processing_until<=now(),true) then raise exception 'Confirm your email code again'; end if;
  if jsonb_array_length(d.documents) not between 1 and 5 then raise exception 'Upload one to five documents'; end if;
  if not public.kouponly_registration_check(d.details,d.reverification_student_id) then return jsonb_build_object('duplicate',true); end if;
  birth:=(d.details->>'dob')::date;
  if birth is null or coalesce(length(trim(d.details->>'fullName')),0) not between 2 and 160 or birth>(current_date-interval '18 years')::date or birth<date '1900-01-01'
    or not coalesce((d.details->>'phone') ~ '^\+[1-9][0-9]{7,14}$',false)
    or not exists(select 1 from auth.users where id=p_user and lower(trim(email))=d.details->>'email'
      and email_confirmed_at is not null and not coalesce(is_anonymous,false))
    or exists(select 1 from public.couponly_user_roles where user_id=p_user) then
    raise exception 'Registration details or confirmed email are invalid';
  end if;
  select coalesce(array_agg(id),'{}') into history from public.couponly_verification_requests
  where status='rejected' and (lower(email)=d.details->>'email' or
    public.kouponly_identity_phone(details->>'phone')=public.kouponly_identity_phone(d.details->>'phone') or
    (details->>'dob'=d.details->>'dob' and public.kouponly_identity_name(coalesce(details->>'fullName',
      concat_ws(' ',details->>'firstName',details->>'lastName')))=public.kouponly_identity_name(d.details->>'fullName')));
  if d.reverification_student_id is not null then
    if p_user is distinct from d.reverification_student_id then raise exception 'The account changed'; end if;
    update public.couponly_students set verification_status='pending'
    where id=p_user and verification_status='revoked' and reverification_requested_at is not null;
    if not found then raise exception 'Additional verification has not been requested'; end if;
  else
    insert into public.couponly_students(id,email,first_name,last_name,phone,university_id,date_of_birth,profile,verification_status,verification_method)
      values(p_user,d.details->>'email',d.details->>'firstName',d.details->>'lastName',d.details->>'phone',
        d.details->>'universityId',birth,d.details,'pending','document');
  end if;
  insert into public.couponly_verification_requests(email,student_id,applicant_id,details,documents,expires_at,
    previous_request_ids,status_token_hash,is_reverification)
    values(d.details->>'email',p_user,p_user,d.details,d.documents,null,history,d.secret_hash,d.reverification_student_id is not null)
    returning id into req;
  update public.kouponly_registration_drafts set completed_request_id=req,processing_until=null where id=p_draft;
  return jsonb_build_object('requestId',req,'studentId',p_user);
end $$;

create or replace function public.couponly_cancel_verification_request(p_request_id uuid,p_status_token text)
returns void language plpgsql security definer set search_path='' as $$
begin
  update public.couponly_verification_requests set status='cancelled',updated_at=now()
  where id=p_request_id and student_id is null and status='pending'
    and status_token_hash=encode(extensions.digest(p_status_token,'sha256'),'hex');
  if not found then raise exception 'This request cannot be cancelled' using errcode='42501'; end if;
end $$;

alter function public.kouponly_decide_student_verification(uuid,uuid,text,text,uuid) rename to kouponly_decide_legacy_verification;
revoke execute on function public.kouponly_decide_legacy_verification(uuid,uuid,text,text,uuid) from service_role;
create function public.kouponly_decide_student_verification(
  p_request_id uuid,p_actor uuid,p_decision text,p_reason text,p_applicant uuid,
  p_reasons text[] default '{}',p_comments text default null
) returns void language plpgsql security definer set search_path='' as $$
declare r public.couponly_verification_requests%rowtype; uid uuid;
begin
  if not exists(select 1 from public.couponly_user_roles where user_id=p_actor and role='admin') then
    raise exception 'Admin access required' using errcode='42501';
  end if;
  if p_decision is null or p_decision not in ('approved','rejected') then raise exception 'Invalid review decision'; end if;
  perform pg_advisory_xact_lock(71244832);
  select * into strict r from public.couponly_verification_requests where id=p_request_id for update;
  if r.status=p_decision then return; end if;
  if r.status<>'pending' or r.expires_at<=now() then raise exception 'This request can no longer be reviewed'; end if;
  uid:=coalesce(r.applicant_id,p_applicant);
  if p_decision='approved' and r.documents='[]' then
    perform public.kouponly_decide_legacy_verification(p_request_id,p_actor,p_decision,p_reason,p_applicant);
    update public.couponly_students set verification_method='document' where id=uid;
  elsif p_decision='approved' then
    update public.couponly_students
    set verification_status='verified',verification_method='document',reverification_requested_at=null,updated_at=now()
    where id=r.student_id and verification_status='pending';
    if not found then raise exception 'Pending student account not found'; end if;
  elsif r.is_reverification then
    update public.couponly_students
    set verification_status='revoked',reverification_requested_at=now(),updated_at=now()
    where id=r.student_id and verification_status='pending';
    if not found then raise exception 'Pending student account not found'; end if;
  elsif uid is not null then
    if exists(select 1 from public.couponly_students where id=uid and verification_status not in ('pending','unverified'))
      or exists(select 1 from public.couponly_user_roles where user_id=uid) then
      raise exception 'Use revocation to restrict an existing student';
    end if;
    update public.couponly_verification_requests
    set rejected_account_id=uid,decision_push_tokens=array(select token from public.couponly_push_tokens where user_id=uid)
    where id=r.id;
    update public.couponly_verification_requests set student_id=null,applicant_id=null
    where student_id=uid or applicant_id=uid;
    delete from auth.users where id=uid;
  end if;
  update public.couponly_verification_requests set status=p_decision,rejection_reason=case when p_decision='rejected' then p_reason end,
    rejection_reasons=p_reasons,reviewer_comments=p_comments,reviewed_by=p_actor,reviewed_at=now(),updated_at=now(),decision_email_pending=true,
    decision_push_tokens=case when p_decision='approved' or r.is_reverification then array(select token from public.couponly_push_tokens where user_id=uid)
      else decision_push_tokens end
  where id=r.id;
  if not (p_decision='approved' and r.documents='[]') then
    insert into public.couponly_admin_audit_log(actor_id,action,entity_type,entity_id,details)
    values(p_actor,p_decision,'verification_request',r.id::text,jsonb_build_object('studentId',uid));
  end if;
end $$;

create function public.kouponly_review_duplicate(p_id uuid,p_actor uuid,p_resolution text,p_comments text)
returns void language plpgsql security definer set search_path='' as $$
declare alert public.kouponly_duplicate_registrations%rowtype;
begin
  if not exists(select 1 from public.couponly_user_roles where user_id=p_actor and role='admin') then raise exception 'Admin access required'; end if;
  select * into strict alert from public.kouponly_duplicate_registrations where id=p_id for update;
  if p_resolution not in ('confirmed','mistaken_name_match') or nullif(trim(p_comments),'') is null then raise exception 'Select a resolution and add a comment'; end if;
  if p_resolution='mistaken_name_match' and exists(select 1 from jsonb_array_elements(alert.matches) m where
    m->>'accountId' is null or (m->'reasons') ?| array['email','phone']) then
    raise exception 'Shared phone numbers and emails must be corrected on the existing account before retrying';
  end if;
  update public.kouponly_duplicate_registrations set reviewed_at=now(),reviewed_by=p_actor,resolution=p_resolution,comments=left(trim(p_comments),2000)
  where id=p_id;
  insert into public.couponly_admin_audit_log(actor_id,action,entity_type,entity_id,details)
  values(p_actor,'resolve_duplicate','duplicate_registration',p_id::text,jsonb_build_object('resolution',p_resolution));
end $$;

create function public.kouponly_revoke_student(p_uid uuid,p_actor uuid,p_reason text,p_request_documents boolean default false)
returns void language plpgsql security definer set search_path='' as $$
begin
  if not exists(select 1 from public.couponly_user_roles where user_id=p_actor and role='admin') then raise exception 'Admin access required'; end if;
  if nullif(trim(p_reason),'') is null then raise exception 'Enter a reason'; end if;
  perform public.kouponly_lock_account(p_uid);
  update public.couponly_students set verification_status='revoked',updated_at=now(),
    reverification_requested_at=case when p_request_documents then now() end
  where id=p_uid and (verification_status='verified' or (p_request_documents and verification_status='revoked'));
  if not found then raise exception 'The account cannot be revoked or asked to reverify'; end if;
  insert into public.couponly_admin_audit_log(actor_id,action,entity_type,entity_id,details)
    values(p_actor,'revoke_verification','student',p_uid::text,jsonb_build_object('reason',left(trim(p_reason),2000),'requestedDocuments',p_request_documents));
end $$;

create function public.kouponly_correct_student_phone(p_uid uuid,p_actor uuid,p_phone text,p_reason text)
returns void language plpgsql security definer set search_path='' as $$
begin
  if not exists(select 1 from public.couponly_user_roles where user_id=p_actor and role='admin') then raise exception 'Admin access required'; end if;
  if p_phone is null or p_phone !~ '^\+[1-9][0-9]{7,14}$' or nullif(trim(p_reason),'') is null then raise exception 'Enter a phone number with its country code and a reason'; end if;
  perform pg_advisory_xact_lock(71244832);
  update public.couponly_students set phone=p_phone where id=p_uid;
  if not found then raise exception 'Student not found'; end if;
  update public.profiles set mobile=p_phone,updated_at=now() where user_id=p_uid;
  insert into public.couponly_admin_audit_log(actor_id,action,entity_type,entity_id,details)
    values(p_actor,'correct_phone','student',p_uid::text,jsonb_build_object('reason',left(trim(p_reason),2000)));
end $$;

create function public.kouponly_registration_institutions()
returns table(id text,name text,active boolean,details text,total bigint,verified bigint,unverified bigint)
language sql stable security definer set search_path='' as $$
  select u.id,u.name,u.active,u.payload->>'registrationDetails',count(s.id),
    count(s.id) filter(where s.verification_status='verified'),
    count(s.id) filter(where s.verification_status<>'verified')
  from public.couponly_universities u left join public.couponly_students s on s.university_id=u.id
  group by u.id order by u.name;
$$;

create function public.kouponly_verification_directory(p_search text,p_status text,p_institution text,p_date date,p_page integer)
returns jsonb language sql stable security definer set search_path='' as $$
  with identified as (
    select r.id,r.email,r.status,r.submitted_at,r.details,
      u.name as institution, r.student_id
    from public.couponly_verification_requests r
    left join public.couponly_universities u on u.id=r.details->>'universityId'
  ), filtered as (
    select * from identified
    where (p_status='all' or status=p_status)
      and (p_institution is null or details->>'universityId'=p_institution)
      and (p_date is null or (submitted_at at time zone 'Asia/Kolkata')::date=p_date)
      and (p_search='' or position(lower(p_search) in lower(concat_ws(' ',details->>'fullName',details->>'firstName',
        details->>'lastName',details->>'dob',details->>'phone',email,institution)))>0
        or (length(regexp_replace(p_search,'[^0-9]','','g'))>=5 and position(regexp_replace(p_search,'[^0-9]','','g')
        in public.kouponly_identity_phone(details->>'phone'))>0))
  )
  select jsonb_build_object('total',(select count(*) from filtered),'pageSize',20,
    'counts',(select jsonb_build_object('total',count(*),'pending',count(*) filter(where status='pending'),
      'approved',count(*) filter(where status='approved'),'rejected',count(*) filter(where status='rejected')) from identified),
    'requests',coalesce((select jsonb_agg(to_jsonb(page) order by submitted_at desc,id)
      from (select * from filtered order by submitted_at desc,id limit 20 offset (p_page-1)*20) page),'[]'));
$$;

do $$
declare definition text; signature text; uid text;
begin
  definition:=pg_get_functiondef('public.kouponly_admin_students(text,integer,integer,uuid,text)'::regprocedure);
  execute replace(definition,'(p.user_id is not null or s.id is not null or public.kouponly_school_email(u.email))','s.id is not null');
  definition:=pg_get_functiondef('public.kouponly_ensure_free_month(uuid)'::regprocedure);
  definition:=replace(definition, '  perform public.kouponly_lock_account(p_uid);', '');
  execute replace(definition, '  if not public.kouponly_has_verified_email(p_uid) then',
    '  perform public.kouponly_lock_account(p_uid);' || chr(10) || '  if not public.kouponly_has_verified_email(p_uid) then');
  foreach signature in array array[
    'couponly_get_opportunity_action(text,uuid)','couponly_claim_badrgo_voucher()','couponly_claim_badrgo_pilot_for(uuid,text,uuid)',
    'couponly_redeem_offer(text,text,numeric,text,numeric,integer,text,uuid)'
  ] loop
    if to_regprocedure('public.'||signature) is null then continue; end if;
    uid:=case when signature like '%pilot_for%' then 'p_student_id' else 'auth.uid()' end;
    definition:=pg_get_functiondef(('public.'||signature)::regprocedure);
    execute regexp_replace(definition,'(?in)^begin[[:space:]]*$', 'begin' || chr(10) ||
      '  perform public.kouponly_lock_account('||uid||');' || chr(10) ||
      '  if not public.kouponly_has_verified_email('||uid||') then raise exception ''A verified student account is required'' using errcode=''42501''; end if;');
  end loop;
end $$;

do $$
declare fn text;
begin
  foreach fn in array array[
    'kouponly_identity_phone(text)','kouponly_identity_name(text)','kouponly_guard_linked_contacts()','kouponly_sync_confirmed_email()',
    'kouponly_registration_matches(jsonb,uuid)','kouponly_registration_check(jsonb,uuid)','kouponly_registration_auth_user(text)',
    'kouponly_add_registration_document(uuid,jsonb)','kouponly_claim_registration(uuid,text)',
    'kouponly_discard_registration_identity(uuid)','kouponly_finish_registration(uuid,uuid,text)',
    'kouponly_decide_student_verification(uuid,uuid,text,text,uuid,text[],text)',
    'kouponly_review_duplicate(uuid,uuid,text,text)','kouponly_revoke_student(uuid,uuid,text,boolean)',
    'kouponly_correct_student_phone(uuid,uuid,text,text)','kouponly_registration_institutions()','kouponly_verification_directory(text,text,text,date,integer)'
  ] loop
    execute 'revoke all on function public.'||fn||' from public,anon,authenticated';
    execute 'grant execute on function public.'||fn||' to service_role';
  end loop;
end $$;

-- Expose the request timestamp through the established student API alias.
do $$
begin
  if (select relkind='v' from pg_class where oid=to_regclass('public.kouponly_students')) then
    create or replace view public.kouponly_students with (security_invoker=true) as select * from public.couponly_students;
  end if;
end $$;

grant execute on function public.couponly_get_verification_status(uuid,text) to service_role;

notify pgrst,'reload schema';
commit;
