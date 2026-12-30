-- Run only against the isolated local compatibility database.
begin;
create or replace function public.kouponly_is_admin() returns boolean language sql stable as $$ select true $$;
insert into public.kouponly_events(id,title,starts_at,ends_at,published,vendor_id)
values ('local-cleanup-test','Cleanup test',now()-interval '1 hour',now()+interval '1 hour',true,'local-demo-m7');
insert into public.kouponly_event_participation(event_id,user_id,status,attended_at)
values ('local-cleanup-test','00000000-0000-4000-8000-000000000001','attended',now());
insert into public.kouponly_event_photos(event_id,user_id,storage_path)
values ('local-cleanup-test','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001/local-cleanup-test/photo.jpg');
do $$
declare paths text[];
begin
  paths := public.kouponly_delete_event('local-cleanup-test');
  assert cardinality(paths)=1;
  assert not exists(select 1 from public.kouponly_events where id='local-cleanup-test');
  assert not exists(select 1 from public.kouponly_event_participation where event_id='local-cleanup-test');
  assert not exists(select 1 from public.kouponly_event_photos where event_id='local-cleanup-test');
end $$;
rollback;
