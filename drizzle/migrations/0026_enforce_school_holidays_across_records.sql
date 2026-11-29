CREATE OR REPLACE FUNCTION public.prevent_records_on_school_holiday()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_school_id uuid;
  v_record_date date;
  v_old_date date;
  v_holiday_label text;
BEGIN
  IF TG_TABLE_NAME = 'class_attendance_observations' THEN
    SELECT c.school_id INTO v_school_id
    FROM public.classes c
    WHERE c.id = NEW.class_id;
    v_record_date := NEW.attendance_date;
    IF TG_OP = 'UPDATE' THEN v_old_date := OLD.attendance_date; END IF;
  ELSE
    SELECT s.school_id INTO v_school_id
    FROM public.students s
    WHERE s.id = NEW.student_id;

    IF TG_TABLE_NAME = 'attendance' THEN
      v_record_date := NEW.attendance_date;
      IF TG_OP = 'UPDATE' THEN v_old_date := OLD.attendance_date; END IF;
    ELSIF TG_TABLE_NAME = 'lateness' THEN
      v_record_date := NEW.late_date;
      IF TG_OP = 'UPDATE' THEN v_old_date := OLD.late_date; END IF;
    ELSIF TG_TABLE_NAME = 'behavior_violations' THEN
      v_record_date := (NEW.occurred_at AT TIME ZONE 'Asia/Riyadh')::date;
      IF TG_OP = 'UPDATE' THEN v_old_date := (OLD.occurred_at AT TIME ZONE 'Asia/Riyadh')::date; END IF;
    ELSIF TG_TABLE_NAME = 'positive_behaviors' THEN
      v_record_date := NEW.occurred_on;
      IF TG_OP = 'UPDATE' THEN v_old_date := OLD.occurred_on; END IF;
    ELSIF TG_TABLE_NAME = 'class_participation' THEN
      v_record_date := NEW.participation_date;
      IF TG_OP = 'UPDATE' THEN v_old_date := OLD.participation_date; END IF;
    ELSIF TG_TABLE_NAME = 'student_permits' THEN
      v_record_date := NEW.entry_date;
      IF TG_OP = 'UPDATE' THEN v_old_date := OLD.entry_date; END IF;
    END IF;
  END IF;

  IF TG_OP = 'UPDATE' AND v_old_date IS NOT DISTINCT FROM v_record_date THEN
    RETURN NEW;
  END IF;

  IF v_school_id IS NOT NULL AND v_record_date IS NOT NULL THEN
    SELECT h.label INTO v_holiday_label
    FROM public.school_holidays h
    WHERE h.school_id = v_school_id
      AND h.holiday_date = v_record_date
    LIMIT 1;

    IF v_holiday_label IS NOT NULL THEN
      RAISE EXCEPTION 'لا يمكن الرصد في يوم إجازة: %', v_holiday_label;
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS prevent_class_obs_on_school_holiday ON public.class_attendance_observations;
CREATE TRIGGER prevent_class_obs_on_school_holiday
  BEFORE INSERT OR UPDATE ON public.class_attendance_observations
  FOR EACH ROW EXECUTE FUNCTION public.prevent_records_on_school_holiday();

DROP TRIGGER IF EXISTS prevent_violations_on_school_holiday ON public.behavior_violations;
CREATE TRIGGER prevent_violations_on_school_holiday
  BEFORE INSERT OR UPDATE ON public.behavior_violations
  FOR EACH ROW EXECUTE FUNCTION public.prevent_records_on_school_holiday();

DROP TRIGGER IF EXISTS prevent_positive_on_school_holiday ON public.positive_behaviors;
CREATE TRIGGER prevent_positive_on_school_holiday
  BEFORE INSERT OR UPDATE ON public.positive_behaviors
  FOR EACH ROW EXECUTE FUNCTION public.prevent_records_on_school_holiday();

DROP TRIGGER IF EXISTS prevent_participation_on_school_holiday ON public.class_participation;
CREATE TRIGGER prevent_participation_on_school_holiday
  BEFORE INSERT OR UPDATE ON public.class_participation
  FOR EACH ROW EXECUTE FUNCTION public.prevent_records_on_school_holiday();

DROP TRIGGER IF EXISTS prevent_permits_on_school_holiday ON public.student_permits;
CREATE TRIGGER prevent_permits_on_school_holiday
  BEFORE INSERT OR UPDATE ON public.student_permits
  FOR EACH ROW EXECUTE FUNCTION public.prevent_records_on_school_holiday();