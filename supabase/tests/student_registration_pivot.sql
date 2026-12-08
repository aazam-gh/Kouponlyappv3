begin;
set local plpgsql.check_asserts=on;

do $$
declare
  admin_uid uuid := gen_random_uuid();
  student_uid uuid := gen_random_uuid();
  second_uid uuid := gen_random_uuid();
  third_uid uuid := gen_random_uuid();
  existing_uid uuid := gen_random_uuid();
  first_email text := student_uid||'@example.net';
  second_email text := second_uid||'@example.net';
  third_email text := third_uid||'@example.net';
  details jsonb;
  other jsonb;
  docs jsonb := '[{"id":"test","name":"Document.png","path":"registration/test.png","type":"image/png"}]';
  registration uuid;
  other_registration uuid;
  rejected_request uuid;
  pending_request uuid;
  result jsonb;
  alert_id uuid;
begin
  insert into auth.users(id,email,email_confirmed_at) values
    (admin_uid,admin_uid||'@example.net',now()), (student_uid,first_email,now()), (second_uid,second_email,now()),
    (third_uid,third_email,now()),(existing_uid,existing_uid||'@example.net',now());
  insert into public.couponly_user_roles(user_id,role) values(admin_uid,'admin');
  insert into public.couponly_students(id,email,first_name,last_name,verification_status)
    values(existing_uid,existing_uid||'@example.net','Existing','Student','verified');
  assert public.kouponly_has_verified_email(existing_uid);
  assert not has_table_privilege('authenticated','public.kouponly_registration_drafts','SELECT');
  assert not has_table_privilege('authenticated','public.kouponly_duplicate_registrations','SELECT');
  assert not has_table_privilege('authenticated','public.couponly_verification_requests','SELECT');

  details := jsonb_build_object('fullName','Model Registration','firstName','Model','lastName','Registration',
    'email',first_email,'phone','+919123456780','dob','2000-02-29','universityId','rajagiri-engineering');
  other := details||jsonb_build_object('fullName','Different Student','firstName','Different','lastName','Student','email',second_email);
  assert public.kouponly_registration_check(details);
  assert public.kouponly_registration_check(other), 'Before either registration has finished there is no existing student';
  insert into public.kouponly_registration_drafts(secret_hash,details,otp_hash,otp_expires_at,documents) values
    (encode(extensions.digest('state-token','sha256'),'hex'),details,'verified-hash',now()+interval '10 minutes',docs) returning id into registration;
  insert into public.kouponly_registration_drafts(secret_hash,details,otp_hash,otp_expires_at,documents) values
    ('second-secret',other,'verified-hash',now()+interval '10 minutes',docs) returning id into other_registration;
  begin
    perform public.kouponly_finish_registration(registration,student_uid,'incorrect');
    raise exception 'Invalid OTP was accepted';
  exception when invalid_parameter_value then null;
  end;
  assert public.kouponly_claim_registration(registration,'verified-hash')='claimed';
  assert public.kouponly_claim_registration(other_registration,'verified-hash')='busy';
  result:=public.kouponly_finish_registration(registration,student_uid,'verified-hash');
  pending_request:=(result->>'requestId')::uuid;
  assert pending_request is not null;
  assert (select verification_status='pending' and phone=details->>'phone' and
    date_of_birth=(details->>'dob')::date and university_id=details->>'universityId' from public.couponly_students where id=student_uid);
  assert not public.kouponly_has_verified_email(student_uid);
  assert public.kouponly_finish_registration(registration,student_uid,'verified-hash')->>'requestId'=pending_request::text;
  assert public.kouponly_claim_registration(other_registration,'verified-hash')='duplicate';
  assert not exists(select 1 from public.couponly_students where id=second_uid);
  assert (select count(*) from public.couponly_verification_requests where student_id=student_uid)=1;
  assert public.kouponly_identity_phone('(091)23-456780') <> public.kouponly_identity_phone('+91 91234 56780');
  assert public.kouponly_identity_phone('91234 56780') = public.kouponly_identity_phone('+91 91234 56780');

  assert not public.kouponly_registration_check(other||jsonb_build_object('email',first_email,'phone','+919123456781'));
  assert public.kouponly_registration_check(other||jsonb_build_object('phone','+919123456781')), 'DOB alone and shared institution are allowed';
  assert public.kouponly_registration_check(details||jsonb_build_object('dob','2000-02-28','phone','+919123456781','email',second_email)), 'Name alone is allowed';
  other:=details||jsonb_build_object('fullName','  MODEL  REGISTRATION ','phone','+919123456781','email',second_email);
  assert not public.kouponly_registration_check(other);
  select id into alert_id from public.kouponly_duplicate_registrations where kouponly_duplicate_registrations.details=other;
  perform public.kouponly_review_duplicate(alert_id,admin_uid,'mistaken_name_match','Confirmed separate students');
  assert public.kouponly_registration_check(other), 'Admin can clear this specific name and DOB match';

  perform public.kouponly_decide_student_verification(pending_request,admin_uid,'approved',null,student_uid);
  assert public.kouponly_has_verified_email(student_uid);
  perform public.kouponly_revoke_student(student_uid,admin_uid,'Request updated evidence');
  assert not public.kouponly_has_verified_email(student_uid);
  assert not public.kouponly_registration_check(details), 'Revoked accounts still reserve their identities';
  assert (select documents=docs from public.couponly_verification_requests where id=pending_request);

  begin
    update auth.users set email=first_email where id=existing_uid;
    raise exception 'Shared email was accepted';
  exception when unique_violation then null;
  end;
  begin
    perform public.kouponly_correct_student_phone(existing_uid,admin_uid,details->>'phone','Correction');
    raise exception 'Shared phone was accepted';
  exception when unique_violation then null;
  end;

  other:=jsonb_build_object('fullName','Third Student','firstName','Third','lastName','Student',
    'email',third_email,'phone','+919123456789','dob','2001-10-10','universityId','rajagiri-engineering');
  insert into public.kouponly_registration_drafts(secret_hash,details,otp_hash,otp_expires_at,documents) values
    ('third-secret',other,'verified-hash',now()+interval '10 minutes',docs) returning id into other_registration;
  assert public.kouponly_claim_registration(other_registration,'verified-hash')='claimed';
  result:=public.kouponly_finish_registration(other_registration,third_uid,'verified-hash');
  rejected_request:=(result->>'requestId')::uuid;
  insert into auth.sessions(id,user_id) values(gen_random_uuid(),third_uid);
  perform public.kouponly_decide_student_verification(rejected_request,admin_uid,'rejected','Invalid ID',third_uid,array['invalid_id'],'Upload a current ID.');
  assert not exists(select 1 from auth.users where id=third_uid);
  assert not exists(select 1 from auth.sessions where user_id=third_uid);
  assert not exists(select 1 from public.couponly_students where id=third_uid);
  assert (select rejected_account_id=third_uid and status='rejected' and decision_email_pending and rejection_reasons=array['invalid_id']
    from public.couponly_verification_requests where id=rejected_request);
  assert public.kouponly_registration_check(other);
  third_uid:=gen_random_uuid();
  insert into auth.users(id,email,email_confirmed_at) values(third_uid,third_email,now());
  insert into public.kouponly_registration_drafts(secret_hash,details,otp_hash,otp_expires_at,documents) values
    ('fresh-secret',other,'verified-hash',now()+interval '10 minutes',docs) returning id into other_registration;
  assert public.kouponly_claim_registration(other_registration,'verified-hash')='claimed';
  result:=public.kouponly_finish_registration(other_registration,third_uid,'verified-hash');
  assert (select previous_request_ids @> array[rejected_request] from public.couponly_verification_requests where id=(result->>'requestId')::uuid);
  assert (select total=2 and verified=0 and unverified=2 from public.kouponly_registration_institutions() where id='rajagiri-engineering');
  assert public.kouponly_verification_directory('Third Student','all',null,null,1)->>'total'='2';

  perform public.kouponly_revoke_student(student_uid,admin_uid,'Request updated proof',true);
  insert into public.kouponly_registration_drafts(secret_hash,details,otp_hash,otp_expires_at,documents,reverification_student_id) values
    ('recheck-secret',details,'verified-hash',now()+interval '10 minutes',docs,student_uid) returning id into registration;
  assert public.kouponly_claim_registration(registration,'verified-hash')='claimed';
  result:=public.kouponly_finish_registration(registration,student_uid,'verified-hash');
  perform public.kouponly_decide_student_verification((result->>'requestId')::uuid,admin_uid,'rejected','Unreadable ID',student_uid,array['unreadable']);
  assert exists(select 1 from auth.users where id=student_uid);
  assert (select verification_status='revoked' and reverification_requested_at is not null from public.couponly_students where id=student_uid);
  assert not public.kouponly_has_verified_email(student_uid);
  assert (select documents=docs from public.couponly_verification_requests where id=pending_request);
  perform public.kouponly_correct_student_phone(student_uid,admin_uid,'+919123456788','Corrected international number');
  update auth.users set email=student_uid||'@new.example.net' where id=student_uid;
  assert (select email=student_uid||'@new.example.net' and phone='+919123456788' from public.couponly_students where id=student_uid);
  assert public.kouponly_registration_check(details||jsonb_build_object('fullName','New Applicant','firstName','New','lastName','Applicant')),
    'A corrected account releases its old contact information';
end $$;

rollback;
