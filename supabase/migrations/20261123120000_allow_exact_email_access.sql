begin;

-- Keep the existing policy table and UI controls, while allowing an entry to
-- represent either a domain or one exact, normalized email address.
alter table public.kouponly_school_email_domains
  drop constraint kouponly_school_email_domains_domain_check,
  add constraint kouponly_school_email_domains_domain_check check (
    domain = lower(trim(domain))
    and (
      domain ~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?([.][a-z0-9]([a-z0-9-]*[a-z0-9])?)+$'
      or domain ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'
    )
  );

create or replace function public.kouponly_school_email(p_email text)
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(
  lower(trim(p_email)) ~ '^[^@[:space:]]+@[^@[:space:]]+$'
  and exists(
   select 1 from public.kouponly_school_email_domains
   where active and (
    domain=split_part(lower(trim(p_email)),'@',2)
    or domain=lower(trim(p_email))
   )
  ),false
 );
$$;

revoke all on function public.kouponly_school_email(text) from public;
grant execute on function public.kouponly_school_email(text) to anon,authenticated,service_role;
notify pgrst,'reload schema';
commit;
