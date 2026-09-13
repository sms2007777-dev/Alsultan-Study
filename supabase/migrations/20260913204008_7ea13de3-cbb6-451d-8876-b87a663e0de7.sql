CREATE OR REPLACE FUNCTION public.admin_delete_record(_entity text, _id uuid, _reason text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_actor uuid := auth.uid(); v_row jsonb;
BEGIN
  IF v_actor IS NULL THEN RAISE EXCEPTION 'يجب تسجيل الدخول'; END IF;
  IF NOT public.has_role(v_actor,'main_admin') THEN RAISE EXCEPTION 'الحذف النهائي متاح لمدير المنصة فقط'; END IF;
  IF _entity NOT IN ('attendance','lateness','behavior_violations','positive_behaviors','student_permits','student_badges') THEN
    RAISE EXCEPTION 'نوع السجل غير مدعوم';
  END IF;
  EXECUTE format('SELECT to_jsonb(t) FROM public.%I t WHERE t.id=$1', _entity) INTO v_row USING _id;
  IF v_row IS NULL THEN RAISE EXCEPTION 'السجل غير موجود'; END IF;
  INSERT INTO public.audit_logs(actor_id, action, entity_type, entity_id, details)
  VALUES (v_actor, 'delete', _entity, _id::text, jsonb_build_object('reason', NULLIF(btrim(_reason),''), 'row', v_row));
  EXECUTE format('DELETE FROM public.%I WHERE id=$1', _entity) USING _id;
END; $$;
REVOKE ALL ON FUNCTION public.admin_delete_record(text,uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_delete_record(text,uuid,text) TO authenticated;