create or replace function public.get_staff_roles()
returns table(user_id uuid, role app_role)
language sql
stable
security definer
set search_path = public
as $$
  select ur.user_id, ur.role
  from public.user_roles ur
  where public.is_school_staff(auth.uid())
$$;

grant execute on function public.get_staff_roles() to authenticated;