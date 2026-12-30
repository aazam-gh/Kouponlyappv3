-- Run against the isolated local event database only.
-- Preserve event IDs and participation records when refreshing the schedule.
begin;
update public.kouponly_events
set starts_at = now() + interval '45 minutes',
    ends_at = now() + interval '2 hours 45 minutes',
    updated_at = now()
where id = 'local-demo-pottery' and payload->>'localDemo' = 'true';

with next_sunset as (
  select ((now() at time zone 'Asia/Qatar')::date + time '16:30') at time zone 'Asia/Qatar' as starts
)
update public.kouponly_events
set starts_at = case when next_sunset.starts > now() then next_sunset.starts else next_sunset.starts + interval '1 day' end,
    ends_at = (case when next_sunset.starts > now() then next_sunset.starts else next_sunset.starts + interval '1 day' end) + interval '90 minutes',
    venue_latitude = 25.2925, venue_longitude = 51.5390, updated_at = now()
from next_sunset
where id = 'local-demo-harbor-photo' and payload->>'localDemo' = 'true';
commit;
