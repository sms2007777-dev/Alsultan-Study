
CREATE OR REPLACE FUNCTION public.notify_admins_instant()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_student uuid;
  v_title text;
  v_body text;
  v_marker text;
  v_student_name text;
  v_class_name text;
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

  SELECT s.full_name, c.name INTO v_student_name, v_class_name
  FROM public.students s LEFT JOIN public.classes c ON c.id = s.class_id
  WHERE s.id = v_student;

  IF TG_TABLE_NAME = 'class_participation' THEN
    v_body := 'تم رصد المشاركة الصفية للفصل ' || COALESCE(v_class_name,'غير محدد') || ' بتاريخ ' || NEW.participation_date::text || ' [' || v_marker || ']';
    IF EXISTS (SELECT 1 FROM public.notifications n WHERE n.channel='in_app' AND n.body LIKE '%' || v_marker || '%') THEN
      RETURN NEW;
    END IF;
  ELSIF TG_TABLE_NAME = 'attendance' THEN
    v_body := 'الطالب ' || COALESCE(v_student_name,'غير معروف') || ' — الفصل ' || COALESCE(v_class_name,'غير محدد') || ' — الحالة ' || COALESCE(NEW.status::text,'') || ' — التاريخ ' || NEW.attendance_date::text || ' [' || v_marker || ']';
  ELSIF TG_TABLE_NAME = 'tanafas_achievements' THEN
    SELECT i.title INTO v_extra FROM public.tanafas_indicators i WHERE i.id = NEW.indicator_id;
    v_body := 'الطالب ' || COALESCE(v_student_name,'غير معروف') || ' — الفصل ' || COALESCE(v_class_name,'غير محدد') || ' — المؤشر ' || COALESCE(v_extra,'') || ' — ' || NEW.points::text || ' نقطة [' || v_marker || ']';
  ELSE
    v_body := 'الطالب ' || COALESCE(v_student_name,'غير معروف') || ' — الفصل ' || COALESCE(v_class_name,'غير محدد') || ' — التاريخ ' || COALESCE(NEW.violation_date::text, CURRENT_DATE::text) || ' [' || v_marker || ']';
  END IF;

  FOR r IN SELECT DISTINCT ur.user_id FROM public.user_roles ur WHERE ur.role IN ('main_admin','principal') LOOP
    IF r.user_id IS DISTINCT FROM v_actor THEN
      INSERT INTO public.notifications(recipient_id, student_id, channel, title, body, status, sent_by, sent_at)
      VALUES (r.user_id, v_student, 'in_app', v_title, v_body, 'sent', v_actor, now());
    END IF;
  END LOOP;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS notify_admins_tanafas ON public.tanafas_achievements;
CREATE TRIGGER notify_admins_tanafas AFTER INSERT ON public.tanafas_achievements
FOR EACH ROW EXECUTE FUNCTION public.notify_admins_instant();
