ALTER TABLE public.staff_class_assignments ADD COLUMN IF NOT EXISTS subject_id uuid REFERENCES public.subjects(id) ON DELETE SET NULL;
ALTER TABLE public.staff_class_assignments DROP CONSTRAINT IF EXISTS staff_class_assignments_staff_id_class_id_key;
CREATE UNIQUE INDEX IF NOT EXISTS staff_class_assignments_staff_class_subject_key ON public.staff_class_assignments (staff_id, class_id, subject_id) NULLS NOT DISTINCT;
CREATE INDEX IF NOT EXISTS staff_class_assignments_subject_idx ON public.staff_class_assignments (subject_id);