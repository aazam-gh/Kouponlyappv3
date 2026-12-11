begin;

-- Keep the address bound to the verified student even if they change their login email.
create table public.kouponly_verified_school_emails (
  email_hash text primary key,
  student_id uuid not null references public.couponly_students(id) on delete cascade
);
alter table public.kouponly_verified_school_emails enable row level security;
revoke all on public.kouponly_verified_school_emails from public, anon, authenticated;

alter table public.couponly_verification_requests add column redacted_proof boolean not null default false;

create function public.kouponly_registration_eligibility(p_method text, p_email text)
returns text language plpgsql security definer set search_path = '' as $$
declare domain_name text := split_part(p_email, '@', 2); institution text;
begin
  case p_method
    when 'institutional_email' then
      if not exists (select 1 from public.kouponly_school_email_domains where active and domain = domain_name for share) then
        raise exception 'This email domain isn’t supported. Request manual review instead.' using errcode = '22023';
      end if;
      select case when count(*) = 1 then min(id) end into institution
      from public.couponly_universities u
      where u.active and domain_name = any(u.email_domains);
      return institution;
    when 'document' then return null;
    else raise exception 'Choose a verification method' using errcode = '22023';
  end case;
end $$;

create function public.kouponly_claim_eligibility_registration(p_draft uuid, p_otp_hash text)
returns text language plpgsql security definer set search_path = '' as $$
declare d public.kouponly_registration_drafts%rowtype;
begin
  perform pg_advisory_xact_lock(71244832);
  select * into strict d from public.kouponly_registration_drafts where id = p_draft for update;
  if d.expires_at <= now() or coalesce(d.otp_expires_at <= now(), true) or d.otp_hash is distinct from p_otp_hash then
    raise exception 'The verification code has expired or is incorrect' using errcode = '22023';
  end if;
  if d.completed_request_id is not null then return 'completed'; end if;
  if exists (
    select 1 from public.kouponly_registration_drafts other
    where other.processing_until > now() and other.completed_request_id is null
      and other.details->>'email' = d.details->>'email'
  ) then return 'busy'; end if;
  update public.kouponly_registration_drafts set processing_until = now() + interval '2 minutes' where id = d.id;
  return 'claimed';
end $$;

create function public.kouponly_finish_eligibility_registration(p_draft uuid, p_user uuid, p_otp_hash text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  d public.kouponly_registration_drafts%rowtype;
  req uuid;
  history uuid[];
  account_email text;
  method text;
  institution text;
  proof_hash text;
  decision text;
  request_details jsonb;
begin
  perform pg_advisory_xact_lock(71244832);
  select * into strict d from public.kouponly_registration_drafts where id = p_draft for update;
  if d.expires_at <= now() or coalesce(d.otp_expires_at <= now(), true) or d.otp_hash is distinct from p_otp_hash then
    raise exception 'The verification code has expired or is incorrect' using errcode = '22023';
  end if;
  if d.completed_request_id is not null then
    select id, status into req, decision from public.couponly_verification_requests
    where id = d.completed_request_id and student_id = p_user;
    if not found then raise exception 'This application is no longer active'; end if;
    return jsonb_build_object('requestId', req, 'studentId', p_user, 'status', decision);
  end if;
  if coalesce(d.processing_until <= now(), true) then raise exception 'Confirm your email code again'; end if;
  account_email := d.details->>'email';
  method := d.details->>'method';
  if not exists (select 1 from auth.users u where u.id = p_user and lower(trim(u.email)) = account_email
    and u.email_confirmed_at is not null and not coalesce(u.is_anonymous, false))
    or exists (select 1 from public.couponly_user_roles where user_id = p_user) then
    raise exception 'A confirmed student account email is required';
  end if;

  perform public.kouponly_lock_account(p_user);
  if d.reverification_student_id is null then
    if exists (select 1 from public.couponly_students where id = p_user) then
      return jsonb_build_object('duplicate', true);
    end if;
  elsif p_user is distinct from d.reverification_student_id or method is distinct from 'document' then
    raise exception 'Sign in to the same student account to submit your proof';
  end if;

  if method = 'document' then
    if jsonb_array_length(d.documents) <> 1 then raise exception 'Upload one redacted proof of current enrollment'; end if;
    decision := 'pending';
  else
    if d.documents <> '[]' then raise exception 'This verification method does not accept documents'; end if;
    decision := 'approved';
  end if;
  institution := public.kouponly_registration_eligibility(method, account_email);
  if method = 'institutional_email' then
    proof_hash := encode(extensions.digest(account_email, 'sha256'), 'hex');
    if exists (select 1 from public.kouponly_verified_school_emails where email_hash = proof_hash) then
      raise exception 'This university email is already linked to a student account';
    end if;
  end if;

  if d.reverification_student_id is not null then
    update public.couponly_students set verification_status = 'pending'
    where id = p_user and verification_status = 'revoked' and reverification_requested_at is not null;
    if not found then raise exception 'Additional verification has not been requested'; end if;
  else
    insert into public.couponly_students(id, email, first_name, last_name, university_id,
      verification_status, verification_method)
    values(p_user, account_email, d.details->>'firstName', d.details->>'lastName', institution,
      case when decision = 'approved' then 'verified' else 'pending' end, method);
    if proof_hash is not null then
      insert into public.kouponly_verified_school_emails(email_hash, student_id) values(proof_hash, p_user);
    end if;
  end if;

  request_details := d.details;
  if institution is not null then request_details := request_details || jsonb_build_object('universityId', institution); end if;
  select coalesce(array_agg(r.id), '{}') into history from public.couponly_verification_requests r
  where r.status = 'rejected' and lower(r.email) = account_email;
  insert into public.couponly_verification_requests(email, student_id, applicant_id, details, documents, expires_at,
    previous_request_ids, status_token_hash, is_reverification, status, redacted_proof)
  values(account_email, p_user, p_user, request_details, d.documents, null, history, d.secret_hash,
    d.reverification_student_id is not null, decision, method = 'document')
  returning id into req;

  update public.kouponly_registration_drafts set completed_request_id = req, processing_until = null where id = p_draft;
  return jsonb_build_object('requestId', req, 'studentId', p_user, 'status', decision);
end $$;

revoke all on function public.kouponly_registration_eligibility(text,text),
  public.kouponly_claim_eligibility_registration(uuid,text),
  public.kouponly_finish_eligibility_registration(uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.kouponly_registration_eligibility(text,text),
  public.kouponly_claim_eligibility_registration(uuid,text),
  public.kouponly_finish_eligibility_registration(uuid,uuid,text) to service_role;

notify pgrst, 'reload schema';
commit;
