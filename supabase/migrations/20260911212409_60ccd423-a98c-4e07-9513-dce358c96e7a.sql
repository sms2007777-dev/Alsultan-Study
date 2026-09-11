CREATE OR REPLACE FUNCTION public.set_record_cancelled(_entity text, _id uuid, _cancel boolean, _reason text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY INVOKER
 SET search_path TO 'public'
AS $function$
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
END; $function$;