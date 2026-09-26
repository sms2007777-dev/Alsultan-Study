CREATE OR REPLACE FUNCTION public.notify_admins_instant()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_student uuid;
  v_title text;
  v_body text;
  v_marker text;
  v_student_name text;
  v_class_name text;
  v_grade_name text;
  v_recorder_name text;
  v_status_ar text;
  v_extra text;
  v_actor uuid := auth.uid();
  r record;
BEGIN
  IF TG_TABLE_NAME = 'attendance' THEN
    v_student := NEW.student_id;
    v_title := 'تنبيه: تسجيل غياب';
    v_marker := 'attendance:' || NEW.id::text;
  ELSIF TG_TABLE_NAME = 'behavior_violations' THEN
    v_student := NEW.student_id;
    v_title := 'تنبيه: تسجيل مخالفة سلوكية';
    v_marker := 'violation:' || NEW.id::text;
  ELSIF TG_TABLE_NAME = 'tanafas_achievements' THEN
    v_student := NEW.student_id;
    v_title := 'تنبيه: رصد إنجاز في تنافس';
    v_marker := 'tanafas:' || NEW.id::text;
  ELSE
    v_student := NEW.student_id;
    v_title := 'تنبيه: رصد مشاركة صفية';
    v_marker := 'participation:' || COALESCE(NEW.teacher_id::text,'-') || ':' || COALESCE(NEW.class_id::text,'-') || ':' || NEW.participation_date::text;
  END IF;

  SELECT s.full_name, c.name, g.name INTO v_student_name, v_class_name, v_grade_name
  FROM public.students s
  LEFT JOIN public.classes c ON c.id = s.class_id
  LEFT JOIN public.grades g ON g.id = c.grade_id
  WHERE s.id = v_student;

  IF TG_TABLE_NAME = 'class_participation' THEN
    SELECT p.full_name INTO v_recorder_name FROM public.profiles p WHERE p.id = NEW.teacher_id;
    v_body := 'المعلم: ' || COALESCE(v_recorder_name,'غير معروف')
      || ' — الطالب: ' || COALESCE(v_student_name,'غير معروف')
      || ' — الصف: ' || COALESCE(v_grade_name,'غير محدد')
      || ' — الفصل: ' || COALESCE(v_class_name,'غير محدد')
      || ' — التاريخ الميلادي: ' || to_char(NEW.participation_date, 'DD/MM/YYYY')
      || ' [' || v_marker || ']';
    IF EXISTS (SELECT 1 FROM public.notifications n WHERE n.channel='in_app' AND n.body LIKE '%' || v_marker || '%') THEN
      RETURN NEW;
    END IF;
  ELSIF TG_TABLE_NAME = 'attendance' THEN
    v_status_ar := CASE NEW.status::text
      WHEN 'absent' THEN 'غائب'
      WHEN 'excused' THEN 'غائب بعذر'
      WHEN 'present' THEN 'حاضر'
      ELSE NEW.status::text END;
    SELECT p.full_name INTO v_recorder_name FROM public.profiles p WHERE p.id = NEW.recorded_by;
    v_body := 'الطالب: ' || COALESCE(v_student_name,'غير معروف')
      || ' — الصف: ' || COALESCE(v_grade_name,'غير محدد')
      || ' — الفصل: ' || COALESCE(v_class_name,'غير محدد')
      || ' — الحالة: ' || v_status_ar
      || ' — التاريخ الميلادي: ' || to_char(NEW.attendance_date, 'DD/MM/YYYY')
      || ' — سجّله: ' || COALESCE(v_recorder_name,'غير معروف')
      || ' [' || v_marker || ']';
  ELSIF TG_TABLE_NAME = 'tanafas_achievements' THEN
    SELECT p.full_name INTO v_recorder_name FROM public.profiles p WHERE p.id = NEW.teacher_id;
    SELECT i.title INTO v_extra FROM public.tanafas_indicators i WHERE i.id = NEW.indicator_id;
    v_body := 'المعلم: ' || COALESCE(v_recorder_name,'غير معروف')
      || ' — الطالب: ' || COALESCE(v_student_name,'غير معروف')
      || ' — الصف: ' || COALESCE(v_grade_name,'غير محدد')
      || ' — الفصل: ' || COALESCE(v_class_name,'غير محدد')
      || ' — المؤشر: ' || COALESCE(v_extra,'غير محدد')
      || ' — النقاط: ' || NEW.points::text
      || ' — التاريخ الميلادي: ' || to_char(NEW.achieved_at::date, 'DD/MM/YYYY')
      || ' [' || v_marker || ']';
  ELSE
    SELECT p.full_name INTO v_recorder_name FROM public.profiles p WHERE p.id = NEW.recorded_by;
    v_body := 'الطالب: ' || COALESCE(v_student_name,'غير معروف')
      || ' — الصف: ' || COALESCE(v_grade_name,'غير محدد')
      || ' — الفصل: ' || COALESCE(v_class_name,'غير محدد')
      || ' — التاريخ الميلادي: ' || COALESCE(to_char(NEW.occurred_at::date, 'DD/MM/YYYY'), to_char(CURRENT_DATE, 'DD/MM/YYYY'))
      || ' — سجّله: ' || COALESCE(v_recorder_name,'غير معروف')
      || ' [' || v_marker || ']';
  END IF;

  FOR r IN SELECT DISTINCT ur.user_id FROM public.user_roles ur WHERE ur.role IN ('main_admin','principal') LOOP
    IF r.user_id IS DISTINCT FROM v_actor THEN
      INSERT INTO public.notifications(recipient_id, student_id, channel, title, body, status, sent_by, sent_at)
      VALUES (r.user_id, v_student, 'in_app', v_title, v_body, 'sent', COALESCE(v_actor, NEW.teacher_id), now());
    END IF;
  END LOOP;

  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.notify_admins_instant() FROM PUBLIC, anon, authenticated;