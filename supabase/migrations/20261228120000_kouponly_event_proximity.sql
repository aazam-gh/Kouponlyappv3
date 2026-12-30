alter table public.kouponly_events
  add column if not exists venue_latitude double precision check (venue_latitude between -90 and 90),
  add column if not exists venue_longitude double precision check (venue_longitude between -180 and 180),
  add constraint kouponly_event_coordinates_pair check ((venue_latitude is null) = (venue_longitude is null));

-- Attendance must go through the proximity check.
revoke execute on function public.kouponly_set_event_status(text,text) from public, anon, authenticated;
create or replace function public.kouponly_check_in_event(
  p_event_id text, p_latitude double precision, p_longitude double precision, p_accuracy double precision
) returns public.kouponly_event_participation
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  ev public.kouponly_events;
  a double precision;
  distance_m double precision;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_latitude is null or p_longitude is null or p_accuracy is null
    or not (p_latitude between -90 and 90 and p_longitude between -180 and 180 and p_accuracy between 0 and 100)
    then raise exception 'A precise location is required'; end if;
  select * into ev from public.kouponly_events where id=p_event_id and published for share;
  if not found or ev.venue_latitude is null or ev.venue_longitude is null
    then raise exception 'Venue location is not configured'; end if;
  a := power(sin(radians(p_latitude-ev.venue_latitude)/2),2)
    + cos(radians(ev.venue_latitude))*cos(radians(p_latitude))*power(sin(radians(p_longitude-ev.venue_longitude)/2),2);
  distance_m := 12710000 * asin(sqrt(least(1.0,greatest(0.0,a))));
  if distance_m > 150 then raise exception 'You must be within 150 metres of the venue'; end if;
  return public.kouponly_set_event_status(p_event_id,'attended');
end $$;
revoke all on function public.kouponly_check_in_event(text,double precision,double precision,double precision) from public, anon;
grant execute on function public.kouponly_check_in_event(text,double precision,double precision,double precision) to authenticated;
