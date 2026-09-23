CREATE TABLE public.school_holidays (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  week_id uuid REFERENCES public.school_weeks(id) ON DELETE SET NULL,
  holiday_date date NOT NULL,
  label text NOT NULL DEFAULT 'إجازة',
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT school_holidays_school_date_key UNIQUE (school_id, holiday_date),
  CONSTRAINT school_holidays_label_not_blank CHECK (length(btrim(label)) > 0)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.school_holidays TO authenticated;
GRANT ALL ON public.school_holidays TO service_role;

ALTER TABLE public.school_holidays ENABLE ROW LEVEL SECURITY;

CREATE POLICY "staff can read holidays"
ON public.school_holidays
FOR SELECT
TO authenticated
USING (public.is_school_staff(auth.uid()));

CREATE POLICY "management manage holidays"
ON public.school_holidays
FOR ALL
TO authenticated
USING (public.is_management(auth.uid()))
WITH CHECK (public.is_management(auth.uid()));

CREATE INDEX school_holidays_week_id_idx ON public.school_holidays(week_id);
CREATE INDEX school_holidays_date_idx ON public.school_holidays(holiday_date);

CREATE OR REPLACE FUNCTION public.validate_school_holiday()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_week public.school_weeks%ROWTYPE;
BEGIN
  NEW.label := btrim(NEW.label);
  IF NEW.week_id IS NOT NULL THEN
    SELECT * INTO v_week FROM public.school_weeks WHERE id = NEW.week_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'الأسبوع المحدد غير موجود';
    END IF;
    IF v_week.school_id <> NEW.school_id THEN
      RAISE EXCEPTION 'الأسبوع لا يتبع المدرسة المحددة';
    END IF;
    IF NEW.holiday_date < v_week.starts_on OR NEW.holiday_date > v_week.ends_on THEN
      RAISE EXCEPTION 'تاريخ الإجازة يجب أن يقع داخل الأسبوع المحدد';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER validate_school_holiday_before_write
BEFORE INSERT OR UPDATE ON public.school_holidays
FOR EACH ROW EXECUTE FUNCTION public.validate_school_holiday();

CREATE TRIGGER set_school_holidays_updated_at
BEFORE UPDATE ON public.school_holidays
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.prevent_records_on_school_holiday()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_school_id uuid;
  v_record_date date;
BEGIN
  SELECT s.school_id INTO v_school_id
  FROM public.students s
  WHERE s.id = NEW.student_id;

  IF TG_TABLE_NAME = 'attendance' THEN
    v_record_date := NEW.attendance_date;
  ELSE
    v_record_date := NEW.late_date;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.school_holidays h
    WHERE h.school_id = v_school_id
      AND h.holiday_date = v_record_date
  ) THEN
    RAISE EXCEPTION 'لا يمكن تسجيل الغياب أو التأخر في يوم إجازة مدرسية';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER prevent_attendance_on_school_holiday
BEFORE INSERT OR UPDATE OF student_id, attendance_date ON public.attendance
FOR EACH ROW EXECUTE FUNCTION public.prevent_records_on_school_holiday();

CREATE TRIGGER prevent_lateness_on_school_holiday
BEFORE INSERT OR UPDATE OF student_id, late_date ON public.lateness
FOR EACH ROW EXECUTE FUNCTION public.prevent_records_on_school_holiday();