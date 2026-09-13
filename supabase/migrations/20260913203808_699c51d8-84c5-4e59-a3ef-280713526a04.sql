CREATE OR REPLACE FUNCTION public.admin_reply_case(_case_id uuid, _notes text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_actor uuid := auth.uid(); v_case public.cases;
BEGIN
  IF v_actor IS NULL THEN RAISE EXCEPTION 'يجب تسجيل الدخول'; END IF;
  IF NOT (public.has_role(v_actor,'main_admin') OR public.has_role(v_actor,'principal')) THEN RAISE EXCEPTION 'هذا الإجراء متاح لمدير المنصة أو مدير المدرسة فقط'; END IF;
  IF COALESCE(btrim(_notes),'')='' THEN RAISE EXCEPTION 'نص الرد مطلوب'; END IF;
  SELECT * INTO v_case FROM public.cases WHERE id=_case_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'الإحالة غير موجودة'; END IF;
  INSERT INTO public.case_actions(case_id,actor_id,action_type,from_status,to_status,notes)
  VALUES(_case_id,v_actor,'admin_reply',v_case.status,v_case.status,btrim(_notes));
  INSERT INTO public.notifications(recipient_id,student_id,channel,title,body,status,sent_by,sent_at)
  SELECT r, v_case.student_id,'in_app','رد الإدارة على الإحالة',btrim(_notes),'sent',v_actor,now()
  FROM (SELECT DISTINCT unnest(ARRAY[v_case.referred_by, v_case.assigned_to]) AS r) s
  WHERE r IS NOT NULL AND r <> v_actor;
END; $$;
GRANT EXECUTE ON FUNCTION public.admin_reply_case(uuid,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_transfer_case(_case_id uuid, _assignee_id uuid, _notes text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_actor uuid := auth.uid(); v_case public.cases; v_next public.case_status; v_roles public.app_role[];
BEGIN
  IF v_actor IS NULL THEN RAISE EXCEPTION 'يجب تسجيل الدخول'; END IF;
  IF NOT (public.has_role(v_actor,'main_admin') OR public.has_role(v_actor,'principal')) THEN RAISE EXCEPTION 'التحويل متاح لمدير المنصة أو مدير المدرسة فقط'; END IF;
  SELECT * INTO v_case FROM public.cases WHERE id=_case_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'الإحالة غير موجودة'; END IF;
  SELECT array_agg(role) INTO v_roles FROM public.user_roles WHERE user_id=_assignee_id;
  IF v_roles IS NULL THEN RAISE EXCEPTION 'يجب اختيار موظف معتمد'; END IF;
  v_next := CASE WHEN 'counselor' = ANY(v_roles) THEN 'with_counselor'::public.case_status
                 WHEN 'vice_principal' = ANY(v_roles) THEN 'with_vice_principal'::public.case_status
                 ELSE 'in_progress'::public.case_status END;
  UPDATE public.cases SET status=v_next, assigned_to=_assignee_id, routed_by=v_actor, routed_at=now() WHERE id=_case_id;
  INSERT INTO public.case_actions(case_id,actor_id,action_type,from_status,to_status,notes)
  VALUES(_case_id,v_actor,'admin_transfer',v_case.status,v_next,NULLIF(btrim(_notes),''));
  INSERT INTO public.notifications(recipient_id,student_id,channel,title,body,status,sent_by,sent_at)
  VALUES(_assignee_id,v_case.student_id,'in_app','تم تحويل إحالة إليك',COALESCE(NULLIF(btrim(_notes),''),v_case.title),'sent',v_actor,now());
END; $$;
GRANT EXECUTE ON FUNCTION public.admin_transfer_case(uuid,uuid,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_delete_case(_case_id uuid, _reason text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_actor uuid := auth.uid(); v_case public.cases;
BEGIN
  IF v_actor IS NULL THEN RAISE EXCEPTION 'يجب تسجيل الدخول'; END IF;
  IF NOT (public.has_role(v_actor,'main_admin') OR public.has_role(v_actor,'principal')) THEN RAISE EXCEPTION 'الحذف متاح لمدير المنصة أو مدير المدرسة فقط'; END IF;
  SELECT * INTO v_case FROM public.cases WHERE id=_case_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'الإحالة غير موجودة'; END IF;
  INSERT INTO public.audit_logs(school_id,actor_id,action,entity_type,entity_id,details)
  SELECT s.school_id, v_actor, 'delete', 'cases', _case_id::text,
         jsonb_build_object('reason', NULLIF(btrim(_reason),''), 'title', v_case.title, 'student_id', v_case.student_id)
  FROM public.students s WHERE s.id = v_case.student_id;
  DELETE FROM public.attachments WHERE case_id=_case_id;
  DELETE FROM public.case_actions WHERE case_id=_case_id;
  DELETE FROM public.cases WHERE id=_case_id;
END; $$;
GRANT EXECUTE ON FUNCTION public.admin_delete_case(uuid,text) TO authenticated;