CREATE OR REPLACE FUNCTION public.delete_own_attendance_record(_entity text, _id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_actor uuid := auth.uid(); v_owner uuid; v_row jsonb;
BEGIN
  IF v_actor IS NULL THEN RAISE EXCEPTION 'يجب تسجيل الدخول'; END IF;
  IF _entity NOT IN ('attendance','lateness') THEN RAISE EXCEPTION 'نوع السجل غير مدعوم'; END IF;
  EXECUTE format('SELECT to_jsonb(t), t.recorded_by FROM public.%I t WHERE t.id=$1', _entity)
    INTO v_row, v_owner USING _id;
  IF v_row IS NULL THEN RAISE EXCEPTION 'السجل غير موجود'; END IF;
  IF v_owner IS DISTINCT FROM v_actor AND NOT public.has_role(v_actor,'main_admin') THEN
    RAISE EXCEPTION 'يمكنك حذف السجلات التي أدخلتها فقط';
  END IF;
  INSERT INTO public.audit_logs(actor_id, action, entity_type, entity_id, details)
  VALUES (v_actor, 'delete', _entity, _id::text, jsonb_build_object('reason', 'حذف ذاتي من المسجّل', 'row', v_row));
  EXECUTE format('DELETE FROM public.%I WHERE id=$1', _entity) USING _id;
END; $$;

REVOKE ALL ON FUNCTION public.delete_own_attendance_record(text,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_own_attendance_record(text,uuid) TO authenticated;