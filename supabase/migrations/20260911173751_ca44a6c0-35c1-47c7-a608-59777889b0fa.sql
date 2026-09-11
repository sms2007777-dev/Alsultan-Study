DROP POLICY IF EXISTS roles_read_management ON public.user_roles;
CREATE POLICY roles_read_management ON public.user_roles FOR SELECT TO authenticated USING (public.is_management(auth.uid()));