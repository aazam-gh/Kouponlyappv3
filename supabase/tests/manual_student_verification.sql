begin;
set local plpgsql.check_asserts=on;
do $$
declare
  applicant uuid := gen_random_uuid();
  rejected uuid := gen_random_uuid();
  existing uuid := gen_random_uuid();
  admin uuid := gen_random_uuid();
  approval_id uuid;
  rejection_id uuid;
begin
  insert into auth.users(id,email,email_confirmed_at) values
    (applicant,applicant||'@example.net',now()),
    (rejected,rejected||'@rajagiri.edu.in',now()),
    (existing,existing||'@example.net',now()),
    (admin,admin||'@example.net',now());
  insert into public.couponly_user_roles(user_id,role) values(admin,'admin');
  insert into public.couponly_students(id,email,verification_status)
    values(existing,existing||'@example.net','verified');

  assert public.kouponly_has_verified_email(existing), 'Existing approved accounts keep access';
  assert not exists (select 1 from public.couponly_verification_requests where applicant_id=existing);
  perform set_config('request.jwt.claim.sub',existing::text,true);
  assert public.kouponly_student_email_allowed(), 'An existing student can sign in without a document request';
  assert public.kouponly_ensure_free_month(existing) is not null, 'An existing student still gets monthly benefits';
  assert not public.kouponly_has_verified_email(rejected), 'A school domain alone grants no access';
  assert not has_function_privilege('authenticated','public.kouponly_decide_student_verification(uuid,uuid,text,text,uuid,text[],text)','EXECUTE');
  assert not has_function_privilege('authenticated','public.couponly_review_verification_request(uuid,text,text)','EXECUTE');
  perform set_config('request.jwt.claim.sub',applicant::text,true);
  perform set_config('request.jwt.claim.role','authenticated',true);
  begin
    perform public.couponly_complete_signup(jsonb_build_object('email',applicant||'@example.net','firstName','Test','lastName','Student'));
    raise exception 'Signup bypassed manual approval';
  exception when insufficient_privilege then null;
  end;
  assert not public.kouponly_student_email_allowed();
  perform set_config('request.jwt.claim.role','service_role',true);
  perform set_config('request.jwt.claim.sub','',true);

  insert into public.couponly_verification_requests(email,applicant_id,id_image_path,details,status_token_hash)
    values(applicant||'@example.net',applicant,'kouponly-student-documents/test.jpg','{"firstName":"Test","lastName":"Student"}',
           encode(extensions.digest('test-only-token','sha256'),'hex')) returning id into approval_id;
  insert into public.couponly_verification_requests(email,applicant_id,id_image_path)
    values(rejected||'@rajagiri.edu.in',rejected,'kouponly-student-documents/rejected.png') returning id into rejection_id;
  begin
    perform public.couponly_get_verification_status(approval_id,null);
    raise exception 'A missing token exposed a private request';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.couponly_cancel_verification_request(approval_id,null);
    raise exception 'A missing token could cancel a private request';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.kouponly_decide_student_verification(approval_id,applicant,'approved',null,applicant);
    raise exception 'A non-admin could approve a request';
  exception when insufficient_privilege then null;
  end;
  assert not public.kouponly_has_verified_email(applicant), 'Pending application grants no access';
  perform public.kouponly_decide_student_verification(rejection_id,admin,'rejected','Current term missing',rejected);
  assert not public.kouponly_has_verified_email(rejected), 'Rejection grants no access';
  assert (select decision_email_pending and rejection_reason='Current term missing'
    from public.couponly_verification_requests where id=rejection_id);

  perform public.kouponly_decide_student_verification(approval_id,admin,'approved',null,applicant);
  assert public.kouponly_has_verified_email(applicant), 'Personal email account can earn student access';
  assert (select decision_email_pending and student_id=applicant and status='approved'
    from public.couponly_verification_requests where id=approval_id);
  perform public.kouponly_decide_student_verification(approval_id,admin,'approved',null,applicant);
  assert (select count(*)=1 from public.couponly_admin_audit_log where entity_id=approval_id::text);
  assert public.kouponly_ensure_free_month(applicant) is not null;
end $$;
rollback;
