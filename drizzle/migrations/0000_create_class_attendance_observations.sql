CREATE TABLE public.class_attendance_observations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  attendance_date date NOT NULL DEFAULT CURRENT_DATE,
  recorded_by uuid NOT NULL REFERENCES public.profiles(id),
  recorded_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT class_attendance_observations_class_date_key UNIQUE (class_id, attendance_date)
);

GRANT SELECT, INSERT ON public.class_attendance_observations TO authenticated;
GRANT ALL ON public.class_attendance_observations TO service_role;

ALTER TABLE public.class_attendance_observations ENABLE ROW LEVEL SECURITY;

CREATE POLICY class_attendance_observations_staff_select
ON public.class_attendance_observations
FOR SELECT TO authenticated
USING (public.is_school_staff(auth.uid()));

CREATE POLICY class_attendance_observations_staff_insert
ON public.class_attendance_observations
FOR INSERT TO authenticated
WITH CHECK (
  recorded_by = auth.uid()
  AND public.is_school_staff(auth.uid())
  AND EXISTS (
    SELECT 1
    FROM public.classes c
    JOIN public.profiles p ON p.id = auth.uid()
    WHERE c.id = class_attendance_observations.class_id
      AND p.is_active = true
      AND p.school_id = c.school_id
  )
);

CREATE INDEX class_attendance_observations_date_idx
ON public.class_attendance_observations(attendance_date DESC);

COMMENT ON TABLE public.class_attendance_observations IS 'Records that a class attendance check was completed even when no students were absent.';