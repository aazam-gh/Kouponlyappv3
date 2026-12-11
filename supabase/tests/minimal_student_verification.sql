begin;
set local plpgsql.check_asserts = on;

do $$
declare
  admin_id uuid := gen_random_uuid();
  school_id uuid := gen_random_uuid();
  manual_id uuid := gen_random_uuid();
  school_email text := school_id || '@verification-test.example';
  manual_email text := manual_id || '@personal.example';
  draft uuid;
  request_id uuid;
  result jsonb;
begin
  insert into auth.users(id,email,email_confirmed_at) values
    (admin_id,admin_id||'@personal.example',now()),(school_id,school_email,now()),
    (manual_id,manual_email,now());
  insert into public.couponly_user_roles(user_id,role) values(admin_id,'admin');
  insert into public.couponly_universities(id,name,email_domains)
  values('verification-test-campus','Test Campus',array['verification-test.example']);
  insert into public.kouponly_school_email_domains(domain,active)
  values('verification-test.example',true), ('exact-only@personal.example',true);

  assert not has_function_privilege('authenticated','public.kouponly_finish_eligibility_registration(uuid,uuid,text)','EXECUTE');
  assert not has_table_privilege('authenticated','public.kouponly_verified_school_emails','UPDATE');
  begin
    perform public.kouponly_registration_eligibility('institutional_email','exact-only@personal.example');
    raise exception 'An exact personal email override granted university-email eligibility';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.kouponly_registration_eligibility('institutional_email','student@verification-test.example.spoof.example');
    raise exception 'A lookalike domain granted university-email eligibility';
  exception when invalid_parameter_value then null;
  end;

  insert into public.kouponly_registration_drafts(secret_hash,details,otp_hash,otp_expires_at)
  values('school-secret',jsonb_build_object('email',school_email,'firstName','','lastName','','method','institutional_email'),
    'school-otp',now()+interval '10 minutes') returning id into draft;
  assert public.kouponly_claim_eligibility_registration(draft,'school-otp')='claimed';
  result := public.kouponly_finish_eligibility_registration(draft,school_id,'school-otp');
  assert result->>'status'='approved';
  assert public.kouponly_has_verified_email(school_id);
  assert (select university_id='verification-test-campus' and date_of_birth is null and phone is null
    from public.couponly_students where id=school_id);

  assert public.kouponly_finish_eligibility_registration(draft,school_id,'school-otp')=result,
    'Retry must reuse the original result';

  insert into public.kouponly_registration_drafts(secret_hash,details,otp_hash,otp_expires_at,documents)
  values('manual-secret',jsonb_build_object('email',manual_email,'firstName','Manual','lastName','Applicant','method','document'),
    'manual-otp',now()+interval '10 minutes','[{"id":"test","path":"registration/test.jpg","type":"image/jpeg"}]')
  returning id into draft;
  assert public.kouponly_claim_eligibility_registration(draft,'manual-otp')='claimed';
  result := public.kouponly_finish_eligibility_registration(draft,manual_id,'manual-otp');
  request_id := (result->>'requestId')::uuid;
  assert result->>'status'='pending';
  assert not public.kouponly_has_verified_email(manual_id);
  assert (select redacted_proof from public.couponly_verification_requests where id=request_id);
  perform set_config('request.jwt.claim.sub',manual_id::text,true);
  begin
    perform public.kouponly_redeem_coupon('verification-test-offer',gen_random_uuid(),gen_random_uuid(),100,null,null);
    raise exception 'A pending student reached redemption';
  exception when insufficient_privilege then
    assert sqlerrm = 'Student verification approval is required';
  end;
  perform set_config('request.jwt.claim.sub','',true);

  perform public.kouponly_decide_student_verification(request_id,admin_id,'approved',null,manual_id);
  assert public.kouponly_has_verified_email(manual_id);
end $$;

rollback;
