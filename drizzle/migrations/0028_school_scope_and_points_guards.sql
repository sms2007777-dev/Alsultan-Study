CREATE OR REPLACE FUNCTION public.user_in_student_school(_user uuid, _student uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (SELECT 1 FROM public.students s JOIN public.profiles p ON p.school_id = s.school_id
                 WHERE s.id = _student AND p.id = _user AND p.is_active)
$$;
REVOKE EXECUTE ON FUNCTION public.user_in_student_school(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.user_in_student_school(uuid, uuid) TO authenticated, service_role;

DO $mig$
DECLARE d text; f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['public.admin_delete_case(uuid,text)','public.perform_case_action(uuid,text,text,uuid,text,text,text)'] LOOP
    d := pg_get_functiondef(f::regprocedure);
    IF position('IF NOT FOUND THEN RAISE EXCEPTION ''الإحالة غير موجودة''; END IF;' in d) = 0 THEN
      RAISE EXCEPTION 'anchor missing in %', f;
    END IF;
    d := replace(d, 'IF NOT FOUND THEN RAISE EXCEPTION ''الإحالة غير موجودة''; END IF;',
      'IF NOT FOUND THEN RAISE EXCEPTION ''الإحالة غير موجودة''; END IF;
  IF NOT public.user_in_student_school(v_actor, v_case.student_id) THEN RAISE EXCEPTION ''الإحالة لا تتبع مدرستك''; END IF;');
    EXECUTE d;
  END LOOP;
END $mig$;

CREATE OR REPLACE FUNCTION public.delete_behavior_type(_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE _kind text; _school uuid;
BEGIN
  SELECT kind, school_id INTO _kind, _school FROM public.behavior_types WHERE id = _id;
  IF _kind IS NULL THEN RETURN; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_active AND p.school_id = _school) THEN
    RAISE EXCEPTION 'not allowed';
  END IF;
  IF _kind = 'positive' THEN
    IF NOT public.is_school_staff(auth.uid()) THEN RAISE EXCEPTION 'not allowed'; END IF;
  ELSE
    IF NOT public.can_manage_records(auth.uid()) THEN RAISE EXCEPTION 'not allowed'; END IF;
  END IF;
  UPDATE public.positive_behaviors SET behavior_type_id = NULL WHERE behavior_type_id = _id;
  UPDATE public.behavior_violations SET behavior_type_id = NULL WHERE behavior_type_id = _id;
  DELETE FROM public.behavior_types WHERE id = _id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.derive_badge_points()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT NEW.is_automatic THEN
    IF NEW.badge_id IS NULL THEN RAISE EXCEPTION 'اختر شارة معتمدة'; END IF;
    SELECT coalesce(b.points, 0) INTO NEW.points_granted FROM public.badges b WHERE b.id = NEW.badge_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'الشارة غير موجودة'; END IF;
  ELSIF auth.uid() IS NOT NULL THEN
    NEW.points_granted := 0;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS derive_badge_points ON public.student_badges;
CREATE TRIGGER derive_badge_points BEFORE INSERT ON public.student_badges
FOR EACH ROW EXECUTE FUNCTION public.derive_badge_points();

DROP POLICY IF EXISTS "Staff can manage permits" ON public.student_permits;
CREATE POLICY "Staff can manage permits" ON public.student_permits FOR ALL TO authenticated
USING ((SELECT public.can_manage_records((SELECT auth.uid()))) OR (recorded_by = (SELECT auth.uid()) AND (SELECT public.is_school_staff((SELECT auth.uid())))))
WITH CHECK ((SELECT public.can_manage_records((SELECT auth.uid()))) OR (recorded_by = (SELECT auth.uid()) AND (SELECT public.is_school_staff((SELECT auth.uid())))));