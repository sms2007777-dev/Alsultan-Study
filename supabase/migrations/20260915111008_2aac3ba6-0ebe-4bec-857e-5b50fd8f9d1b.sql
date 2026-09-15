CREATE POLICY behavior_types_staff_insert_positive ON public.behavior_types
  FOR INSERT TO authenticated
  WITH CHECK (kind = 'positive' AND public.is_school_staff(auth.uid()));

CREATE POLICY behavior_types_staff_update_positive ON public.behavior_types
  FOR UPDATE TO authenticated
  USING (kind = 'positive' AND public.is_school_staff(auth.uid()))
  WITH CHECK (kind = 'positive' AND public.is_school_staff(auth.uid()));

CREATE POLICY behavior_types_staff_delete_positive ON public.behavior_types
  FOR DELETE TO authenticated
  USING (kind = 'positive' AND public.is_school_staff(auth.uid()));