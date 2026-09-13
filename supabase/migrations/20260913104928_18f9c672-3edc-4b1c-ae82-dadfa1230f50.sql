CREATE TABLE public.student_permits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  class_id uuid REFERENCES public.classes(id) ON DELETE SET NULL,
  entry_date date NOT NULL DEFAULT CURRENT_DATE,
  kind text NOT NULL CHECK (kind IN ('note','permit')),
  permit_type text CHECK (permit_type IN ('enter_class','early_leave','late_entry','visit_admin','received_by_guardian')),
  note text,
  recorded_by uuid NOT NULL REFERENCES public.profiles(id),
  updated_by uuid REFERENCES public.profiles(id),
  edit_reason text,
  is_cancelled boolean NOT NULL DEFAULT false,
  cancelled_by uuid REFERENCES public.profiles(id),
  cancelled_at timestamptz,
  cancel_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_permits TO authenticated;
GRANT ALL ON public.student_permits TO service_role;

ALTER TABLE public.student_permits ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff can view permits" ON public.student_permits
  FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid()));

CREATE POLICY "Staff can manage permits" ON public.student_permits
  FOR ALL TO authenticated
  USING (public.can_manage_records(auth.uid()) OR recorded_by = auth.uid())
  WITH CHECK (public.can_manage_records(auth.uid()) OR recorded_by = auth.uid());

CREATE INDEX idx_student_permits_student ON public.student_permits(student_id, entry_date DESC);
CREATE INDEX idx_student_permits_class ON public.student_permits(class_id, entry_date DESC);

CREATE TRIGGER set_student_permits_updated_at BEFORE UPDATE ON public.student_permits
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();