ALTER TABLE public.attendance
  DROP CONSTRAINT IF EXISTS attendance_student_id_attendance_date_key;

CREATE INDEX IF NOT EXISTS attendance_student_date_period_idx
  ON public.attendance (student_id, attendance_date, absence_type, period_number)
  WHERE is_cancelled = false AND status <> 'present';

DROP POLICY IF EXISTS attendance_staff_write ON public.attendance;
DROP POLICY IF EXISTS attendance_staff_insert ON public.attendance;
DROP POLICY IF EXISTS attendance_staff_update ON public.attendance;
DROP POLICY IF EXISTS attendance_main_admin_delete ON public.attendance;

CREATE POLICY attendance_staff_insert
ON public.attendance
FOR INSERT
TO authenticated
WITH CHECK (
  recorded_by = auth.uid()
  AND public.is_school_staff(auth.uid())
  AND EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.is_active
  )
);

CREATE POLICY attendance_staff_update
ON public.attendance
FOR UPDATE
TO authenticated
USING (public.can_edit_record(recorded_by, recorded_at))
WITH CHECK (
  public.can_edit_record(recorded_by, recorded_at)
  AND (updated_by IS NULL OR updated_by = auth.uid())
);

CREATE POLICY attendance_main_admin_delete
ON public.attendance
FOR DELETE
TO authenticated
USING (public.has_role(auth.uid(), 'main_admin'));

CREATE OR REPLACE FUNCTION public.preserve_attendance_owner()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.recorded_by IS DISTINCT FROM OLD.recorded_by THEN
    RAISE EXCEPTION 'لا يمكن تغيير مالك سجل الغياب';
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS preserve_attendance_owner ON public.attendance;
CREATE TRIGGER preserve_attendance_owner
BEFORE UPDATE ON public.attendance
FOR EACH ROW EXECUTE FUNCTION public.preserve_attendance_owner();