CREATE OR REPLACE VIEW public.logical_attendance_days
WITH (security_invoker = true)
AS
SELECT DISTINCT ON (student_id, attendance_date)
  id,
  student_id,
  class_id,
  attendance_date,
  status,
  deduction_points,
  recorded_at
FROM public.attendance
WHERE is_cancelled = false
  AND status <> 'present'
ORDER BY student_id, attendance_date,
  CASE WHEN status = 'absent' THEN 0 ELSE 1 END,
  deduction_points DESC NULLS LAST,
  recorded_at ASC;

CREATE OR REPLACE VIEW public.logical_period_absences
WITH (security_invoker = true)
AS
SELECT DISTINCT ON (student_id, attendance_date, period_number)
  id,
  student_id,
  class_id,
  attendance_date,
  period_number,
  status,
  deduction_points,
  recorded_at
FROM public.attendance
WHERE is_cancelled = false
  AND status <> 'present'
  AND absence_type = 'period'
ORDER BY student_id, attendance_date, period_number,
  CASE WHEN status = 'absent' THEN 0 ELSE 1 END,
  deduction_points DESC NULLS LAST,
  recorded_at ASC;

REVOKE ALL ON public.logical_attendance_days FROM PUBLIC, anon;
REVOKE ALL ON public.logical_period_absences FROM PUBLIC, anon;
GRANT SELECT ON public.logical_attendance_days TO authenticated, service_role;
GRANT SELECT ON public.logical_period_absences TO authenticated, service_role;