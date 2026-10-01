ALTER TABLE public.exams DROP CONSTRAINT exams_max_score_check;
ALTER TABLE public.exams ADD CONSTRAINT exams_max_score_check CHECK (max_score IN (10, 15, 20));

ALTER TABLE public.exam_scores ADD COLUMN points integer NOT NULL DEFAULT 0 CHECK (points BETWEEN 0 AND 20);

CREATE OR REPLACE FUNCTION public.calculate_exam_score_points()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_max_score integer;
BEGIN
  SELECT max_score INTO v_max_score FROM public.exams WHERE id = NEW.exam_id;
  IF v_max_score IS NULL OR NEW.score < 0 OR NEW.score > v_max_score THEN
    RAISE EXCEPTION 'درجة الاختبار يجب أن تكون بين 0 و %', COALESCE(v_max_score, 20);
  END IF;
  NEW.points := ROUND((NEW.score::numeric * 20) / v_max_score)::integer;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.calculate_exam_score_points() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER calculate_exam_score_points
BEFORE INSERT OR UPDATE OF score, exam_id ON public.exam_scores
FOR EACH ROW EXECUTE FUNCTION public.calculate_exam_score_points();

UPDATE public.exam_scores es
SET points = ROUND((es.score::numeric * 20) / e.max_score)::integer
FROM public.exams e
WHERE e.id = es.exam_id;

ALTER TABLE public.exam_scores DROP CONSTRAINT exam_scores_score_check;
ALTER TABLE public.exam_scores ADD CONSTRAINT exam_scores_score_check CHECK (score BETWEEN 0 AND 20);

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
    v_delta := NEW.points;
    v_actor := NEW.recorded_by;
  ELSIF TG_OP = 'UPDATE' THEN
    v_student_id := NEW.student_id;
    v_delta := NEW.points - OLD.points;
    v_actor := COALESCE(NEW.updated_by, NEW.recorded_by);
  ELSE
    v_student_id := OLD.student_id;
    v_delta := -OLD.points;
    v_actor := COALESCE(OLD.updated_by, OLD.recorded_by);
  END IF;

  IF v_delta = 0 THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  SELECT e.title INTO v_exam_title
  FROM public.exams e
  WHERE e.id = COALESCE(NEW.exam_id, OLD.exam_id);

  SELECT COALESCE(SUM(es.points), 0)::integer INTO v_balance
  FROM public.exam_scores es
  WHERE es.student_id = v_student_id;

  INSERT INTO public.student_points_ledger(student_id, source, reference_id, points, balance_after, notes, actor_id)
  VALUES (v_student_id, 'exam', COALESCE(NEW.exam_id, OLD.exam_id)::text, v_delta, v_balance, 'اختبار: ' || COALESCE(v_exam_title, 'غير محدد'), v_actor);

  RETURN COALESCE(NEW, OLD);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.apply_exam_score_points() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.notify_exam_score_recorded()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_student_name text;
  v_class_name text;
  v_grade_name text;
  v_teacher_name text;
  v_subject_name text;
  v_exam_title text;
  v_exam_date date;
  v_max_score integer;
  v_marker text := 'exam-score:' || NEW.id::text;
  v_body text;
  v_actor uuid := auth.uid();
  r record;
BEGIN
  SELECT s.full_name, c.name, g.name, e.title, e.exam_date, e.max_score, sub.name, p.full_name
    INTO v_student_name, v_class_name, v_grade_name, v_exam_title, v_exam_date, v_max_score, v_subject_name, v_teacher_name
  FROM public.exams e
  JOIN public.students s ON s.id = NEW.student_id
  LEFT JOIN public.classes c ON c.id = e.class_id
  LEFT JOIN public.grades g ON g.id = c.grade_id
  LEFT JOIN public.subjects sub ON sub.id = e.subject_id
  LEFT JOIN public.profiles p ON p.id = e.teacher_id
  WHERE e.id = NEW.exam_id;

  v_body := 'المعلم: ' || COALESCE(v_teacher_name, 'غير معروف')
    || ' — الطالب: ' || COALESCE(v_student_name, 'غير معروف')
    || ' — الصف: ' || COALESCE(v_grade_name, 'غير محدد')
    || ' — الفصل: ' || COALESCE(v_class_name, 'غير محدد')
    || ' — المادة: ' || COALESCE(v_subject_name, 'غير محددة')
    || ' — الاختبار: ' || COALESCE(v_exam_title, 'غير محدد')
    || ' — الدرجة: ' || NEW.score::text || ' من ' || v_max_score::text
    || ' — النقاط: ' || NEW.points::text || ' من 20'
    || ' — التاريخ الميلادي: ' || to_char(v_exam_date, 'DD/MM/YYYY')
    || ' [' || v_marker || ']';

  IF EXISTS (SELECT 1 FROM public.notifications n WHERE n.channel = 'in_app' AND n.body LIKE '%' || v_marker || '%') THEN
    RETURN NEW;
  END IF;

  FOR r IN SELECT DISTINCT ur.user_id FROM public.user_roles ur WHERE ur.role IN ('main_admin', 'principal') LOOP
    IF r.user_id IS DISTINCT FROM v_actor THEN
      INSERT INTO public.notifications(recipient_id, student_id, channel, title, body, status, sent_by, sent_at)
      VALUES (r.user_id, NEW.student_id, 'in_app', 'تنبيه: رصد درجة اختبار', v_body, 'sent', v_actor, now());
    END IF;
  END LOOP;

  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.notify_exam_score_recorded() FROM PUBLIC, anon, authenticated;