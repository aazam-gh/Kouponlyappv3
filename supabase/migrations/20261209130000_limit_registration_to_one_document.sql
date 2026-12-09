create or replace function public.kouponly_add_registration_document(p_draft uuid,p_document jsonb)
returns boolean language sql security definer set search_path='' as $$
  update public.kouponly_registration_drafts
  set documents=documents||jsonb_build_array(p_document)
  where id=p_draft and expires_at>now() and otp_hash is null and jsonb_array_length(documents)<1
  returning true;
$$;
