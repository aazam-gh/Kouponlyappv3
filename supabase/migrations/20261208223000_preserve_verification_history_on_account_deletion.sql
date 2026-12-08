begin;

-- The application points to both Auth and the student row removed by Auth's cascade.
-- Detach both references together before either foreign-key action can update the row.
create function public.kouponly_detach_deleted_student_applications()
returns trigger
language plpgsql security definer set search_path=''
as $$
begin
  update public.couponly_verification_requests r
  set applicant_id=case when r.applicant_id=old.id then null else r.applicant_id end,
      student_id=case when r.student_id=old.id then null else r.student_id end,
      status=case when r.status in ('pending','approving') then 'cancelled' else r.status end,
      updated_at=now()
  where r.applicant_id=old.id or r.student_id=old.id;
  return old;
end $$;

create trigger kouponly_detach_deleted_student_applications
before delete on auth.users for each row
execute function public.kouponly_detach_deleted_student_applications();

revoke all on function public.kouponly_detach_deleted_student_applications() from public,anon,authenticated;

commit;
