CREATE OR REPLACE FUNCTION public.refresh_absence_referrals(_student_id uuid, _actor uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_days integer;
  v_start date;
  v_end date;
  v_school uuid;
  v_assignee uuid;
  v_student_name text;
  v_title text;
  v_threshold integer;
  v_desc text;
  v_details text;
  v_priority public.severity_level;
BEGIN
  SELECT school_id, full_name INTO v_school, v_student_name FROM public.students WHERE id = _student_id;
  IF v_school IS NULL THEN RETURN; END IF;

  SELECT starts_on, ends_on INTO v_start, v_end
  FROM public.academic_years WHERE school_id = v_school AND is_current ORDER BY starts_on DESC LIMIT 1;

  SELECT count(DISTINCT a.attendance_date) INTO v_days
  FROM public.attendance a
  WHERE a.student_id = _student_id
    AND a.is_cancelled = false
    AND a.status = 'absent'
    AND COALESCE(a.absence_type,'full_day') = 'full_day'
    AND (v_start IS NULL OR a.attendance_date BETWEEN v_start AND v_end);

  SELECT p.id INTO v_assignee
  FROM public.profiles p
  JOIN public.user_roles ur ON ur.user_id = p.id AND ur.role = 'vice_principal'
  WHERE p.school_id = v_school AND p.is_active AND p.staff_specialty = 'student_affairs'
  ORDER BY p.created_at LIMIT 1;

  FOREACH v_threshold IN ARRAY ARRAY[3,5,10] LOOP
    v_title := 'إحالة غياب متكرر (' || v_threshold || ' أيام)';
    v_priority := CASE WHEN v_threshold >= 10 THEN 'high'::public.severity_level
                       WHEN v_threshold >= 5 THEN 'medium'::public.severity_level
                       ELSE 'low'::public.severity_level END;
    v_desc := 'إحالة تلقائية: بلغ غياب الطالب بدون عذر ' || v_threshold || ' أيام خلال العام الدراسي. (العدد الحالي: ' || v_days || ' يومًا)';
    v_details := 'بلغ عدد أيام غياب الطالب ' || COALESCE(v_student_name,'') || ' بدون عذر ' || v_days ||
                 ' يومًا كاملًا خلال العام الدراسي (تجاوز حد ' || v_threshold ||
                 ' أيام)، ويحتاج إلى إجراء من وكيل شؤون الطلاب ثم الموجه الطلابي.';

    IF EXISTS (SELECT 1 FROM public.cases c WHERE c.student_id = _student_id AND c.title = v_title) THEN
      UPDATE public.cases c
      SET description = v_desc,
          problem_details = v_details,
          priority = v_priority,
          updated_at = now()
      WHERE c.student_id = _student_id AND c.title = v_title
        AND c.status NOT IN ('resolved','closed');
    ELSIF v_days >= v_threshold AND v_assignee IS NOT NULL THEN
      INSERT INTO public.cases(student_id, title, description, priority, referred_by, case_type, occurred_at,
                               referral_reason, problem_details, referrer_action)
      VALUES (_student_id, v_title, v_desc, v_priority,
              COALESCE(_actor, v_assignee), 'absence', now(),
              'تكرار الغياب بدون عذر', v_details, 'رصد الغياب آليًا من سجلات الحضور');
    END IF;
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.refresh_absence_referrals(uuid, uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.auto_refer_absence_threshold()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_student uuid;
  v_actor uuid;
BEGIN
  v_student := COALESCE(NEW.student_id, OLD.student_id);
  v_actor := COALESCE(NEW.updated_by, NEW.recorded_by, OLD.recorded_by);
  PERFORM public.refresh_absence_referrals(v_student, v_actor);
  IF TG_OP = 'UPDATE' AND OLD.student_id IS DISTINCT FROM NEW.student_id THEN
    PERFORM public.refresh_absence_referrals(OLD.student_id, v_actor);
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;

REVOKE ALL ON FUNCTION public.auto_refer_absence_threshold() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS auto_refer_absence_threshold ON public.attendance;
CREATE TRIGGER auto_refer_absence_threshold
AFTER INSERT OR UPDATE OR DELETE ON public.attendance
FOR EACH ROW EXECUTE FUNCTION public.auto_refer_absence_threshold();