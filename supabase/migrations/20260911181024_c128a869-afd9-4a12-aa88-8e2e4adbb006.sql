DROP POLICY attendance_staff_write ON public.attendance;
CREATE POLICY attendance_staff_write ON public.attendance FOR ALL TO authenticated
USING (
  public.is_management(auth.uid()) OR
  (public.has_role(auth.uid(),'teacher') AND EXISTS (SELECT 1 FROM public.staff_class_assignments a WHERE a.staff_id=auth.uid() AND a.class_id=attendance.class_id))
)
WITH CHECK (
  public.is_management(auth.uid()) OR
  (public.has_role(auth.uid(),'teacher') AND recorded_by=auth.uid() AND EXISTS (SELECT 1 FROM public.staff_class_assignments a WHERE a.staff_id=auth.uid() AND a.class_id=attendance.class_id))
);

DROP POLICY lateness_staff_write ON public.lateness;
CREATE POLICY lateness_staff_write ON public.lateness FOR ALL TO authenticated
USING (
  public.is_management(auth.uid()) OR
  (public.has_role(auth.uid(),'teacher') AND EXISTS (SELECT 1 FROM public.staff_class_assignments a WHERE a.staff_id=auth.uid() AND a.class_id=lateness.class_id))
)
WITH CHECK (
  public.is_management(auth.uid()) OR
  (public.has_role(auth.uid(),'teacher') AND recorded_by=auth.uid() AND EXISTS (SELECT 1 FROM public.staff_class_assignments a WHERE a.staff_id=auth.uid() AND a.class_id=lateness.class_id))
);

DROP POLICY violations_staff_write ON public.behavior_violations;
CREATE POLICY violations_staff_write ON public.behavior_violations FOR ALL TO authenticated
USING (
  public.is_management(auth.uid()) OR
  (public.has_role(auth.uid(),'teacher') AND reported_by=auth.uid() AND EXISTS (SELECT 1 FROM public.students s JOIN public.staff_class_assignments a ON a.class_id=s.class_id WHERE s.id=behavior_violations.student_id AND a.staff_id=auth.uid()))
)
WITH CHECK (
  public.is_management(auth.uid()) OR
  (public.has_role(auth.uid(),'teacher') AND reported_by=auth.uid() AND EXISTS (SELECT 1 FROM public.students s JOIN public.staff_class_assignments a ON a.class_id=s.class_id WHERE s.id=behavior_violations.student_id AND a.staff_id=auth.uid()))
);

DROP POLICY positive_staff_write ON public.positive_behaviors;
CREATE POLICY positive_staff_write ON public.positive_behaviors FOR ALL TO authenticated
USING (
  public.is_management(auth.uid()) OR
  (public.has_role(auth.uid(),'teacher') AND awarded_by=auth.uid() AND EXISTS (SELECT 1 FROM public.students s JOIN public.staff_class_assignments a ON a.class_id=s.class_id WHERE s.id=positive_behaviors.student_id AND a.staff_id=auth.uid()))
)
WITH CHECK (
  public.is_management(auth.uid()) OR
  (public.has_role(auth.uid(),'teacher') AND awarded_by=auth.uid() AND EXISTS (SELECT 1 FROM public.students s JOIN public.staff_class_assignments a ON a.class_id=s.class_id WHERE s.id=positive_behaviors.student_id AND a.staff_id=auth.uid()))
);