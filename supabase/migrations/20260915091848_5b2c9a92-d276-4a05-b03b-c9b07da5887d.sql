CREATE TABLE public.class_participation (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  teacher_id uuid NOT NULL REFERENCES public.profiles(id),
  participation_date date NOT NULL DEFAULT CURRENT_DATE,
  level text NOT NULL DEFAULT 'none' CHECK (level IN ('none','participated','excellent')),
  score integer NOT NULL DEFAULT 0 CHECK (score >= 0 AND score <= 5),
  note text,
  updated_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (teacher_id, student_id, class_id, participation_date)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.class_participation TO authenticated;
GRANT ALL ON public.class_participation TO service_role;

ALTER TABLE public.class_participation ENABLE ROW LEVEL SECURITY;

CREATE POLICY "participation_select" ON public.class_participation FOR SELECT TO authenticated
USING (teacher_id = auth.uid() OR public.is_management(auth.uid()));

CREATE POLICY "participation_insert" ON public.class_participation FOR INSERT TO authenticated
WITH CHECK (
  teacher_id = auth.uid()
  AND (
    public.can_manage_records(auth.uid())
    OR EXISTS (SELECT 1 FROM public.staff_class_assignments a WHERE a.staff_id = auth.uid() AND a.class_id = class_participation.class_id)
  )
);

CREATE POLICY "participation_update" ON public.class_participation FOR UPDATE TO authenticated
USING (teacher_id = auth.uid() OR public.can_manage_records(auth.uid()))
WITH CHECK (teacher_id = auth.uid() OR public.can_manage_records(auth.uid()));

CREATE POLICY "participation_delete" ON public.class_participation FOR DELETE TO authenticated
USING (teacher_id = auth.uid() OR public.can_manage_records(auth.uid()));

CREATE INDEX class_participation_class_date_idx ON public.class_participation (class_id, participation_date);
CREATE INDEX class_participation_student_date_idx ON public.class_participation (student_id, participation_date);
CREATE INDEX class_participation_teacher_date_idx ON public.class_participation (teacher_id, participation_date);

CREATE TRIGGER class_participation_updated_at BEFORE UPDATE ON public.class_participation
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER audit_class_participation AFTER INSERT OR UPDATE OR DELETE ON public.class_participation
FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();