ALTER TABLE public.attendance
  ADD COLUMN IF NOT EXISTS attachment_path text,
  ADD COLUMN IF NOT EXISTS updated_by uuid REFERENCES public.profiles(id);

ALTER TABLE public.lateness
  ADD COLUMN IF NOT EXISTS attachment_path text,
  ADD COLUMN IF NOT EXISTS updated_by uuid REFERENCES public.profiles(id);

CREATE INDEX IF NOT EXISTS attendance_student_date_idx ON public.attendance(student_id, attendance_date DESC);
CREATE INDEX IF NOT EXISTS lateness_student_date_idx ON public.lateness(student_id, late_date DESC);
CREATE INDEX IF NOT EXISTS attendance_class_date_idx ON public.attendance(class_id, attendance_date DESC);
CREATE INDEX IF NOT EXISTS lateness_class_date_idx ON public.lateness(class_id, late_date DESC);