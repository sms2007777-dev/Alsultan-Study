DO $mig$
DECLARE d text;
BEGIN
  d := pg_get_functiondef('public.public_positive_stars()'::regprocedure);
  d := replace(d, 'SELECT student_id, full_name, first_name', 'SELECT first_name');
  d := regexp_replace(d, '(primary_ranked AS \(\s+)SELECT first_name', '\1SELECT student_id, full_name, first_name');
  d := regexp_replace(d, 'class_name,\s+absent_days, period_absences, late_count, violation_count, score,', 'class_name, score,');
  IF position('SELECT student_id, full_name, first_name' in d) = 0 OR d ~ 'violation_count, score,' THEN
    RAISE EXCEPTION 'public_positive_stars rewrite did not apply';
  END IF;
  EXECUTE d;
END $mig$;

CREATE OR REPLACE FUNCTION public.delete_own_attendance_record(_entity text, _id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE v_actor uuid := auth.uid(); v_owner uuid; v_row jsonb;
BEGIN
  IF v_actor IS NULL THEN RAISE EXCEPTION 'يجب تسجيل الدخول'; END IF;
  IF _entity = 'attendance' THEN
    SELECT to_jsonb(t), t.recorded_by INTO v_row, v_owner FROM public.attendance t WHERE t.id = _id;
  ELSIF _entity = 'lateness' THEN
    SELECT to_jsonb(t), t.recorded_by INTO v_row, v_owner FROM public.lateness t WHERE t.id = _id;
  ELSE
    RAISE EXCEPTION 'نوع السجل غير مدعوم';
  END IF;
  IF v_row IS NULL THEN RAISE EXCEPTION 'السجل غير موجود'; END IF;
  IF v_owner IS DISTINCT FROM v_actor AND NOT public.has_role(v_actor,'main_admin') THEN
    RAISE EXCEPTION 'يمكنك حذف السجلات التي أدخلتها فقط';
  END IF;
  INSERT INTO public.audit_logs(actor_id, action, entity_type, entity_id, details)
  VALUES (v_actor, 'delete', _entity, _id::text, jsonb_build_object('reason', 'حذف ذاتي من المسجّل', 'row', v_row));
  IF _entity = 'attendance' THEN DELETE FROM public.attendance WHERE id = _id;
  ELSE DELETE FROM public.lateness WHERE id = _id; END IF;
END; $function$;

REVOKE EXECUTE ON FUNCTION public.capture_school_archive(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.capture_school_archive(uuid, text) TO service_role;

CREATE OR REPLACE FUNCTION public.validate_attendance_deduction()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF NEW.deduction_points IS NOT NULL AND (NEW.deduction_points < 0 OR NEW.deduction_points > 10) THEN
    RAISE EXCEPTION 'درجة الحسم يجب أن تكون بين 0 و10';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS validate_attendance_deduction ON public.attendance;
CREATE TRIGGER validate_attendance_deduction BEFORE INSERT OR UPDATE OF deduction_points ON public.attendance
FOR EACH ROW EXECUTE FUNCTION public.validate_attendance_deduction();

CREATE OR REPLACE FUNCTION public.validate_tanafas_achievement_points()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF NEW.points IS NULL OR NEW.points < 1 OR NEW.points > 10 THEN
    RAISE EXCEPTION 'نقاط المؤشر يجب أن تكون بين 1 و10';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS validate_tanafas_achievement_points ON public.tanafas_achievements;
CREATE TRIGGER validate_tanafas_achievement_points BEFORE INSERT OR UPDATE OF points ON public.tanafas_achievements
FOR EACH ROW EXECUTE FUNCTION public.validate_tanafas_achievement_points();

DROP POLICY IF EXISTS "storage_profiles_read" ON storage.objects;
CREATE POLICY "storage_profiles_read" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'profile-images' AND (owner_id = (select auth.uid())::text OR (select public.is_school_staff((select auth.uid())))));

DROP POLICY IF EXISTS "school branding authenticated read" ON storage.objects;
CREATE POLICY "school branding authenticated read" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'school-branding' AND (owner_id = (select auth.uid())::text OR (select public.is_school_staff((select auth.uid())))));