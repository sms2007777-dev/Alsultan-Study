ALTER TABLE public.report_letterhead
  ADD COLUMN IF NOT EXISTS counselor_name TEXT,
  ADD COLUMN IF NOT EXISTS rules_url TEXT;

CREATE TABLE public.behavior_form_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  student_id UUID REFERENCES public.students(id) ON DELETE SET NULL,
  form_id TEXT NOT NULL CHECK (form_id IN (
    'commit', 'agree', 'plan', 'watch', 'refer', 'pledge',
    'notice', 'invite', 'record', 'committee', 'guidance'
  )),
  entry_date DATE NOT NULL DEFAULT CURRENT_DATE,
  summary TEXT,
  field_values JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX behavior_form_entries_school_form_idx
  ON public.behavior_form_entries (school_id, form_id, entry_date DESC, created_at DESC);

CREATE INDEX behavior_form_entries_student_form_idx
  ON public.behavior_form_entries (student_id, form_id, created_at DESC)
  WHERE student_id IS NOT NULL;

CREATE INDEX behavior_form_entries_created_by_idx
  ON public.behavior_form_entries (created_by);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.behavior_form_entries TO authenticated;
GRANT ALL ON public.behavior_form_entries TO service_role;

ALTER TABLE public.behavior_form_entries ENABLE ROW LEVEL SECURITY;

CREATE POLICY behavior_form_entries_staff_select
ON public.behavior_form_entries
FOR SELECT TO authenticated
USING (
  (SELECT public.is_school_staff((SELECT auth.uid())))
  AND EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid())
      AND p.is_active = true
      AND p.school_id = behavior_form_entries.school_id
  )
);

CREATE POLICY behavior_form_entries_staff_insert
ON public.behavior_form_entries
FOR INSERT TO authenticated
WITH CHECK (
  created_by = (SELECT auth.uid())
  AND (SELECT public.is_school_staff((SELECT auth.uid())))
  AND EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid())
      AND p.is_active = true
      AND p.school_id = behavior_form_entries.school_id
  )
);

CREATE POLICY behavior_form_entries_staff_update
ON public.behavior_form_entries
FOR UPDATE TO authenticated
USING (
  (created_by = (SELECT auth.uid()) OR (SELECT public.is_management((SELECT auth.uid()))))
  AND (SELECT public.is_school_staff((SELECT auth.uid())))
  AND EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid())
      AND p.is_active = true
      AND p.school_id = behavior_form_entries.school_id
  )
)
WITH CHECK (
  (created_by = (SELECT auth.uid()) OR (SELECT public.is_management((SELECT auth.uid()))))
  AND (SELECT public.is_school_staff((SELECT auth.uid())))
  AND EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid())
      AND p.is_active = true
      AND p.school_id = behavior_form_entries.school_id
  )
);

CREATE POLICY behavior_form_entries_staff_delete
ON public.behavior_form_entries
FOR DELETE TO authenticated
USING (
  (created_by = (SELECT auth.uid()) OR (SELECT public.is_management((SELECT auth.uid()))))
  AND (SELECT public.is_school_staff((SELECT auth.uid())))
  AND EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid())
      AND p.is_active = true
      AND p.school_id = behavior_form_entries.school_id
  )
);

CREATE TRIGGER behavior_form_entries_updated_at
  BEFORE UPDATE ON public.behavior_form_entries
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
