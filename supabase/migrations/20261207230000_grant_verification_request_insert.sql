-- The mobile Edge Function inserts verified applicants' requests using the service role.
grant insert on table public.couponly_verification_requests to service_role;
