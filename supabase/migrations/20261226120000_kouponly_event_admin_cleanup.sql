-- Explicit admin deletion of an event and its relational results.
-- The caller removes returned Storage paths through the Storage API.
create or replace function public.kouponly_delete_event(p_event_id text)
returns text[] language plpgsql security definer set search_path = public, pg_temp as $$
declare paths text[];
begin
  if not public.kouponly_is_admin() then raise exception 'Admin access required'; end if;
  perform 1 from public.kouponly_events where id=p_event_id for update;
  if not found then raise exception 'Event not found'; end if;
  select coalesce(array_agg(storage_path),array[]::text[]) into paths
    from public.kouponly_event_photos where event_id=p_event_id;
  delete from public.kouponly_event_photos where event_id=p_event_id;
  delete from public.kouponly_event_participation where event_id=p_event_id;
  delete from public.kouponly_events where id=p_event_id;
  return paths;
end $$;
revoke all on function public.kouponly_delete_event(text) from public, anon;
grant execute on function public.kouponly_delete_event(text) to authenticated;
create policy event_photo_admin_delete on storage.objects for delete to authenticated
  using (bucket_id='kouponly-event-photos' and public.kouponly_is_admin());
create policy event_photo_admin_read on storage.objects for select to authenticated
  using (bucket_id='kouponly-event-photos' and public.kouponly_is_admin());
