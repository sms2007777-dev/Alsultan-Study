CREATE OR REPLACE FUNCTION public.notify_class_teachers_on_record()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_student_name text;
  v_class_name text;
  v_class_id uuid;
  v_title text;
  v_body text;
  v_actor uuid;
BEGIN
  IF TG_TABLE_NAME = 'behavior_violations' THEN
    IF COALESCE(NEW.is_cancelled, false) THEN RETURN NEW; END IF;
    v_actor := NEW.reported_by;
  ELSE
    IF COALESCE(NEW.is_cancelled, false) OR NEW.status = 'present' THEN RETURN NEW; END IF;
    v_actor := NEW.recorded_by;
  END IF;

  SELECT s.full_name, s.class_id, c.name INTO v_student_name, v_class_id, v_class_name
  FROM public.students s LEFT JOIN public.classes c ON c.id = s.class_id
  WHERE s.id = NEW.student_id;

  IF v_class_id IS NULL THEN RETURN NEW; END IF;

  IF TG_TABLE_NAME = 'behavior_violations' THEN
    v_title := 'مخالفة جديدة لأحد طلابك';
    v_body := COALESCE(v_student_name,'طالب') || ' — ' || COALESCE(v_class_name,'') || ' · ' || COALESCE(NEW.category,'مخالفة')
      || CASE WHEN NEW.deduction_points IS NOT NULL THEN ' · حسم ' || NEW.deduction_points || ' درجة' ELSE '' END;
  ELSE
    v_title := 'تسجيل غياب لأحد طلابك';
    v_body := COALESCE(v_student_name,'طالب') || ' — ' || COALESCE(v_class_name,'') || ' · '
      || CASE WHEN COALESCE(NEW.absence_type,'full_day') = 'period' THEN 'غياب حصة ' || COALESCE(NEW.period_number::text,'') ELSE 'غياب يوم كامل' END
      || ' · ' || CASE WHEN NEW.status = 'excused' THEN 'بعذر' ELSE 'بدون عذر' END
      || ' · ' || NEW.attendance_date::text;
  END IF;

  INSERT INTO public.notifications (recipient_id, student_id, channel, title, body, status, sent_by, sent_at)
  SELECT DISTINCT a.staff_id, NEW.student_id, 'in_app', v_title, v_body, 'sent', v_actor, now()
  FROM public.staff_class_assignments a
  JOIN public.profiles p ON p.id = a.staff_id AND p.is_active
  WHERE a.class_id = v_class_id AND a.staff_id <> COALESCE(v_actor, '00000000-0000-0000-0000-000000000000'::uuid);

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS notify_teachers_on_violation ON public.behavior_violations;
CREATE TRIGGER notify_teachers_on_violation
AFTER INSERT ON public.behavior_violations
FOR EACH ROW EXECUTE FUNCTION public.notify_class_teachers_on_record();

DROP TRIGGER IF EXISTS notify_teachers_on_absence ON public.attendance;
CREATE TRIGGER notify_teachers_on_absence
AFTER INSERT ON public.attendance
FOR EACH ROW EXECUTE FUNCTION public.notify_class_teachers_on_record();