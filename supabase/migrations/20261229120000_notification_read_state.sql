create or replace function public.mark_notifications_read(p_ids uuid[])
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_read_at timestamptz := now();
begin
  if v_user is null then
    raise exception 'Authentication required';
  end if;
  update public.notifications
    set read_at = v_read_at
    where user_id = v_user and id = any(p_ids) and read_at is null;
  return v_read_at;
end;
$$;

revoke all on function public.mark_notifications_read(uuid[]) from public, anon;
grant execute on function public.mark_notifications_read(uuid[]) to authenticated;
