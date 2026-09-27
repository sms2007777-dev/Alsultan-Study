REVOKE EXECUTE ON FUNCTION public.get_leadership_user_ids() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.get_staff_roles() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_school_staff(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.delete_behavior_type(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.delete_own_attendance_record(text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_leadership_user_ids() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_staff_roles() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_school_staff(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_leadership_user_ids()
RETURNS TABLE(user_id uuid) LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT ur.user_id FROM public.user_roles ur
  WHERE ur.role IN ('main_admin', 'principal') AND public.is_school_staff(auth.uid());
$$;