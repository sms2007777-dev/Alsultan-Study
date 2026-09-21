CREATE OR REPLACE FUNCTION public.is_school_staff(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS(
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id
      AND role IN ('main_admin','principal','vice_principal','counselor','teacher','administrative_staff','activity_leader')
  )
$$;

REVOKE ALL ON FUNCTION public.is_school_staff(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_school_staff(uuid) TO anon, authenticated, service_role;