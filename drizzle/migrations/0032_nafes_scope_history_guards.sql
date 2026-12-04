CREATE INDEX IF NOT EXISTS nafes_settings_updated_by_idx ON public.nafes_settings(updated_by);

CREATE OR REPLACE FUNCTION public.nafes_write_scope() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE tid uuid; rid uuid; cid uuid; t public.nafes_tests; o record; p public.nafes_remediation_plans; actor uuid := auth.uid(); sc uuid;
BEGIN
  IF TG_TABLE_NAME='nafes_tests' THEN
    IF TG_OP='DELETE' THEN RETURN OLD; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.grades g WHERE g.id=NEW.grade_id AND g.school_id=NEW.school_id AND g.level_number IN (3,6))
      OR NOT EXISTS (SELECT 1 FROM public.tanafas_subjects s WHERE s.id=NEW.subject_id AND s.school_id=NEW.school_id) THEN
      RAISE EXCEPTION 'مادة الاختبار وصفه يجب أن يتبعا المدرسة، والصف الثالث أو السادس فقط'; END IF;
    IF NEW.term_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.school_terms st WHERE st.id=NEW.term_id AND st.school_id=NEW.school_id) THEN RAISE EXCEPTION 'الفصل الدراسي لا يتبع المدرسة'; END IF;
    IF TG_OP='UPDATE' AND EXISTS(SELECT 1 FROM public.nafes_student_results r WHERE r.test_id=OLD.id)
      AND (NEW.total_score<>OLD.total_score OR NEW.question_count<>OLD.question_count) THEN RAISE EXCEPTION 'لا يمكن تغيير الدرجة الكلية أو عدد الأسئلة بعد بدء الرصد'; END IF;
    IF NEW.status IN ('ready','completed','approved') AND NEW.entry_mode='detailed' THEN
      IF NOT EXISTS(SELECT 1 FROM public.nafes_test_questions q WHERE q.test_id=NEW.id) THEN RAISE EXCEPTION 'أضف أسئلة الاختبار أولًا'; END IF;
      IF (SELECT coalesce(sum(q.max_score),0) FROM public.nafes_test_questions q WHERE q.test_id=NEW.id)<>NEW.total_score THEN RAISE EXCEPTION 'مجموع درجات الأسئلة لا يطابق الدرجة الكلية'; END IF;
      IF NEW.status='approved' AND NEW.question_count<>(SELECT count(*) FROM public.nafes_test_questions q WHERE q.test_id=NEW.id) THEN RAISE EXCEPTION 'عدد الأسئلة المضافة لا يطابق بيانات الاختبار'; END IF;
    END IF;
    RETURN NEW;
  ELSIF TG_TABLE_NAME IN ('nafes_test_questions','nafes_question_outcomes') THEN
    IF TG_OP='DELETE' THEN tid:=OLD.test_id; ELSE tid:=NEW.test_id; END IF;
    SELECT * INTO t FROM public.nafes_tests x WHERE x.id=tid;
    IF NOT FOUND AND TG_OP='DELETE' THEN RETURN OLD; END IF;
    IF EXISTS(SELECT 1 FROM public.nafes_student_results r WHERE r.test_id=tid) THEN
      IF TG_TABLE_NAME='nafes_test_questions' AND TG_OP='UPDATE' THEN
        IF NEW.question_number=OLD.question_number AND NEW.max_score=OLD.max_score THEN RETURN NEW; END IF;
      END IF;
      RAISE EXCEPTION 'المصفوفة ثابتة بعد بدء الرصد؛ أنشئ اختبارًا جديدًا لتغيير الأسئلة أو أوزان النواتج';
    END IF;
    IF t.status='approved' THEN RAISE EXCEPTION 'ألغ اعتماد الاختبار قبل تعديل مصفوفتِه'; END IF;
  ELSIF TG_TABLE_NAME IN ('nafes_student_results','nafes_question_scores') THEN
    IF TG_TABLE_NAME='nafes_student_results' THEN
      IF TG_OP='DELETE' THEN tid:=OLD.test_id; cid:=OLD.class_id; ELSE tid:=NEW.test_id; cid:=NEW.class_id; END IF;
    ELSE
      IF TG_OP='DELETE' THEN tid:=OLD.test_id; rid:=OLD.result_id; ELSE tid:=NEW.test_id; rid:=NEW.result_id; END IF;
      SELECT r.class_id,r.test_id INTO cid,tid FROM public.nafes_student_results r WHERE r.id=rid;
      IF NOT FOUND AND TG_OP='DELETE' THEN RETURN OLD; END IF;
    END IF;
    SELECT * INTO t FROM public.nafes_tests x WHERE x.id=tid;
    IF NOT FOUND AND TG_OP='DELETE' THEN RETURN OLD; END IF;
    IF actor IS NOT NULL THEN
      IF t.school_id IS DISTINCT FROM public.nafes_staff_school() OR NOT public.nafes_can_record() THEN RAISE EXCEPTION 'غير مصرح بالرصد'; END IF;
      IF NOT public.nafes_can_manage() AND (t.status='approved' OR NOT EXISTS(SELECT 1 FROM public.staff_class_assignments a WHERE a.staff_id=actor AND a.class_id=cid)) THEN
        RAISE EXCEPTION 'الرصد لفصول المعلم المسندة فقط، وتعديل المعتمد للإدارة فقط'; END IF;
    END IF;
  ELSIF TG_TABLE_NAME='nafes_remediation_plans' THEN
    IF TG_OP='DELETE' THEN RETURN OLD; END IF;
    IF NOT EXISTS(SELECT 1 FROM public.tanafas_subjects s WHERE s.id=NEW.subject_id AND s.school_id=NEW.school_id) THEN RAISE EXCEPTION 'ناتج المعالجة لا يتبع المدرسة'; END IF;
    IF NEW.class_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.classes c WHERE c.id=NEW.class_id AND c.school_id=NEW.school_id AND c.grade_id=NEW.grade_id) THEN RAISE EXCEPTION 'الفصل لا يتبع صف ناتج المعالجة'; END IF;
    IF NEW.teacher_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.profiles pr JOIN public.user_roles r ON r.user_id=pr.id WHERE pr.id=NEW.teacher_id AND pr.school_id=NEW.school_id AND pr.is_active AND r.role='teacher') THEN RAISE EXCEPTION 'اختر معلمًا نشطًا من المدرسة'; END IF;
    IF NEW.baseline_test_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.nafes_tests x JOIN public.nafes_question_outcomes l ON l.test_id=x.id WHERE x.id=NEW.baseline_test_id AND x.school_id=NEW.school_id AND l.outcome_id=NEW.outcome_id) THEN RAISE EXCEPTION 'اختبار القياس القبلي يجب أن يقيس الناتج نفسه'; END IF;
    IF NEW.followup_test_id IS NOT NULL THEN
      IF NOT EXISTS(SELECT 1 FROM public.nafes_tests x JOIN public.nafes_question_outcomes l ON l.test_id=x.id WHERE x.id=NEW.followup_test_id AND x.school_id=NEW.school_id AND l.outcome_id=NEW.outcome_id) THEN RAISE EXCEPTION 'اختبار قياس الأثر يجب أن يقيس الناتج نفسه'; END IF;
      IF NEW.followup_test_id=NEW.baseline_test_id THEN RAISE EXCEPTION 'القياس القبلي والبعدي يجب أن يكونا اختبارين مختلفين'; END IF;
      IF NEW.executed_on IS NOT NULL AND (SELECT test_date FROM public.nafes_tests WHERE id=NEW.followup_test_id)<NEW.executed_on THEN RAISE EXCEPTION 'اختبار قياس الأثر يجب أن يكون بعد تنفيذ المعالجة'; END IF;
      IF NEW.baseline_test_id IS NOT NULL AND (SELECT test_date FROM public.nafes_tests WHERE id=NEW.followup_test_id)<=(SELECT test_date FROM public.nafes_tests WHERE id=NEW.baseline_test_id) THEN RAISE EXCEPTION 'الاختبار البعدي يجب أن يكون بعد القبلي'; END IF;
    END IF;
  ELSIF TG_TABLE_NAME='nafes_remediation_students' THEN
    IF TG_OP='DELETE' THEN RETURN OLD; END IF;
    SELECT * INTO p FROM public.nafes_remediation_plans WHERE id=NEW.plan_id;
    IF NOT EXISTS(SELECT 1 FROM public.students st JOIN public.classes c ON c.id=st.class_id WHERE st.id=NEW.student_id AND st.school_id=p.school_id AND c.grade_id=p.grade_id) THEN RAISE EXCEPTION 'طالب المجموعة لا يتبع مدرسة المعالجة وصفها'; END IF;
    IF actor IS NOT NULL AND NOT public.nafes_can_manage() AND NOT EXISTS(SELECT 1 FROM public.students st JOIN public.staff_class_assignments a ON a.class_id=st.class_id WHERE st.id=NEW.student_id AND a.staff_id=actor) THEN RAISE EXCEPTION 'أضف طلاب فصولك المسندة فقط'; END IF;
  END IF;
  RETURN CASE WHEN TG_OP='DELETE' THEN OLD ELSE NEW END;
END $$;
REVOKE EXECUTE ON FUNCTION public.nafes_write_scope() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER zz_nafes_test_scope BEFORE INSERT OR UPDATE ON public.nafes_tests FOR EACH ROW EXECUTE FUNCTION public.nafes_write_scope();
CREATE TRIGGER zz_nafes_question_scope BEFORE INSERT OR UPDATE OR DELETE ON public.nafes_test_questions FOR EACH ROW EXECUTE FUNCTION public.nafes_write_scope();
CREATE TRIGGER zz_nafes_link_scope BEFORE INSERT OR UPDATE OR DELETE ON public.nafes_question_outcomes FOR EACH ROW EXECUTE FUNCTION public.nafes_write_scope();
CREATE TRIGGER zz_nafes_result_scope BEFORE INSERT OR UPDATE OR DELETE ON public.nafes_student_results FOR EACH ROW EXECUTE FUNCTION public.nafes_write_scope();
CREATE TRIGGER zz_nafes_qscore_scope BEFORE INSERT OR UPDATE OR DELETE ON public.nafes_question_scores FOR EACH ROW EXECUTE FUNCTION public.nafes_write_scope();
CREATE TRIGGER zz_nafes_plan_scope BEFORE INSERT OR UPDATE ON public.nafes_remediation_plans FOR EACH ROW EXECUTE FUNCTION public.nafes_write_scope();
CREATE TRIGGER zz_nafes_plan_member_scope BEFORE INSERT ON public.nafes_remediation_students FOR EACH ROW EXECUTE FUNCTION public.nafes_write_scope();