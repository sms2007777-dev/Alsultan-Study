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
  v_marker text := 'exam-score:' || NEW.id::text;
  v_body text;
  v_actor uuid := auth.uid();
  r record;
BEGIN
  SELECT s.full_name, c.name, g.name, e.title, e.exam_date, sub.name, p.full_name
    INTO v_student_name, v_class_name, v_grade_name, v_exam_title, v_exam_date, v_subject_name, v_teacher_name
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
    || ' — الدرجة: ' || NEW.score::text || ' من ٢٠'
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

CREATE TRIGGER notify_admins_exam_score
AFTER INSERT ON public.exam_scores
FOR EACH ROW EXECUTE FUNCTION public.notify_exam_score_recorded();