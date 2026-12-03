ALTER TABLE public.tanafas_outcomes ADD COLUMN IF NOT EXISTS official_code text;
COMMENT ON COLUMN public.tanafas_outcomes.official_code IS 'Optional official outcome code; when empty the Nafes module shows an automatic code.';

-- ---------- access helpers (caller-scoped) ----------
CREATE OR REPLACE FUNCTION public.nafes_staff_school() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.school_id FROM public.profiles p
  WHERE p.id = auth.uid() AND p.is_active
    AND EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = p.id
      AND r.role IN ('main_admin','principal','vice_principal','counselor','teacher','administrative_staff','activity_leader'))
$$;
CREATE OR REPLACE FUNCTION public.nafes_can_manage() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles p JOIN public.user_roles r ON r.user_id = p.id
    WHERE p.id = auth.uid() AND p.is_active AND r.role IN ('main_admin','principal','vice_principal'))
$$;
CREATE OR REPLACE FUNCTION public.nafes_can_record() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles p JOIN public.user_roles r ON r.user_id = p.id
    WHERE p.id = auth.uid() AND p.is_active AND r.role IN ('main_admin','principal','vice_principal','teacher'))
$$;
CREATE OR REPLACE FUNCTION public.nafes_can_view_all() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles p JOIN public.user_roles r ON r.user_id = p.id
    WHERE p.id = auth.uid() AND p.is_active AND r.role IN ('main_admin','principal','vice_principal','counselor','administrative_staff'))
$$;
CREATE OR REPLACE FUNCTION public.nafes_teacher_class_ids() RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT a.class_id FROM public.staff_class_assignments a WHERE a.staff_id = auth.uid()
$$;
REVOKE EXECUTE ON FUNCTION public.nafes_staff_school(), public.nafes_can_manage(), public.nafes_can_record(), public.nafes_can_view_all(), public.nafes_teacher_class_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.nafes_staff_school(), public.nafes_can_manage(), public.nafes_can_record(), public.nafes_can_view_all(), public.nafes_teacher_class_ids() TO authenticated, service_role;

-- ---------- settings ----------
CREATE TABLE public.nafes_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL UNIQUE REFERENCES public.schools(id) ON DELETE CASCADE,
  mastery_min integer NOT NULL DEFAULT 80 CHECK (mastery_min BETWEEN 1 AND 100),
  support_below integer NOT NULL DEFAULT 50 CHECK (support_below BETWEEN 0 AND 99),
  change_points integer NOT NULL DEFAULT 10 CHECK (change_points BETWEEN 1 AND 50),
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (support_below < mastery_min)
);
GRANT SELECT, INSERT, UPDATE ON public.nafes_settings TO authenticated;
GRANT ALL ON public.nafes_settings TO service_role;
ALTER TABLE public.nafes_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY nafes_settings_select ON public.nafes_settings FOR SELECT TO authenticated
  USING (school_id = (SELECT public.nafes_staff_school()));
CREATE POLICY nafes_settings_insert ON public.nafes_settings FOR INSERT TO authenticated
  WITH CHECK (school_id = (SELECT public.nafes_staff_school()) AND (SELECT public.nafes_can_manage()));
CREATE POLICY nafes_settings_update ON public.nafes_settings FOR UPDATE TO authenticated
  USING (school_id = (SELECT public.nafes_staff_school()) AND (SELECT public.nafes_can_manage()))
  WITH CHECK (school_id = (SELECT public.nafes_staff_school()) AND (SELECT public.nafes_can_manage()));
CREATE TRIGGER nafes_settings_updated_at BEFORE UPDATE ON public.nafes_settings FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------- tests ----------
CREATE TABLE public.nafes_tests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (btrim(title) <> ''),
  test_number integer NOT NULL DEFAULT 1 CHECK (test_number > 0),
  subject_id uuid NOT NULL REFERENCES public.tanafas_subjects(id) ON DELETE RESTRICT,
  grade_id uuid NOT NULL REFERENCES public.grades(id) ON DELETE RESTRICT,
  term_id uuid REFERENCES public.school_terms(id) ON DELETE SET NULL,
  test_date date NOT NULL DEFAULT CURRENT_DATE,
  total_score numeric(7,2) NOT NULL CHECK (total_score > 0),
  question_count integer NOT NULL DEFAULT 0 CHECK (question_count >= 0),
  description text,
  test_file_path text,
  answer_key_path text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','ready','completed','approved')),
  entry_mode text NOT NULL DEFAULT 'detailed' CHECK (entry_mode IN ('total','detailed')),
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  approved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX nafes_tests_school_date_idx ON public.nafes_tests (school_id, test_date DESC);
CREATE INDEX nafes_tests_subject_idx ON public.nafes_tests (subject_id);
CREATE INDEX nafes_tests_grade_idx ON public.nafes_tests (grade_id);
CREATE INDEX nafes_tests_term_idx ON public.nafes_tests (term_id);
CREATE INDEX nafes_tests_created_by_idx ON public.nafes_tests (created_by);
CREATE INDEX nafes_tests_approved_by_idx ON public.nafes_tests (approved_by);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.nafes_tests TO authenticated;
GRANT ALL ON public.nafes_tests TO service_role;
ALTER TABLE public.nafes_tests ENABLE ROW LEVEL SECURITY;
CREATE POLICY nafes_tests_select ON public.nafes_tests FOR SELECT TO authenticated
  USING (school_id = (SELECT public.nafes_staff_school()));
CREATE POLICY nafes_tests_insert ON public.nafes_tests FOR INSERT TO authenticated
  WITH CHECK (school_id = (SELECT public.nafes_staff_school()) AND created_by = (SELECT auth.uid()) AND (SELECT public.nafes_can_record()));
CREATE POLICY nafes_tests_update ON public.nafes_tests FOR UPDATE TO authenticated
  USING (school_id = (SELECT public.nafes_staff_school()) AND ((SELECT public.nafes_can_manage()) OR (created_by = (SELECT auth.uid()) AND status <> 'approved' AND (SELECT public.nafes_can_record()))))
  WITH CHECK (school_id = (SELECT public.nafes_staff_school()) AND ((SELECT public.nafes_can_manage()) OR (created_by = (SELECT auth.uid()) AND status <> 'approved' AND (SELECT public.nafes_can_record()))));

-- ---------- questions ----------
CREATE TABLE public.nafes_test_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  test_id uuid NOT NULL REFERENCES public.nafes_tests(id) ON DELETE CASCADE,
  question_number integer NOT NULL CHECK (question_number > 0),
  reference text,
  max_score numeric(6,2) NOT NULL DEFAULT 1 CHECK (max_score > 0),
  correct_answer text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (test_id, question_number)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.nafes_test_questions TO authenticated;
GRANT ALL ON public.nafes_test_questions TO service_role;
ALTER TABLE public.nafes_test_questions ENABLE ROW LEVEL SECURITY;
CREATE POLICY nafes_questions_select ON public.nafes_test_questions FOR SELECT TO authenticated
  USING (test_id IN (SELECT t.id FROM public.nafes_tests t));
CREATE POLICY nafes_questions_insert ON public.nafes_test_questions FOR INSERT TO authenticated
  WITH CHECK (test_id IN (SELECT t.id FROM public.nafes_tests t WHERE (SELECT public.nafes_can_manage()) OR (t.created_by = (SELECT auth.uid()) AND t.status <> 'approved' AND (SELECT public.nafes_can_record()))));
CREATE POLICY nafes_questions_update ON public.nafes_test_questions FOR UPDATE TO authenticated
  USING (test_id IN (SELECT t.id FROM public.nafes_tests t WHERE (SELECT public.nafes_can_manage()) OR (t.created_by = (SELECT auth.uid()) AND t.status <> 'approved' AND (SELECT public.nafes_can_record()))))
  WITH CHECK (test_id IN (SELECT t.id FROM public.nafes_tests t WHERE (SELECT public.nafes_can_manage()) OR (t.created_by = (SELECT auth.uid()) AND t.status <> 'approved' AND (SELECT public.nafes_can_record()))));
CREATE POLICY nafes_questions_delete ON public.nafes_test_questions FOR DELETE TO authenticated
  USING (test_id IN (SELECT t.id FROM public.nafes_tests t WHERE (SELECT public.nafes_can_manage()) OR (t.created_by = (SELECT auth.uid()) AND t.status <> 'approved' AND (SELECT public.nafes_can_record()))));
CREATE TRIGGER nafes_questions_updated_at BEFORE UPDATE ON public.nafes_test_questions FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------- question ↔ Tanafas outcome links ----------
CREATE TABLE public.nafes_question_outcomes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id uuid NOT NULL REFERENCES public.nafes_test_questions(id) ON DELETE CASCADE,
  test_id uuid NOT NULL REFERENCES public.nafes_tests(id) ON DELETE CASCADE,
  outcome_id uuid NOT NULL REFERENCES public.tanafas_outcomes(id) ON DELETE RESTRICT,
  weight numeric(5,2) NOT NULL DEFAULT 100 CHECK (weight > 0 AND weight <= 100),
  outcome_code text NOT NULL DEFAULT '',
  outcome_title text NOT NULL DEFAULT '',
  outcome_description text,
  domain_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (question_id, outcome_id)
);
CREATE INDEX nafes_question_outcomes_test_idx ON public.nafes_question_outcomes (test_id);
CREATE INDEX nafes_question_outcomes_outcome_idx ON public.nafes_question_outcomes (outcome_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.nafes_question_outcomes TO authenticated;
GRANT ALL ON public.nafes_question_outcomes TO service_role;
ALTER TABLE public.nafes_question_outcomes ENABLE ROW LEVEL SECURITY;
CREATE POLICY nafes_links_select ON public.nafes_question_outcomes FOR SELECT TO authenticated
  USING (test_id IN (SELECT t.id FROM public.nafes_tests t));
CREATE POLICY nafes_links_insert ON public.nafes_question_outcomes FOR INSERT TO authenticated
  WITH CHECK (test_id IN (SELECT t.id FROM public.nafes_tests t WHERE (SELECT public.nafes_can_manage()) OR (t.created_by = (SELECT auth.uid()) AND t.status <> 'approved' AND (SELECT public.nafes_can_record()))));
CREATE POLICY nafes_links_update ON public.nafes_question_outcomes FOR UPDATE TO authenticated
  USING (test_id IN (SELECT t.id FROM public.nafes_tests t WHERE (SELECT public.nafes_can_manage()) OR (t.created_by = (SELECT auth.uid()) AND t.status <> 'approved' AND (SELECT public.nafes_can_record()))))
  WITH CHECK (test_id IN (SELECT t.id FROM public.nafes_tests t WHERE (SELECT public.nafes_can_manage()) OR (t.created_by = (SELECT auth.uid()) AND t.status <> 'approved' AND (SELECT public.nafes_can_record()))));
CREATE POLICY nafes_links_delete ON public.nafes_question_outcomes FOR DELETE TO authenticated
  USING (test_id IN (SELECT t.id FROM public.nafes_tests t WHERE (SELECT public.nafes_can_manage()) OR (t.created_by = (SELECT auth.uid()) AND t.status <> 'approved' AND (SELECT public.nafes_can_record()))));

-- ---------- student results ----------
CREATE TABLE public.nafes_student_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  test_id uuid NOT NULL REFERENCES public.nafes_tests(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  class_id uuid REFERENCES public.classes(id) ON DELETE SET NULL,
  class_name text NOT NULL DEFAULT '',
  total_score numeric(7,2) CHECK (total_score IS NULL OR total_score >= 0),
  is_absent boolean NOT NULL DEFAULT false,
  recorded_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (test_id, student_id)
);
CREATE INDEX nafes_results_student_idx ON public.nafes_student_results (student_id);
CREATE INDEX nafes_results_class_idx ON public.nafes_student_results (class_id);
CREATE INDEX nafes_results_recorded_by_idx ON public.nafes_student_results (recorded_by);
CREATE INDEX nafes_results_updated_by_idx ON public.nafes_student_results (updated_by);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.nafes_student_results TO authenticated;
GRANT ALL ON public.nafes_student_results TO service_role;
ALTER TABLE public.nafes_student_results ENABLE ROW LEVEL SECURITY;
CREATE POLICY nafes_results_select ON public.nafes_student_results FOR SELECT TO authenticated
  USING (test_id IN (SELECT t.id FROM public.nafes_tests t)
    AND ((SELECT public.nafes_can_view_all()) OR class_id IN (SELECT public.nafes_teacher_class_ids()) OR recorded_by = (SELECT auth.uid())));
CREATE POLICY nafes_results_insert ON public.nafes_student_results FOR INSERT TO authenticated
  WITH CHECK (recorded_by = (SELECT auth.uid()) AND test_id IN (SELECT t.id FROM public.nafes_tests t)
    AND ((SELECT public.nafes_can_manage()) OR ((SELECT public.nafes_can_record()) AND class_id IN (SELECT public.nafes_teacher_class_ids()))));
CREATE POLICY nafes_results_update ON public.nafes_student_results FOR UPDATE TO authenticated
  USING (test_id IN (SELECT t.id FROM public.nafes_tests t)
    AND ((SELECT public.nafes_can_manage()) OR ((SELECT public.nafes_can_record()) AND class_id IN (SELECT public.nafes_teacher_class_ids()))))
  WITH CHECK (test_id IN (SELECT t.id FROM public.nafes_tests t)
    AND ((SELECT public.nafes_can_manage()) OR ((SELECT public.nafes_can_record()) AND class_id IN (SELECT public.nafes_teacher_class_ids()))));
CREATE POLICY nafes_results_delete ON public.nafes_student_results FOR DELETE TO authenticated
  USING (test_id IN (SELECT t.id FROM public.nafes_tests t)
    AND ((SELECT public.nafes_can_manage()) OR ((SELECT public.nafes_can_record()) AND class_id IN (SELECT public.nafes_teacher_class_ids()))));
CREATE TRIGGER nafes_results_updated_at BEFORE UPDATE ON public.nafes_student_results FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE POLICY nafes_tests_delete ON public.nafes_tests FOR DELETE TO authenticated
  USING (school_id = (SELECT public.nafes_staff_school())
    AND ((SELECT public.nafes_can_manage()) OR (created_by = (SELECT auth.uid()) AND status <> 'approved' AND (SELECT public.nafes_can_record())))
    AND NOT EXISTS (SELECT 1 FROM public.nafes_student_results r WHERE r.test_id = nafes_tests.id));

-- ---------- per-question scores ----------
CREATE TABLE public.nafes_question_scores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  result_id uuid NOT NULL REFERENCES public.nafes_student_results(id) ON DELETE CASCADE,
  question_id uuid NOT NULL REFERENCES public.nafes_test_questions(id) ON DELETE CASCADE,
  test_id uuid NOT NULL REFERENCES public.nafes_tests(id) ON DELETE CASCADE,
  score numeric(6,2) NOT NULL CHECK (score >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (result_id, question_id)
);
CREATE INDEX nafes_question_scores_question_idx ON public.nafes_question_scores (question_id);
CREATE INDEX nafes_question_scores_test_idx ON public.nafes_question_scores (test_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.nafes_question_scores TO authenticated;
GRANT ALL ON public.nafes_question_scores TO service_role;
ALTER TABLE public.nafes_question_scores ENABLE ROW LEVEL SECURITY;
CREATE POLICY nafes_qscores_select ON public.nafes_question_scores FOR SELECT TO authenticated
  USING (result_id IN (SELECT r.id FROM public.nafes_student_results r));
CREATE POLICY nafes_qscores_insert ON public.nafes_question_scores FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.nafes_can_record()) AND result_id IN (SELECT r.id FROM public.nafes_student_results r));
CREATE POLICY nafes_qscores_update ON public.nafes_question_scores FOR UPDATE TO authenticated
  USING ((SELECT public.nafes_can_record()) AND result_id IN (SELECT r.id FROM public.nafes_student_results r))
  WITH CHECK ((SELECT public.nafes_can_record()) AND result_id IN (SELECT r.id FROM public.nafes_student_results r));
CREATE POLICY nafes_qscores_delete ON public.nafes_question_scores FOR DELETE TO authenticated
  USING ((SELECT public.nafes_can_record()) AND result_id IN (SELECT r.id FROM public.nafes_student_results r));
CREATE TRIGGER nafes_qscores_updated_at BEFORE UPDATE ON public.nafes_question_scores FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------- score edit log (written by triggers only) ----------
CREATE TABLE public.nafes_score_edits (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  test_id uuid NOT NULL REFERENCES public.nafes_tests(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  question_id uuid REFERENCES public.nafes_test_questions(id) ON DELETE SET NULL,
  question_number integer,
  old_score numeric(7,2),
  new_score numeric(7,2),
  change text NOT NULL DEFAULT 'update' CHECK (change IN ('update','delete','absent','present')),
  edited_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  edited_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX nafes_score_edits_test_idx ON public.nafes_score_edits (test_id, edited_at DESC);
CREATE INDEX nafes_score_edits_student_idx ON public.nafes_score_edits (student_id);
CREATE INDEX nafes_score_edits_question_idx ON public.nafes_score_edits (question_id);
CREATE INDEX nafes_score_edits_edited_by_idx ON public.nafes_score_edits (edited_by);
GRANT SELECT ON public.nafes_score_edits TO authenticated;
GRANT ALL ON public.nafes_score_edits TO service_role;
ALTER TABLE public.nafes_score_edits ENABLE ROW LEVEL SECURITY;
CREATE POLICY nafes_score_edits_select ON public.nafes_score_edits FOR SELECT TO authenticated
  USING (test_id IN (SELECT t.id FROM public.nafes_tests t) AND ((SELECT public.nafes_can_view_all()) OR edited_by = (SELECT auth.uid())));

-- ---------- remediation ----------
CREATE TABLE public.nafes_remediation_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  outcome_id uuid NOT NULL REFERENCES public.tanafas_outcomes(id) ON DELETE RESTRICT,
  subject_id uuid NOT NULL REFERENCES public.tanafas_subjects(id) ON DELETE RESTRICT,
  grade_id uuid NOT NULL REFERENCES public.grades(id) ON DELETE RESTRICT,
  class_id uuid REFERENCES public.classes(id) ON DELETE SET NULL,
  baseline_test_id uuid REFERENCES public.nafes_tests(id) ON DELETE SET NULL,
  followup_test_id uuid REFERENCES public.nafes_tests(id) ON DELETE SET NULL,
  title text NOT NULL CHECK (btrim(title) <> ''),
  skill text,
  action text,
  activities text,
  teacher_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  planned_on date,
  executed_on date,
  status text NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','in_progress','done')),
  notes text,
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX nafes_plans_school_idx ON public.nafes_remediation_plans (school_id, created_at DESC);
CREATE INDEX nafes_plans_outcome_idx ON public.nafes_remediation_plans (outcome_id);
CREATE INDEX nafes_plans_subject_idx ON public.nafes_remediation_plans (subject_id);
CREATE INDEX nafes_plans_grade_idx ON public.nafes_remediation_plans (grade_id);
CREATE INDEX nafes_plans_class_idx ON public.nafes_remediation_plans (class_id);
CREATE INDEX nafes_plans_baseline_idx ON public.nafes_remediation_plans (baseline_test_id);
CREATE INDEX nafes_plans_followup_idx ON public.nafes_remediation_plans (followup_test_id);
CREATE INDEX nafes_plans_teacher_idx ON public.nafes_remediation_plans (teacher_id);
CREATE INDEX nafes_plans_created_by_idx ON public.nafes_remediation_plans (created_by);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.nafes_remediation_plans TO authenticated;
GRANT ALL ON public.nafes_remediation_plans TO service_role;
ALTER TABLE public.nafes_remediation_plans ENABLE ROW LEVEL SECURITY;
CREATE POLICY nafes_plans_select ON public.nafes_remediation_plans FOR SELECT TO authenticated
  USING (school_id = (SELECT public.nafes_staff_school()));
CREATE POLICY nafes_plans_insert ON public.nafes_remediation_plans FOR INSERT TO authenticated
  WITH CHECK (school_id = (SELECT public.nafes_staff_school()) AND created_by = (SELECT auth.uid()) AND (SELECT public.nafes_can_record()));
CREATE POLICY nafes_plans_update ON public.nafes_remediation_plans FOR UPDATE TO authenticated
  USING (school_id = (SELECT public.nafes_staff_school()) AND ((SELECT public.nafes_can_manage()) OR ((SELECT public.nafes_can_record()) AND (created_by = (SELECT auth.uid()) OR teacher_id = (SELECT auth.uid())))))
  WITH CHECK (school_id = (SELECT public.nafes_staff_school()) AND ((SELECT public.nafes_can_manage()) OR ((SELECT public.nafes_can_record()) AND (created_by = (SELECT auth.uid()) OR teacher_id = (SELECT auth.uid())))));
CREATE POLICY nafes_plans_delete ON public.nafes_remediation_plans FOR DELETE TO authenticated
  USING (school_id = (SELECT public.nafes_staff_school()) AND ((SELECT public.nafes_can_manage()) OR ((SELECT public.nafes_can_record()) AND created_by = (SELECT auth.uid()))));
CREATE TRIGGER nafes_plans_updated_at BEFORE UPDATE ON public.nafes_remediation_plans FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.nafes_remediation_students (
  plan_id uuid NOT NULL REFERENCES public.nafes_remediation_plans(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (plan_id, student_id)
);
CREATE INDEX nafes_plan_students_student_idx ON public.nafes_remediation_students (student_id);
GRANT SELECT, INSERT, DELETE ON public.nafes_remediation_students TO authenticated;
GRANT ALL ON public.nafes_remediation_students TO service_role;
ALTER TABLE public.nafes_remediation_students ENABLE ROW LEVEL SECURITY;
CREATE POLICY nafes_plan_students_select ON public.nafes_remediation_students FOR SELECT TO authenticated
  USING (plan_id IN (SELECT p.id FROM public.nafes_remediation_plans p));
CREATE POLICY nafes_plan_students_insert ON public.nafes_remediation_students FOR INSERT TO authenticated
  WITH CHECK (plan_id IN (SELECT p.id FROM public.nafes_remediation_plans p WHERE (SELECT public.nafes_can_manage()) OR ((SELECT public.nafes_can_record()) AND (p.created_by = (SELECT auth.uid()) OR p.teacher_id = (SELECT auth.uid())))));
CREATE POLICY nafes_plan_students_delete ON public.nafes_remediation_students FOR DELETE TO authenticated
  USING (plan_id IN (SELECT p.id FROM public.nafes_remediation_plans p WHERE (SELECT public.nafes_can_manage()) OR ((SELECT public.nafes_can_record()) AND (p.created_by = (SELECT auth.uid()) OR p.teacher_id = (SELECT auth.uid())))));

-- ---------- guards ----------
CREATE OR REPLACE FUNCTION public.nafes_guard_test() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_questions integer; v_sum numeric; v_bad integer;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.school_id <> OLD.school_id OR NEW.created_by <> OLD.created_by THEN RAISE EXCEPTION 'لا يمكن تغيير مدرسة الاختبار أو منشئه'; END IF;
    IF (NEW.subject_id <> OLD.subject_id OR NEW.grade_id <> OLD.grade_id) AND (
         EXISTS (SELECT 1 FROM public.nafes_question_outcomes l WHERE l.test_id = NEW.id)
      OR EXISTS (SELECT 1 FROM public.nafes_student_results r WHERE r.test_id = NEW.id)) THEN
      RAISE EXCEPTION 'لا يمكن تغيير مادة الاختبار أو صفه بعد ربط الأسئلة أو رصد الدرجات';
    END IF;
    IF NEW.entry_mode <> OLD.entry_mode AND EXISTS (SELECT 1 FROM public.nafes_student_results r WHERE r.test_id = NEW.id) THEN
      RAISE EXCEPTION 'لا يمكن تغيير نمط الرصد بعد رصد درجات';
    END IF;
    IF NEW.total_score < OLD.total_score AND EXISTS (SELECT 1 FROM public.nafes_student_results r WHERE r.test_id = NEW.id AND r.total_score > NEW.total_score) THEN
      RAISE EXCEPTION 'توجد درجات مرصودة أعلى من الدرجة الكلية الجديدة';
    END IF;
  END IF;
  IF NEW.status = 'approved' AND (TG_OP = 'INSERT' OR OLD.status <> 'approved') THEN
    IF auth.uid() IS NOT NULL AND NOT public.nafes_can_manage() THEN RAISE EXCEPTION 'اعتماد الاختبار للإدارة فقط'; END IF;
    IF NEW.entry_mode = 'detailed' THEN
      SELECT count(*), coalesce(sum(q.max_score), 0) INTO v_questions, v_sum FROM public.nafes_test_questions q WHERE q.test_id = NEW.id;
      IF v_questions = 0 THEN RAISE EXCEPTION 'أضف أسئلة الاختبار واربطها بالنواتج قبل الاعتماد'; END IF;
      IF v_sum <> NEW.total_score THEN RAISE EXCEPTION 'مجموع درجات الأسئلة (%) لا يطابق الدرجة الكلية (%)', v_sum, NEW.total_score; END IF;
      SELECT count(*) INTO v_bad FROM public.nafes_test_questions q
        WHERE q.test_id = NEW.id AND coalesce((SELECT sum(l.weight) FROM public.nafes_question_outcomes l WHERE l.question_id = q.id), 0) <> 100;
      IF v_bad > 0 THEN RAISE EXCEPTION 'يوجد % سؤال غير مربوط بنواتج مجموع أوزانها 100٪', v_bad; END IF;
    END IF;
    NEW.approved_by := auth.uid(); NEW.approved_at := now();
  ELSIF NEW.status <> 'approved' THEN
    NEW.approved_by := NULL; NEW.approved_at := NULL;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER nafes_tests_guard BEFORE INSERT OR UPDATE ON public.nafes_tests FOR EACH ROW EXECUTE FUNCTION public.nafes_guard_test();
CREATE TRIGGER nafes_tests_updated_at BEFORE UPDATE ON public.nafes_tests FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER audit_nafes_tests AFTER INSERT OR UPDATE OR DELETE ON public.nafes_tests FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();

CREATE OR REPLACE FUNCTION public.nafes_guard_question() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF EXISTS (SELECT 1 FROM public.nafes_tests t WHERE t.id = OLD.test_id)
       AND EXISTS (SELECT 1 FROM public.nafes_question_scores s WHERE s.question_id = OLD.id) THEN
      RAISE EXCEPTION 'لا يمكن حذف سؤال رُصدت له درجات';
    END IF;
    RETURN OLD;
  END IF;
  IF NEW.test_id <> OLD.test_id THEN RAISE EXCEPTION 'لا يمكن نقل السؤال إلى اختبار آخر'; END IF;
  IF NEW.max_score < OLD.max_score AND EXISTS (SELECT 1 FROM public.nafes_question_scores s WHERE s.question_id = NEW.id AND s.score > NEW.max_score) THEN
    RAISE EXCEPTION 'توجد درجات مرصودة أعلى من درجة السؤال الجديدة';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER nafes_questions_guard BEFORE UPDATE OR DELETE ON public.nafes_test_questions FOR EACH ROW EXECUTE FUNCTION public.nafes_guard_question();

CREATE OR REPLACE FUNCTION public.nafes_guard_link() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_test record; v_outcome record;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.question_id <> OLD.question_id THEN RAISE EXCEPTION 'لا يمكن نقل الربط إلى سؤال آخر'; END IF;
  SELECT t.id, t.subject_id, t.grade_id INTO v_test FROM public.nafes_test_questions q JOIN public.nafes_tests t ON t.id = q.test_id WHERE q.id = NEW.question_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'السؤال غير موجود'; END IF;
  NEW.test_id := v_test.id;
  IF TG_OP = 'UPDATE' AND NEW.outcome_id = OLD.outcome_id THEN
    NEW.outcome_code := OLD.outcome_code; NEW.outcome_title := OLD.outcome_title;
    NEW.outcome_description := OLD.outcome_description; NEW.domain_name := OLD.domain_name;
    RETURN NEW;
  END IF;
  SELECT o.subject_id, o.grade_id, o.title, o.description, o.official_code, d.name AS domain_name INTO v_outcome
    FROM public.tanafas_outcomes o LEFT JOIN public.tanafas_subdomains d ON d.id = o.subdomain_id WHERE o.id = NEW.outcome_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'ناتج التعلم غير موجود في تنافس'; END IF;
  IF v_outcome.subject_id <> v_test.subject_id OR v_outcome.grade_id IS DISTINCT FROM v_test.grade_id THEN
    RAISE EXCEPTION 'ناتج التعلم لا يتبع مادة الاختبار وصفه';
  END IF;
  NEW.outcome_title := v_outcome.title;
  NEW.outcome_description := v_outcome.description;
  NEW.domain_name := v_outcome.domain_name;
  NEW.outcome_code := coalesce(nullif(btrim(v_outcome.official_code), ''), nullif(btrim(NEW.outcome_code), ''), '');
  RETURN NEW;
END $$;
CREATE TRIGGER nafes_links_guard BEFORE INSERT OR UPDATE ON public.nafes_question_outcomes FOR EACH ROW EXECUTE FUNCTION public.nafes_guard_link();

CREATE OR REPLACE FUNCTION public.nafes_guard_result() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_test record; v_student record;
BEGIN
  SELECT t.school_id, t.grade_id, t.total_score, t.status, t.entry_mode INTO v_test FROM public.nafes_tests t WHERE t.id = NEW.test_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'الاختبار غير موجود'; END IF;
  IF v_test.status = 'draft' THEN RAISE EXCEPTION 'الاختبار قيد الإعداد؛ اجعله «جاهز للرصد» أولًا'; END IF;
  IF v_test.status = 'approved' AND auth.uid() IS NOT NULL AND NOT public.nafes_can_manage() THEN
    RAISE EXCEPTION 'الاختبار معتمد؛ تعديل درجاته للإدارة فقط';
  END IF;
  IF TG_OP = 'INSERT' THEN
    SELECT s.school_id, s.class_id, c.grade_id, c.name AS class_name INTO v_student
      FROM public.students s LEFT JOIN public.classes c ON c.id = s.class_id WHERE s.id = NEW.student_id;
    IF NOT FOUND OR v_student.school_id <> v_test.school_id THEN RAISE EXCEPTION 'الطالب لا يتبع مدرسة الاختبار'; END IF;
    IF v_student.grade_id IS DISTINCT FROM v_test.grade_id THEN RAISE EXCEPTION 'الطالب ليس في صف الاختبار'; END IF;
    NEW.class_id := v_student.class_id; NEW.class_name := coalesce(v_student.class_name, '');
    NEW.recorded_by := coalesce(NEW.recorded_by, auth.uid());
  ELSE
    IF NEW.test_id <> OLD.test_id OR NEW.student_id <> OLD.student_id THEN RAISE EXCEPTION 'لا يمكن نقل النتيجة إلى طالب أو اختبار آخر'; END IF;
    NEW.class_id := OLD.class_id; NEW.class_name := OLD.class_name; NEW.recorded_by := OLD.recorded_by; NEW.created_at := OLD.created_at;
    NEW.updated_by := coalesce(auth.uid(), NEW.updated_by);
  END IF;
  IF NEW.is_absent THEN NEW.total_score := NULL; END IF;
  IF NEW.total_score IS NOT NULL THEN
    IF v_test.entry_mode <> 'total' THEN RAISE EXCEPTION 'هذا الاختبار يُرصد تفصيليًا لكل سؤال'; END IF;
    IF NEW.total_score > v_test.total_score THEN RAISE EXCEPTION 'الدرجة (%) أعلى من الدرجة الكلية (%)', NEW.total_score, v_test.total_score; END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER nafes_results_guard BEFORE INSERT OR UPDATE ON public.nafes_student_results FOR EACH ROW EXECUTE FUNCTION public.nafes_guard_result();

CREATE OR REPLACE FUNCTION public.nafes_guard_question_score() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_res record; v_q record; v_test record;
BEGIN
  IF TG_OP = 'UPDATE' AND (NEW.result_id <> OLD.result_id OR NEW.question_id <> OLD.question_id) THEN RAISE EXCEPTION 'لا يمكن نقل الدرجة إلى سؤال أو طالب آخر'; END IF;
  SELECT r.test_id, r.is_absent INTO v_res FROM public.nafes_student_results r WHERE r.id = NEW.result_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'نتيجة الطالب غير موجودة'; END IF;
  SELECT q.test_id, q.max_score INTO v_q FROM public.nafes_test_questions q WHERE q.id = NEW.question_id;
  IF NOT FOUND OR v_q.test_id <> v_res.test_id THEN RAISE EXCEPTION 'السؤال لا يتبع هذا الاختبار'; END IF;
  SELECT t.status, t.entry_mode INTO v_test FROM public.nafes_tests t WHERE t.id = v_q.test_id;
  IF v_test.entry_mode <> 'detailed' THEN RAISE EXCEPTION 'هذا الاختبار يُرصد بالدرجة الإجمالية فقط'; END IF;
  IF v_test.status = 'draft' THEN RAISE EXCEPTION 'الاختبار قيد الإعداد؛ اجعله «جاهز للرصد» أولًا'; END IF;
  IF v_test.status = 'approved' AND auth.uid() IS NOT NULL AND NOT public.nafes_can_manage() THEN RAISE EXCEPTION 'الاختبار معتمد؛ تعديل درجاته للإدارة فقط'; END IF;
  IF v_res.is_absent THEN RAISE EXCEPTION 'الطالب مسجل غائبًا عن الاختبار'; END IF;
  IF NEW.score > v_q.max_score THEN RAISE EXCEPTION 'الدرجة (%) أعلى من درجة السؤال (%)', NEW.score, v_q.max_score; END IF;
  NEW.test_id := v_q.test_id;
  RETURN NEW;
END $$;
CREATE TRIGGER nafes_qscores_guard BEFORE INSERT OR UPDATE ON public.nafes_question_scores FOR EACH ROW EXECUTE FUNCTION public.nafes_guard_question_score();

CREATE OR REPLACE FUNCTION public.nafes_guard_plan() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_outcome record;
BEGIN
  IF TG_OP = 'UPDATE' AND (NEW.school_id <> OLD.school_id OR NEW.created_by <> OLD.created_by) THEN RAISE EXCEPTION 'لا يمكن تغيير مدرسة الخطة أو منشئها'; END IF;
  SELECT o.subject_id, o.grade_id INTO v_outcome FROM public.tanafas_outcomes o WHERE o.id = NEW.outcome_id;
  IF NOT FOUND OR v_outcome.grade_id IS NULL THEN RAISE EXCEPTION 'ناتج التعلم غير موجود أو غير مرتبط بصف'; END IF;
  NEW.subject_id := v_outcome.subject_id; NEW.grade_id := v_outcome.grade_id;
  RETURN NEW;
END $$;
CREATE TRIGGER nafes_plans_guard BEFORE INSERT OR UPDATE ON public.nafes_remediation_plans FOR EACH ROW EXECUTE FUNCTION public.nafes_guard_plan();

-- ---------- score edit logging ----------
CREATE OR REPLACE FUNCTION public.nafes_log_result_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF EXISTS (SELECT 1 FROM public.nafes_tests t WHERE t.id = OLD.test_id) THEN
      INSERT INTO public.nafes_score_edits (test_id, student_id, question_id, question_number, old_score, new_score, change, edited_by)
        SELECT OLD.test_id, OLD.student_id, q.id, q.question_number, s.score, NULL, 'delete', auth.uid()
        FROM public.nafes_question_scores s JOIN public.nafes_test_questions q ON q.id = s.question_id WHERE s.result_id = OLD.id;
      INSERT INTO public.nafes_score_edits (test_id, student_id, old_score, new_score, change, edited_by)
        VALUES (OLD.test_id, OLD.student_id, OLD.total_score, NULL, 'delete', auth.uid());
    END IF;
    RETURN OLD;
  END IF;
  IF NEW.is_absent <> OLD.is_absent THEN
    INSERT INTO public.nafes_score_edits (test_id, student_id, old_score, new_score, change, edited_by)
      VALUES (NEW.test_id, NEW.student_id, OLD.total_score, NEW.total_score, CASE WHEN NEW.is_absent THEN 'absent' ELSE 'present' END, auth.uid());
    IF NEW.is_absent THEN DELETE FROM public.nafes_question_scores s WHERE s.result_id = NEW.id; END IF;
  ELSIF NEW.total_score IS DISTINCT FROM OLD.total_score THEN
    INSERT INTO public.nafes_score_edits (test_id, student_id, old_score, new_score, change, edited_by)
      VALUES (NEW.test_id, NEW.student_id, OLD.total_score, NEW.total_score, 'update', auth.uid());
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER nafes_results_log_delete BEFORE DELETE ON public.nafes_student_results FOR EACH ROW EXECUTE FUNCTION public.nafes_log_result_change();
CREATE TRIGGER nafes_results_log_update AFTER UPDATE ON public.nafes_student_results FOR EACH ROW EXECUTE FUNCTION public.nafes_log_result_change();

CREATE OR REPLACE FUNCTION public.nafes_log_question_score() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_student uuid; v_number integer;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.score IS NOT DISTINCT FROM OLD.score THEN RETURN NEW; END IF;
  SELECT r.student_id INTO v_student FROM public.nafes_student_results r WHERE r.id = OLD.result_id;
  SELECT q.question_number INTO v_number FROM public.nafes_test_questions q WHERE q.id = OLD.question_id;
  IF v_student IS NOT NULL AND v_number IS NOT NULL AND EXISTS (SELECT 1 FROM public.nafes_tests t WHERE t.id = OLD.test_id) THEN
    INSERT INTO public.nafes_score_edits (test_id, student_id, question_id, question_number, old_score, new_score, change, edited_by)
      VALUES (OLD.test_id, v_student, OLD.question_id, v_number, OLD.score, CASE WHEN TG_OP = 'UPDATE' THEN NEW.score END, CASE WHEN TG_OP = 'UPDATE' THEN 'update' ELSE 'delete' END, auth.uid());
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;
CREATE TRIGGER nafes_qscores_log AFTER UPDATE OR DELETE ON public.nafes_question_scores FOR EACH ROW EXECUTE FUNCTION public.nafes_log_question_score();

REVOKE EXECUTE ON FUNCTION public.nafes_guard_test(), public.nafes_guard_question(), public.nafes_guard_link(), public.nafes_guard_result(), public.nafes_guard_question_score(), public.nafes_guard_plan(), public.nafes_log_result_change(), public.nafes_log_question_score() FROM PUBLIC, anon, authenticated;

-- ---------- documented deletion ----------
CREATE OR REPLACE FUNCTION public.nafes_delete_test(_test_id uuid, _reason text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_test public.nafes_tests; v_results integer;
BEGIN
  SELECT * INTO v_test FROM public.nafes_tests t WHERE t.id = _test_id;
  IF NOT FOUND OR v_test.school_id IS DISTINCT FROM public.nafes_staff_school() THEN RAISE EXCEPTION 'الاختبار غير موجود'; END IF;
  SELECT count(*) INTO v_results FROM public.nafes_student_results r WHERE r.test_id = _test_id;
  IF v_results > 0 THEN
    IF NOT public.nafes_can_manage() THEN RAISE EXCEPTION 'حذف اختبار رُصدت له نتائج متاح للإدارة فقط'; END IF;
    IF coalesce(btrim(_reason), '') = '' THEN RAISE EXCEPTION 'اكتب سبب حذف الاختبار'; END IF;
  ELSIF NOT (public.nafes_can_manage() OR (v_test.created_by = auth.uid() AND v_test.status <> 'approved' AND public.nafes_can_record())) THEN
    RAISE EXCEPTION 'غير مصرح لك بحذف هذا الاختبار';
  END IF;
  INSERT INTO public.audit_logs (school_id, actor_id, action, entity_type, entity_id, details)
    VALUES (v_test.school_id, auth.uid(), 'delete_nafes_test_reason', 'nafes_tests', _test_id::text,
      jsonb_build_object('reason', coalesce(btrim(_reason), ''), 'title', v_test.title, 'test_date', v_test.test_date, 'results', v_results));
  DELETE FROM public.nafes_tests t WHERE t.id = _test_id;
END $$;
REVOKE EXECUTE ON FUNCTION public.nafes_delete_test(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.nafes_delete_test(uuid, text) TO authenticated, service_role;

-- ---------- derived reads (never stored) ----------
CREATE VIEW public.nafes_result_totals WITH (security_invoker = true) AS
SELECT r.id AS result_id, r.test_id, r.student_id, r.class_id, r.class_name, r.is_absent, r.recorded_by, r.updated_at,
  CASE WHEN r.is_absent THEN NULL WHEN t.entry_mode = 'total' THEN r.total_score ELSE qs.score END AS score,
  coalesce(qs.answered, 0) AS answered_count
FROM public.nafes_student_results r
JOIN public.nafes_tests t ON t.id = r.test_id
LEFT JOIN LATERAL (SELECT sum(s.score) AS score, count(*)::integer AS answered FROM public.nafes_question_scores s WHERE s.result_id = r.id) qs ON true;

CREATE VIEW public.nafes_outcome_results WITH (security_invoker = true) AS
SELECT r.test_id, r.id AS result_id, r.student_id, r.class_id, l.outcome_id,
  count(*)::integer AS question_count,
  count(s.id)::integer AS answered_count,
  (sum(q.max_score * l.weight / 100.0) FILTER (WHERE s.id IS NOT NULL))::numeric(9,2) AS max_score,
  (sum(s.score * l.weight / 100.0) FILTER (WHERE s.id IS NOT NULL))::numeric(9,2) AS score
FROM public.nafes_student_results r
JOIN public.nafes_tests t ON t.id = r.test_id AND t.entry_mode = 'detailed'
JOIN public.nafes_test_questions q ON q.test_id = r.test_id
JOIN public.nafes_question_outcomes l ON l.question_id = q.id
LEFT JOIN public.nafes_question_scores s ON s.result_id = r.id AND s.question_id = q.id
WHERE NOT r.is_absent
GROUP BY r.test_id, r.id, r.student_id, r.class_id, l.outcome_id
HAVING count(s.id) > 0;

GRANT SELECT ON public.nafes_result_totals, public.nafes_outcome_results TO authenticated;
GRANT ALL ON public.nafes_result_totals, public.nafes_outcome_results TO service_role;

-- ---------- private files (school folder / test folder / file) ----------
CREATE POLICY nafes_tests_files_read ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'nafes-tests' AND (storage.foldername(name))[1] = (SELECT public.nafes_staff_school())::text);
CREATE POLICY nafes_tests_files_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'nafes-tests' AND (storage.foldername(name))[1] = (SELECT public.nafes_staff_school())::text AND (SELECT public.nafes_can_record()));
CREATE POLICY nafes_tests_files_update ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'nafes-tests' AND (storage.foldername(name))[1] = (SELECT public.nafes_staff_school())::text AND (owner_id = (SELECT auth.uid())::text OR (SELECT public.nafes_can_manage())))
  WITH CHECK (bucket_id = 'nafes-tests' AND (storage.foldername(name))[1] = (SELECT public.nafes_staff_school())::text AND (owner_id = (SELECT auth.uid())::text OR (SELECT public.nafes_can_manage())));
CREATE POLICY nafes_tests_files_delete ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'nafes-tests' AND (storage.foldername(name))[1] = (SELECT public.nafes_staff_school())::text AND (owner_id = (SELECT auth.uid())::text OR (SELECT public.nafes_can_manage())));