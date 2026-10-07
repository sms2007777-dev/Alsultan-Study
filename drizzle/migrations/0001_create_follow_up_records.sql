CREATE TABLE public.follow_up_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES public.profiles(id),
  grade_id uuid,
  class_id uuid REFERENCES public.classes(id) ON DELETE SET NULL,
  subject_id uuid REFERENCES public.subjects(id) ON DELETE SET NULL,
  title text NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 200),
  layout jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.follow_up_records TO authenticated;
GRANT ALL ON public.follow_up_records TO service_role;
ALTER TABLE public.follow_up_records ENABLE ROW LEVEL SECURITY;
CREATE POLICY "fur_select" ON public.follow_up_records FOR SELECT TO authenticated
USING (created_by = auth.uid() OR (public.is_management(auth.uid()) AND school_id = (SELECT p.school_id FROM public.profiles p WHERE p.id = auth.uid())));
CREATE POLICY "fur_insert" ON public.follow_up_records FOR INSERT TO authenticated
WITH CHECK (created_by = auth.uid() AND school_id = (SELECT p.school_id FROM public.profiles p WHERE p.id = auth.uid()));
CREATE POLICY "fur_update" ON public.follow_up_records FOR UPDATE TO authenticated
USING (created_by = auth.uid()) WITH CHECK (created_by = auth.uid());
CREATE POLICY "fur_delete" ON public.follow_up_records FOR DELETE TO authenticated
USING (created_by = auth.uid() OR public.can_manage_records(auth.uid()));
CREATE INDEX follow_up_records_creator_idx ON public.follow_up_records (created_by, created_at DESC);