CREATE OR REPLACE FUNCTION public.auto_refer_absence_threshold()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_days integer;
  v_threshold integer;
  v_start date;
  v_end date;
  v_assignee uuid;
  v_school uuid;
  v_title text;
  v_student_name text;
BEGIN
  IF COALESCE(NEW.absence_type,'full_day') <> 'full_day' THEN RETURN NEW; END IF;
  IF NEW.status = 'present' OR NEW.is_cancelled THEN RETURN NEW; END IF;

  SELECT school_id INTO v_school FROM public.students WHERE id = NEW.student_id;
  SELECT starts_on, ends_on INTO v_start, v_end
  FROM public.academic_years WHERE school_id = v_school AND is_current ORDER BY starts_on DESC LIMIT 1;

  SELECT count(DISTINCT a.attendance_date) INTO v_days
  FROM public.attendance a
  WHERE a.student_id = NEW.student_id
    AND a.is_cancelled = false
    AND a.status <> 'present'
    AND COALESCE(a.absence_type,'full_day') = 'full_day'
    AND (v_start IS NULL OR a.attendance_date BETWEEN v_start AND v_end);

  v_threshold := CASE WHEN v_days >= 10 THEN 10 WHEN v_days >= 5 THEN 5 WHEN v_days >= 3 THEN 3 ELSE NULL END;
  IF v_threshold IS NULL OR v_days NOT IN (3,5,10) THEN RETURN NEW; END IF;

  v_title := 'إحالة غياب متكرر (' || v_threshold || ' أيام)';
  IF EXISTS (SELECT 1 FROM public.cases c WHERE c.student_id = NEW.student_id AND c.title = v_title) THEN
    RETURN NEW;
  END IF;

  SELECT p.id INTO v_assignee
  FROM public.profiles p
  JOIN public.user_roles ur ON ur.user_id = p.id AND ur.role = 'vice_principal'
  WHERE p.school_id = v_school AND p.is_active AND p.staff_specialty = 'student_affairs'
  ORDER BY p.created_at LIMIT 1;
  IF v_assignee IS NULL THEN RETURN NEW; END IF;

  SELECT full_name INTO v_student_name FROM public.students WHERE id = NEW.student_id;

  INSERT INTO public.cases(student_id, title, description, priority, referred_by, case_type, occurred_at,
                           referral_reason, problem_details, referrer_action)
  VALUES (NEW.student_id, v_title,
          'إحالة تلقائية: بلغ غياب الطالب ' || v_threshold || ' أيام خلال العام الدراسي.',
          CASE WHEN v_threshold >= 10 THEN 'high'::public.severity_level
               WHEN v_threshold >= 5 THEN 'medium'::public.severity_level
               ELSE 'low'::public.severity_level END,
          NEW.recorded_by, 'absence', now(),
          'تكرار الغياب',
          'بلغ عدد أيام غياب الطالب ' || COALESCE(v_student_name,'') || ' ' || v_threshold || ' أيام كاملة خلال العام الدراسي، ويحتاج إلى إجراء من وكيل شؤون الطلاب ثم الموجه الطلابي.',
          'رصد الغياب آليًا من سجلات الحضور');

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS auto_refer_absence_threshold ON public.attendance;
CREATE TRIGGER auto_refer_absence_threshold
AFTER INSERT ON public.attendance
FOR EACH ROW EXECUTE FUNCTION public.auto_refer_absence_threshold();