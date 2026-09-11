ALTER TABLE public.attendance
  ADD COLUMN IF NOT EXISTS absence_type text NOT NULL DEFAULT 'full_day',
  ADD COLUMN IF NOT EXISTS period_number integer,
  ADD COLUMN IF NOT EXISTS deduction_points integer NOT NULL DEFAULT 0;

ALTER TABLE public.lateness
  ADD COLUMN IF NOT EXISTS deduction_points integer NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS attendance_student_date_idx ON public.attendance (student_id, attendance_date DESC);
CREATE INDEX IF NOT EXISTS lateness_student_date_idx ON public.lateness (student_id, late_date DESC);