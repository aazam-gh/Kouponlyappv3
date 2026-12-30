-- Attendance can be recorded directly while the event is live.
alter table public.kouponly_event_participation add column if not exists shared_at timestamptz;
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
  insert into public.kouponly_event_participation(event_id,user_id,status,attended_at)
    values (p_event_id,uid,p_status,case when p_status='attended' then now() end)
    on conflict(event_id,user_id) do update set
      status=case when kouponly_event_participation.status='attended' then 'attended' else excluded.status end,
      attended_at=coalesce(kouponly_event_participation.attended_at,excluded.attended_at)
    returning * into result;
  return result;
end $$;

create or replace function public.kouponly_mark_event_shared(p_event_id text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  update public.kouponly_event_participation set shared_at=coalesce(shared_at,now())
    where event_id=p_event_id and user_id=auth.uid() and status='attended';
  if not found then raise exception 'Attend the event first'; end if;
end $$;
revoke all on function public.kouponly_mark_event_shared(text) from public, anon;
grant execute on function public.kouponly_mark_event_shared(text) to authenticated;
