-- Extend the existing CMS collection without changing legacy event identifiers.
alter table public.kouponly_events
  add column vendor_id text references public.kouponly_vendors(id) on delete restrict,
  add column category text not null default '',
  add column location text not null default '',
  add column description text not null default '';

update public.kouponly_events e set
  vendor_id = (select v.id from public.kouponly_vendors v where v.id = e.payload->>'vendorId'),
  category = coalesce(e.payload->>'category',''),
  location = coalesce(e.payload->>'locationEn',''),
  description = coalesce(e.payload->>'descriptionEn','');
alter table public.kouponly_events add constraint kouponly_event_date_order
  check (ends_at is null or starts_at is null or ends_at > starts_at) not valid;
create index kouponly_events_vendor_start_idx on public.kouponly_events(vendor_id,starts_at) where published;

create table public.kouponly_event_participation (
  event_id text not null references public.kouponly_events(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null check(status in ('registered','attended')),
  registered_at timestamptz not null default now(),
  attended_at timestamptz,
  reflection text check (reflection is null or char_length(reflection) <= 1000),
  primary key(event_id,user_id),
  check ((status = 'attended') = (attended_at is not null))
);
create index kouponly_event_participation_user_idx on public.kouponly_event_participation(user_id,registered_at desc);
alter table public.kouponly_event_participation enable row level security;
create policy event_participation_own_read on public.kouponly_event_participation
  for select to authenticated using (user_id = auth.uid());
revoke all on public.kouponly_event_participation from anon, authenticated;
grant select on public.kouponly_event_participation to authenticated;

create or replace function public.kouponly_set_event_status(p_event_id text,p_status text)
returns public.kouponly_event_participation
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  uid uuid := auth.uid();
  ev public.kouponly_events;
  result public.kouponly_event_participation;
  finish timestamptz;
begin
  if uid is null then raise exception 'Authentication required'; end if;
  if p_status not in ('registered','attended') or p_status is null then raise exception 'Invalid status'; end if;
  select * into ev from public.kouponly_events where id=p_event_id and published for share;
  if not found or ev.starts_at is null or ev.vendor_id is null then raise exception 'Event unavailable'; end if;
  finish := coalesce(ev.ends_at, (((ev.starts_at at time zone 'Asia/Qatar')::date + 1)::timestamp at time zone 'Asia/Qatar'));
  select * into result from public.kouponly_event_participation where event_id=p_event_id and user_id=uid for update;
  if found and result.status='attended' then return result; end if;
  if p_status='registered' and now() >= finish then raise exception 'Event ended'; end if;
  if p_status='attended' and (now() < ev.starts_at or now() >= finish) then raise exception 'Attendance is available during the event'; end if;
  if p_status='attended' and result.event_id is null then raise exception 'Register first'; end if;
  insert into public.kouponly_event_participation(event_id,user_id,status,attended_at)
    values (p_event_id,uid,p_status,case when p_status='attended' then now() end)
    on conflict(event_id,user_id) do update set
      status=case when kouponly_event_participation.status='attended' then 'attended' else excluded.status end,
      attended_at=coalesce(kouponly_event_participation.attended_at,excluded.attended_at)
    returning * into result;
  return result;
end $$;
revoke all on function public.kouponly_set_event_status(text,text) from public, anon;
grant execute on function public.kouponly_set_event_status(text,text) to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('kouponly-event-photos','kouponly-event-photos',false,5242880,array['image/jpeg','image/png','image/webp'])
on conflict(id) do nothing;

create table public.kouponly_event_photos (
  id uuid primary key default gen_random_uuid(),
  event_id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  storage_path text not null unique,
  created_at timestamptz not null default now(),
  foreign key(event_id,user_id) references public.kouponly_event_participation(event_id,user_id) on delete cascade,
  check (split_part(storage_path,'/',1)=user_id::text and split_part(storage_path,'/',2)=event_id)
);
alter table public.kouponly_event_photos enable row level security;
create policy event_photos_own_read on public.kouponly_event_photos for select to authenticated using (user_id=auth.uid());
create policy event_photos_own_insert on public.kouponly_event_photos for insert to authenticated with check (
  user_id=auth.uid() and exists(select 1 from public.kouponly_event_participation p
    where p.event_id=kouponly_event_photos.event_id and p.user_id=auth.uid() and p.status='attended')
  and exists(select 1 from storage.objects o where o.bucket_id='kouponly-event-photos' and o.name=storage_path)
);
create policy event_photo_storage_read on storage.objects for select to authenticated using (
  bucket_id='kouponly-event-photos' and (storage.foldername(name))[1]=auth.uid()::text
);
create policy event_photo_storage_insert on storage.objects for insert to authenticated with check (
  bucket_id='kouponly-event-photos' and (storage.foldername(name))[1]=auth.uid()::text
  and exists(select 1 from public.kouponly_event_participation p where p.user_id=auth.uid()
    and p.event_id=(storage.foldername(name))[2] and p.status='attended')
);
create policy event_photo_storage_delete on storage.objects for delete to authenticated using (
  bucket_id='kouponly-event-photos' and (storage.foldername(name))[1]=auth.uid()::text
  and not exists(select 1 from public.kouponly_event_photos p where p.storage_path=name)
);
revoke all on public.kouponly_event_photos from anon, authenticated;
grant select,insert on public.kouponly_event_photos to authenticated;

create or replace function public.kouponly_event_metrics()
returns table(event_id text, registrations bigint, attendances bigint, photos bigint)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.kouponly_is_admin() then raise exception 'Admin access required'; end if;
  return query select e.id, count(p.user_id), count(p.user_id) filter(where p.status='attended'),
    (select count(*) from public.kouponly_event_photos f where f.event_id=e.id)
    from public.kouponly_events e left join public.kouponly_event_participation p on p.event_id=e.id
    group by e.id;
end $$;
revoke all on function public.kouponly_event_metrics() from public, anon;
grant execute on function public.kouponly_event_metrics() to authenticated;

-- User-supplied profile links are private preferences, not OAuth credentials.
create table public.kouponly_event_social_profiles (
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check(provider in ('instagram','tiktok','youtube','linkedin')),
  profile_url text not null,
  updated_at timestamptz not null default now(),
  primary key(user_id,provider),
  check (case provider
    when 'instagram' then profile_url ~ '^https://(www\.)?instagram\.com/[A-Za-z0-9._]+/?$'
    when 'tiktok' then profile_url ~ '^https://(www\.)?tiktok\.com/@[A-Za-z0-9._]+/?$'
    when 'youtube' then profile_url ~ '^https://(www\.)?youtube\.com/@[A-Za-z0-9._-]+/?$'
    when 'linkedin' then profile_url ~ '^https://(www\.)?linkedin\.com/in/[A-Za-z0-9_-]+/?$'
  end)
);
alter table public.kouponly_event_social_profiles enable row level security;
create policy event_social_own on public.kouponly_event_social_profiles for all to authenticated
  using(user_id=auth.uid()) with check(user_id=auth.uid());
revoke all on public.kouponly_event_social_profiles from anon, authenticated;
grant select,insert,update,delete on public.kouponly_event_social_profiles to authenticated;

-- Retain a participant's journey when operations unpublishes an event.
create or replace function public.kouponly_my_attended_events()
returns table(id text, vendor_id text, title text, description text, location text, category text,
  starts_at timestamptz, ends_at timestamptz, image_path text, published boolean)
language sql stable security definer set search_path = public, pg_temp as $$
  select e.id,e.vendor_id,e.title,e.description,e.location,e.category,e.starts_at,e.ends_at,e.image_path,e.published
  from public.kouponly_events e
  join public.kouponly_event_participation p on p.event_id=e.id
  where p.user_id=auth.uid() and p.status='attended'
  order by p.attended_at desc;
$$;
revoke all on function public.kouponly_my_attended_events() from public, anon;
grant execute on function public.kouponly_my_attended_events() to authenticated;

create or replace function public.kouponly_save_event_reflection(p_event_id text, p_reflection text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if char_length(coalesce(p_reflection,'')) > 1000 then raise exception 'Reflection is too long'; end if;
  update public.kouponly_event_participation
    set reflection=nullif(trim(p_reflection),'')
    where event_id=p_event_id and user_id=auth.uid() and status='attended';
  if not found then raise exception 'Attended event required'; end if;
end $$;
revoke all on function public.kouponly_save_event_reflection(text,text) from public, anon;
grant execute on function public.kouponly_save_event_reflection(text,text) to authenticated;
