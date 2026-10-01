CREATE TABLE public.exams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  subject_id uuid NOT NULL REFERENCES public.subjects(id),
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  teacher_id uuid NOT NULL REFERENCES public.profiles(id),
  title text NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 160),
  exam_date date NOT NULL DEFAULT CURRENT_DATE,
  max_score integer NOT NULL DEFAULT 20 CHECK (max_score = 20),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (teacher_id, subject_id, class_id, title, exam_date)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.exams TO authenticated;
GRANT ALL ON public.exams TO service_role;

ALTER TABLE public.exams ENABLE ROW LEVEL SECURITY;

CREATE POLICY "exams_select" ON public.exams FOR SELECT TO authenticated
USING (
  teacher_id = auth.uid()
  OR public.is_management(auth.uid())
  OR EXISTS (SELECT 1 FROM public.students s WHERE s.profile_id = auth.uid() AND s.class_id = exams.class_id)
);

CREATE POLICY "exams_insert" ON public.exams FOR INSERT TO authenticated
WITH CHECK (
  teacher_id = auth.uid()
  AND school_id = (SELECT p.school_id FROM public.profiles p WHERE p.id = auth.uid())
  AND (
    public.can_manage_records(auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.staff_class_assignments a
      WHERE a.staff_id = auth.uid() AND a.class_id = exams.class_id AND a.subject_id = exams.subject_id
    )
  )
);

CREATE POLICY "exams_update" ON public.exams FOR UPDATE TO authenticated
USING (teacher_id = auth.uid() OR public.can_manage_records(auth.uid()))
WITH CHECK (
  (teacher_id = auth.uid() OR public.can_manage_records(auth.uid()))
  AND school_id = (SELECT p.school_id FROM public.profiles p WHERE p.id = auth.uid())
  AND (
    public.can_manage_records(auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.staff_class_assignments a
      WHERE a.staff_id = auth.uid() AND a.class_id = exams.class_id AND a.subject_id = exams.subject_id
    )
  )
);

CREATE POLICY "exams_delete" ON public.exams FOR DELETE TO authenticated
USING (teacher_id = auth.uid() OR public.can_manage_records(auth.uid()));

CREATE INDEX exams_date_idx ON public.exams (exam_date DESC);
CREATE INDEX exams_class_subject_idx ON public.exams (class_id, subject_id);
CREATE INDEX exams_teacher_date_idx ON public.exams (teacher_id, exam_date DESC);

CREATE TRIGGER exams_updated_at BEFORE UPDATE ON public.exams
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER audit_exams AFTER INSERT OR UPDATE OR DELETE ON public.exams
FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();

CREATE TABLE public.exam_scores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id uuid NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  score integer NOT NULL CHECK (score BETWEEN 1 AND 20),
  recorded_by uuid NOT NULL REFERENCES public.profiles(id),
  updated_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (exam_id, student_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.exam_scores TO authenticated;
GRANT ALL ON public.exam_scores TO service_role;

ALTER TABLE public.exam_scores ENABLE ROW LEVEL SECURITY;

CREATE POLICY "exam_scores_select" ON public.exam_scores FOR SELECT TO authenticated
USING (
  student_id IN (SELECT s.id FROM public.students s WHERE s.profile_id = auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.exams e
    WHERE e.id = exam_scores.exam_id AND (e.teacher_id = auth.uid() OR public.is_management(auth.uid()))
  )
);

CREATE POLICY "exam_scores_insert" ON public.exam_scores FOR INSERT TO authenticated
WITH CHECK (
  recorded_by = auth.uid()
  AND EXISTS (
    SELECT 1 FROM public.exams e
    WHERE e.id = exam_scores.exam_id
      AND EXISTS (SELECT 1 FROM public.students s WHERE s.id = exam_scores.student_id AND s.class_id = e.class_id)
      AND (e.teacher_id = auth.uid() OR public.can_manage_records(auth.uid()))
  )
);

CREATE POLICY "exam_scores_update" ON public.exam_scores FOR UPDATE TO authenticated
USING (
  EXISTS (SELECT 1 FROM public.exams e WHERE e.id = exam_scores.exam_id AND (e.teacher_id = auth.uid() OR public.can_manage_records(auth.uid())))
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.exams e
    WHERE e.id = exam_scores.exam_id
      AND EXISTS (SELECT 1 FROM public.students s WHERE s.id = exam_scores.student_id AND s.class_id = e.class_id)
      AND (e.teacher_id = auth.uid() OR public.can_manage_records(auth.uid()))
  )
);

CREATE POLICY "exam_scores_delete" ON public.exam_scores FOR DELETE TO authenticated
USING (
  EXISTS (SELECT 1 FROM public.exams e WHERE e.id = exam_scores.exam_id AND (e.teacher_id = auth.uid() OR public.can_manage_records(auth.uid())))
);

CREATE INDEX exam_scores_student_idx ON public.exam_scores (student_id, updated_at DESC);
CREATE INDEX exam_scores_exam_idx ON public.exam_scores (exam_id);

CREATE TRIGGER exam_scores_updated_at BEFORE UPDATE ON public.exam_scores
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER audit_exam_scores AFTER INSERT OR UPDATE OR DELETE ON public.exam_scores
FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();

CREATE OR REPLACE FUNCTION public.apply_exam_score_points()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_student_id uuid;
  v_delta integer;
  v_balance integer;
  v_exam_title text;
  v_actor uuid;
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_student_id := NEW.student_id;
    v_delta := NEW.score;
    v_actor := NEW.recorded_by;
  ELSIF TG_OP = 'UPDATE' THEN
    v_student_id := NEW.student_id;
    v_delta := NEW.score - OLD.score;
    v_actor := COALESCE(NEW.updated_by, NEW.recorded_by);
  ELSE
    v_student_id := OLD.student_id;
    v_delta := -OLD.score;
    v_actor := COALESCE(OLD.updated_by, OLD.recorded_by);
  END IF;

  IF v_delta = 0 THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  SELECT e.title INTO v_exam_title
  FROM public.exams e
  WHERE e.id = COALESCE(NEW.exam_id, OLD.exam_id);

  SELECT COALESCE(SUM(es.score), 0)::integer INTO v_balance
  FROM public.exam_scores es
  WHERE es.student_id = v_student_id;

  INSERT INTO public.student_points_ledger(student_id, source, reference_id, points, balance_after, notes, actor_id)
  VALUES (
    v_student_id,
    'exam',
    COALESCE(NEW.exam_id, OLD.exam_id)::text,
    v_delta,
    v_balance,
    'اختبار: ' || COALESCE(v_exam_title, 'غير محدد'),
    v_actor
  );

  RETURN COALESCE(NEW, OLD);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.apply_exam_score_points() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER apply_exam_score_points
AFTER INSERT OR UPDATE OF score OR DELETE ON public.exam_scores
FOR EACH ROW EXECUTE FUNCTION public.apply_exam_score_points();