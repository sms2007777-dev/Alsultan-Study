ALTER TABLE public.attendance
  ADD COLUMN IF NOT EXISTS is_cancelled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS cancelled_by uuid REFERENCES public.profiles(id),
  ADD COLUMN IF NOT EXISTS cancelled_at timestamptz,
  ADD COLUMN IF NOT EXISTS cancel_reason text,
  ADD COLUMN IF NOT EXISTS edit_reason text;

ALTER TABLE public.lateness
  ADD COLUMN IF NOT EXISTS is_cancelled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS cancelled_by uuid REFERENCES public.profiles(id),
  ADD COLUMN IF NOT EXISTS cancelled_at timestamptz,
  ADD COLUMN IF NOT EXISTS cancel_reason text,
  ADD COLUMN IF NOT EXISTS edit_reason text;

ALTER TABLE public.positive_behaviors
  ADD COLUMN IF NOT EXISTS is_cancelled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS cancelled_by uuid REFERENCES public.profiles(id),
  ADD COLUMN IF NOT EXISTS cancelled_at timestamptz,
  ADD COLUMN IF NOT EXISTS cancel_reason text,
  ADD COLUMN IF NOT EXISTS edit_reason text;

ALTER TABLE public.behavior_violations
  ADD COLUMN IF NOT EXISTS is_cancelled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS cancelled_by uuid REFERENCES public.profiles(id),
  ADD COLUMN IF NOT EXISTS cancelled_at timestamptz,
  ADD COLUMN IF NOT EXISTS cancel_reason text,
  ADD COLUMN IF NOT EXISTS edit_reason text,
  ADD COLUMN IF NOT EXISTS updated_by uuid REFERENCES public.profiles(id);

CREATE INDEX IF NOT EXISTS attendance_active_idx ON public.attendance(is_cancelled, attendance_date);
CREATE INDEX IF NOT EXISTS lateness_active_idx ON public.lateness(is_cancelled, late_date);
CREATE INDEX IF NOT EXISTS positive_active_idx ON public.positive_behaviors(is_cancelled, occurred_on);
CREATE INDEX IF NOT EXISTS violations_active_idx ON public.behavior_violations(is_cancelled, occurred_at);

CREATE TABLE IF NOT EXISTS public.record_edit_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL UNIQUE REFERENCES public.schools(id) ON DELETE CASCADE,
  allow_edit boolean NOT NULL DEFAULT true,
  allow_cancel boolean NOT NULL DEFAULT true,
  edit_window_hours integer NOT NULL DEFAULT 48,
  allow_admin_override boolean NOT NULL DEFAULT true,
  updated_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE ON public.record_edit_settings TO authenticated;
GRANT ALL ON public.record_edit_settings TO service_role;
ALTER TABLE public.record_edit_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "staff read edit settings" ON public.record_edit_settings;
CREATE POLICY "staff read edit settings" ON public.record_edit_settings
  FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid()));
DROP POLICY IF EXISTS "admin insert edit settings" ON public.record_edit_settings;
CREATE POLICY "admin insert edit settings" ON public.record_edit_settings
  FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(),'main_admin'));
DROP POLICY IF EXISTS "admin update edit settings" ON public.record_edit_settings;
CREATE POLICY "admin update edit settings" ON public.record_edit_settings
  FOR UPDATE TO authenticated USING (public.has_role(auth.uid(),'main_admin')) WITH CHECK (public.has_role(auth.uid(),'main_admin'));

DROP TRIGGER IF EXISTS record_edit_settings_updated_at ON public.record_edit_settings;
CREATE TRIGGER record_edit_settings_updated_at BEFORE UPDATE ON public.record_edit_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

INSERT INTO public.record_edit_settings(school_id)
SELECT id FROM public.schools
ON CONFLICT (school_id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.can_manage_records(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=_user_id AND role IN ('main_admin','principal','vice_principal'))
$$;

CREATE OR REPLACE FUNCTION public.set_record_cancelled(_entity text, _id uuid, _cancel boolean, _reason text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_owner uuid; v_created timestamptz; v_is_admin boolean;
  v_allow_cancel boolean; v_window integer;
BEGIN
  IF v_actor IS NULL THEN RAISE EXCEPTION 'يجب تسجيل الدخول'; END IF;
  IF _entity NOT IN ('attendance','lateness','positive_behaviors','behavior_violations') THEN
    RAISE EXCEPTION 'نوع سجل غير مدعوم';
  END IF;
  IF _cancel AND COALESCE(btrim(_reason),'') = '' THEN RAISE EXCEPTION 'سبب الإلغاء مطلوب'; END IF;

  v_is_admin := public.can_manage_records(v_actor);
  SELECT COALESCE(allow_cancel,true), COALESCE(edit_window_hours,48) INTO v_allow_cancel, v_window
  FROM public.record_edit_settings LIMIT 1;
  v_allow_cancel := COALESCE(v_allow_cancel, true);
  v_window := COALESCE(v_window, 48);

  IF _entity = 'attendance' THEN
    SELECT recorded_by, recorded_at INTO v_owner, v_created FROM public.attendance WHERE id=_id;
  ELSIF _entity = 'lateness' THEN
    SELECT recorded_by, created_at INTO v_owner, v_created FROM public.lateness WHERE id=_id;
  ELSIF _entity = 'positive_behaviors' THEN
    SELECT awarded_by, created_at INTO v_owner, v_created FROM public.positive_behaviors WHERE id=_id;
  ELSE
    SELECT reported_by, created_at INTO v_owner, v_created FROM public.behavior_violations WHERE id=_id;
  END IF;
  IF v_owner IS NULL THEN RAISE EXCEPTION 'السجل غير موجود'; END IF;

  IF NOT v_is_admin THEN
    IF NOT _cancel THEN RAISE EXCEPTION 'استعادة السجلات متاحة للإدارة فقط'; END IF;
    IF NOT v_allow_cancel THEN RAISE EXCEPTION 'التراجع غير مسموح به حاليًا من الإدارة'; END IF;
    IF v_owner <> v_actor THEN RAISE EXCEPTION 'لا يمكنك التراجع عن سجل مستخدم آخر'; END IF;
    IF v_created < now() - make_interval(hours => v_window) THEN
      RAISE EXCEPTION 'انتهت المدة المسموح فيها بالتراجع، يرجى مراجعة المدير';
    END IF;
  END IF;

  IF _entity = 'attendance' THEN
    UPDATE public.attendance SET is_cancelled=_cancel,
      cancelled_by=CASE WHEN _cancel THEN v_actor ELSE NULL END,
      cancelled_at=CASE WHEN _cancel THEN now() ELSE NULL END,
      cancel_reason=CASE WHEN _cancel THEN btrim(_reason) ELSE NULL END,
      updated_by=v_actor, updated_at=now() WHERE id=_id;
  ELSIF _entity = 'lateness' THEN
    UPDATE public.lateness SET is_cancelled=_cancel,
      cancelled_by=CASE WHEN _cancel THEN v_actor ELSE NULL END,
      cancelled_at=CASE WHEN _cancel THEN now() ELSE NULL END,
      cancel_reason=CASE WHEN _cancel THEN btrim(_reason) ELSE NULL END,
      updated_by=v_actor, updated_at=now() WHERE id=_id;
  ELSIF _entity = 'positive_behaviors' THEN
    UPDATE public.positive_behaviors SET is_cancelled=_cancel,
      cancelled_by=CASE WHEN _cancel THEN v_actor ELSE NULL END,
      cancelled_at=CASE WHEN _cancel THEN now() ELSE NULL END,
      cancel_reason=CASE WHEN _cancel THEN btrim(_reason) ELSE NULL END,
      updated_by=v_actor, updated_at=now() WHERE id=_id;
  ELSE
    UPDATE public.behavior_violations SET is_cancelled=_cancel,
      cancelled_by=CASE WHEN _cancel THEN v_actor ELSE NULL END,
      cancelled_at=CASE WHEN _cancel THEN now() ELSE NULL END,
      cancel_reason=CASE WHEN _cancel THEN btrim(_reason) ELSE NULL END,
      updated_by=v_actor, updated_at=now() WHERE id=_id;
  END IF;
END; $$;

REVOKE ALL ON FUNCTION public.set_record_cancelled(text, uuid, boolean, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_record_cancelled(text, uuid, boolean, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.can_edit_record(_owner uuid, _created timestamptz)
RETURNS boolean LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT public.can_manage_records(auth.uid())
    OR (
      _owner = auth.uid()
      AND COALESCE((SELECT allow_edit FROM public.record_edit_settings LIMIT 1), true)
      AND _created >= now() - make_interval(hours => COALESCE((SELECT edit_window_hours FROM public.record_edit_settings LIMIT 1), 48))
    )
$$;

DROP TRIGGER IF EXISTS audit_positive_behaviors ON public.positive_behaviors;
CREATE TRIGGER audit_positive_behaviors AFTER INSERT OR UPDATE OR DELETE ON public.positive_behaviors
  FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();