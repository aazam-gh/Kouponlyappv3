-- Fictional workshop at a real Doha cultural venue. Local database only.
insert into public.kouponly_vendors(id,name,status)
values ('local-demo-m7','M7 · Msheireb Downtown Doha','Active')
on conflict do nothing;
insert into auth.users(id,email)
values ('00000000-0000-4000-8000-000000000001','local-demo@example.invalid')
on conflict do nothing;
insert into public.kouponly_events(id,title,starts_at,ends_at,image_path,published,vendor_id,category,location,description,payload)
values ('local-demo-pottery','Clay & Coffee Workshop',now()-interval '30 minutes',now()+interval '2 hours',
  '/local-event-assets/clay-workshop-art.svg',true,'local-demo-m7','Pottery','M7, Abdullah Bin Thani St, Msheireb Downtown Doha',
  'A beginner-friendly hand-building workshop. Shape a small ceramic bowl and explore glazing techniques.',
  '{"localDemo":true}')
on conflict(id) do nothing;

-- A second fictional vendor and event for the Home carousel.
insert into public.kouponly_vendors(id,name,status)
values ('local-demo-museum','Museum of Islamic Art Park','Active')
on conflict(id) do nothing;
insert into public.kouponly_events(id,title,starts_at,ends_at,image_path,published,vendor_id,category,location,description,payload)
values ('local-demo-harbor-photo','Sunset Harbor Photo Walk',now()+interval '3 hours',now()+interval '5 hours',
  '/local-event-assets/harbor-photo-art.svg',true,'local-demo-museum','Photography','MIA Park, Doha',
  'A beginner friendly sunset photography walk along the waterfront. Bring a phone or camera.', '{"localDemo":true}')
on conflict(id) do nothing;
