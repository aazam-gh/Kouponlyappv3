-- Local-only grants and auth fixture columns used by the event SQL tests.
alter table auth.users add column if not exists email_confirmed_at timestamptz;
alter table auth.users add column if not exists raw_user_meta_data jsonb default '{}';
alter table auth.users add column if not exists created_at timestamptz default now();
grant usage on schema auth,storage,public to anon,authenticated;
grant execute on function auth.uid(),storage.foldername(text) to anon,authenticated;
grant select on public.kouponly_events to anon,authenticated;
grant select,insert,delete on storage.objects to authenticated;
alter table public.kouponly_events enable row level security;
drop policy if exists local_event_read on public.kouponly_events;
create policy local_event_read on public.kouponly_events for select to anon,authenticated
  using (published or public.kouponly_is_admin());
