-- Run after the event migration against a disposable local Supabase database.
-- All fixtures and changes are rolled back.
begin;
insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data,created_at) values
 ('b164f10a-1234-4000-8000-000000000001','event-test-a@example.com',now(),'{}',now()),
 ('b164f10a-1234-4000-8000-000000000002','event-test-b@example.com',now(),'{}',now());
insert into public.kouponly_vendors(id,name,status) values ('event-test-vendor','Event test vendor','Active');
insert into public.kouponly_events(id,title,starts_at,ends_at,published,vendor_id,category,location)
values
 ('event-test-live','Pottery',now()-interval '1 hour',now()+interval '1 hour',true,'event-test-vendor','Pottery','Doha'),
 ('event-test-future','Board games',now()+interval '1 day',now()+interval '2 days',true,'event-test-vendor','Games','Doha'),
 ('event-test-private','Draft',now(),now()+interval '1 hour',false,'event-test-vendor','','');
do $$ begin
  assert not has_function_privilege('anon','public.kouponly_set_event_status(text,text)','EXECUTE');
  assert not has_table_privilege('authenticated','public.kouponly_event_participation','INSERT');
  assert not has_table_privilege('authenticated','public.kouponly_event_participation','UPDATE');
  assert not has_table_privilege('anon','public.kouponly_event_photos','SELECT');
  assert (select not public from storage.buckets where id='kouponly-event-photos');
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub','b164f10a-1234-4000-8000-000000000001',true);
do $$
declare r public.kouponly_event_participation;
begin
  assert not exists(select 1 from public.kouponly_events where id='event-test-private');
  begin
    perform public.kouponly_set_event_status('event-test-private','registered');
    raise exception 'draft accepted';
  exception when others then
    if sqlerrm <> 'Event unavailable' then raise; end if;
  end;
  begin
    perform public.kouponly_set_event_status('event-test-live','attended');
    raise exception 'attendance without registration accepted';
  exception when others then
    if sqlerrm <> 'Register first' then raise; end if;
  end;
  r:=public.kouponly_set_event_status('event-test-live','registered');
  assert r.status='registered';
  r:=public.kouponly_set_event_status('event-test-live','registered');
  assert r.status='registered';
  r:=public.kouponly_set_event_status('event-test-live','attended');
  assert r.status='attended' and r.attended_at is not null;
  perform public.kouponly_save_event_reflection('event-test-live','Learned pottery');
  assert (select reflection='Learned pottery' from public.kouponly_event_participation where event_id='event-test-live');
  assert exists(select 1 from public.kouponly_my_attended_events() where id='event-test-live');
  assert (public.kouponly_set_event_status('event-test-live','registered')).status='attended';
  perform public.kouponly_set_event_status('event-test-future','registered');
  begin
    perform public.kouponly_set_event_status('event-test-future','attended');
    raise exception 'early attendance accepted';
  exception when others then
    if sqlerrm <> 'Attendance is available during the event' then raise; end if;
  end;
  begin
    perform public.kouponly_set_event_status('event-test-live','invalid');
    raise exception 'invalid status accepted';
  exception when others then
    if sqlerrm <> 'Invalid status' then raise; end if;
  end;
end $$;
reset role;
-- Storage object metadata fixture represents an uploaded file.
insert into storage.objects(bucket_id,name)
values ('kouponly-event-photos','b164f10a-1234-4000-8000-000000000001/event-test-live/photo.jpg');
set local role authenticated;
select set_config('request.jwt.claim.sub','b164f10a-1234-4000-8000-000000000001',true);
insert into public.kouponly_event_photos(event_id,user_id,storage_path)
values ('event-test-live',auth.uid(),'b164f10a-1234-4000-8000-000000000001/event-test-live/photo.jpg');
select set_config('request.jwt.claim.sub','b164f10a-1234-4000-8000-000000000002',true);
do $$ begin
  assert not exists(select 1 from public.kouponly_event_participation where event_id='event-test-live');
  assert not exists(select 1 from public.kouponly_my_attended_events());
  begin
    perform public.kouponly_delete_event('event-test-live');
    raise exception 'non-admin deletion accepted';
  exception when others then
    if sqlerrm <> 'Admin access required' then raise; end if;
  end;
  begin
    perform public.kouponly_save_event_reflection('event-test-live','Forged');
    raise exception 'reflection impersonation accepted';
  exception when others then
    if sqlerrm <> 'Attended event required' then raise; end if;
  end;
  assert not exists(select 1 from public.kouponly_event_photos where event_id='event-test-live');
  assert not exists(select 1 from storage.objects where bucket_id='kouponly-event-photos'
    and name='b164f10a-1234-4000-8000-000000000001/event-test-live/photo.jpg');
  begin
    insert into public.kouponly_event_photos(event_id,user_id,storage_path)
    values ('event-test-live','b164f10a-1234-4000-8000-000000000001',
      'b164f10a-1234-4000-8000-000000000001/event-test-live/forged.jpg');
    raise exception 'photo impersonation accepted';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into storage.objects(bucket_id,name)
    values ('kouponly-event-photos','b164f10a-1234-4000-8000-000000000002/event-test-live/forged.jpg');
    raise exception 'upload without attendance accepted';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
rollback;
