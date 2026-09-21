CREATE OR REPLACE FUNCTION public.perform_case_action(_case_id uuid, _action_type text, _notes text DEFAULT NULL::text, _assignee_id uuid DEFAULT NULL::uuid, _guidance_action text DEFAULT NULL::text, _guardian_contact text DEFAULT NULL::text, _treatment_plan text DEFAULT NULL::text)
 RETURNS cases
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_actor uuid:=auth.uid();
  v_case public.cases;
  v_from public.case_status;
  v_next public.case_status;
  v_recipient uuid;
  v_is_final boolean:=false;
  v_is_vice boolean;
  v_is_counselor boolean;
  v_is_mgmt boolean;
  v_target_ok boolean;
  v_claim boolean:=false;
BEGIN
  IF v_actor IS NULL THEN RAISE EXCEPTION 'يجب تسجيل الدخول'; END IF;
  SELECT * INTO v_case FROM public.cases WHERE id=_case_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'الإحالة غير موجودة'; END IF;
  v_from:=v_case.status;

  v_is_mgmt:=public.is_management(v_actor);
  SELECT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=v_actor AND role='vice_principal') INTO v_is_vice;
  SELECT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=v_actor AND role='counselor') INTO v_is_counselor;

  IF _action_type='acknowledged' THEN
    IF NOT (v_is_vice OR v_is_mgmt) THEN RAISE EXCEPTION 'غير مصرح باستلام الإحالة'; END IF;
    v_next:='in_progress'; v_recipient:=v_case.referred_by; v_claim:=true;

  ELSIF _action_type='returned_for_completion' THEN
    IF NOT (v_is_vice OR v_is_counselor OR v_is_mgmt OR v_actor=v_case.assigned_to) THEN RAISE EXCEPTION 'غير مصرح بإعادة الإحالة للمعلم'; END IF;
    IF COALESCE(btrim(_notes),'')='' THEN RAISE EXCEPTION 'اكتب سبب الإعادة للمعلم'; END IF;
    v_next:='returned_for_completion'; v_recipient:=v_case.referred_by; v_claim:=true;

  ELSIF _action_type='resubmitted' THEN
    IF v_actor<>v_case.referred_by AND NOT v_is_mgmt THEN RAISE EXCEPTION 'غير مصرح بإعادة الإرسال'; END IF;
    IF v_case.status<>'returned_for_completion' THEN RAISE EXCEPTION 'الإحالة ليست معادة لاستكمال البيانات'; END IF;
    SELECT p.id INTO v_recipient FROM public.profiles p JOIN public.user_roles ur ON ur.user_id=p.id AND ur.role='vice_principal'
      WHERE p.school_id=(SELECT school_id FROM public.students WHERE id=v_case.student_id) AND p.is_active
      ORDER BY (p.staff_specialty='student_affairs') DESC LIMIT 1;
    IF v_recipient IS NULL THEN v_recipient:=v_case.routed_by; END IF;
    IF v_recipient IS NULL THEN RAISE EXCEPTION 'لا يوجد وكيل شؤون طلاب نشط'; END IF;
    v_next:='with_vice_principal';

  ELSIF _action_type='escalated_to_counselor' THEN
    IF NOT (v_is_vice OR v_is_mgmt) THEN RAISE EXCEPTION 'التصعيد متاح لوكيل شؤون الطلاب فقط'; END IF;
    SELECT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=_assignee_id AND role='counselor') INTO v_target_ok;
    IF NOT COALESCE(v_target_ok,false) THEN RAISE EXCEPTION 'يجب اختيار موجه طلابي'; END IF;
    v_next:='with_counselor'; v_recipient:=_assignee_id;

  ELSIF _action_type='follow_up' THEN
    IF NOT (v_is_vice OR v_is_counselor OR v_is_mgmt OR v_actor=v_case.assigned_to) THEN RAISE EXCEPTION 'غير مصرح بمتابعة الإحالة'; END IF;
    v_next:='follow_up'; v_recipient:=v_case.referred_by; v_claim:=true;

  ELSIF _action_type='awaiting_guardian' THEN
    IF NOT (v_is_vice OR v_is_counselor OR v_is_mgmt OR v_actor=v_case.assigned_to) THEN RAISE EXCEPTION 'غير مصرح بهذا الإجراء'; END IF;
    IF COALESCE(btrim(_guardian_contact),'')='' AND COALESCE(btrim(_notes),'')='' THEN RAISE EXCEPTION 'اكتب تفاصيل التواصل مع ولي الأمر'; END IF;
    v_next:='awaiting_guardian'; v_recipient:=v_case.referred_by; v_claim:=true;

  ELSIF _action_type='returned_to_vice_principal' THEN
    IF NOT (v_is_counselor OR v_is_mgmt) THEN RAISE EXCEPTION 'غير مصرح بإعادة الإحالة للوكيل'; END IF;
    SELECT p.id INTO v_recipient FROM public.profiles p JOIN public.user_roles ur ON ur.user_id=p.id AND ur.role='vice_principal'
      WHERE p.school_id=(SELECT school_id FROM public.students WHERE id=v_case.student_id) AND p.is_active
      ORDER BY (p.staff_specialty='student_affairs') DESC LIMIT 1;
    IF v_recipient IS NULL THEN v_recipient:=v_case.routed_by; END IF;
    IF v_recipient IS NULL THEN RAISE EXCEPTION 'لا يوجد وكيل شؤون طلاب نشط'; END IF;
    v_next:='with_vice_principal';

  ELSIF _action_type='resolved' THEN
    IF NOT (v_is_vice OR v_is_counselor OR v_is_mgmt OR v_actor=v_case.assigned_to) THEN RAISE EXCEPTION 'غير مصرح بتسجيل المعالجة'; END IF;
    IF COALESCE(btrim(_notes),'')='' THEN RAISE EXCEPTION 'اكتب الإجراء النهائي قبل الحفظ'; END IF;
    v_next:='resolved'; v_recipient:=v_case.referred_by; v_is_final:=true; v_claim:=true;

  ELSIF _action_type='closed' THEN
    IF NOT (v_is_vice OR v_is_mgmt) THEN RAISE EXCEPTION 'الإغلاق متاح للوكيل أو الإدارة'; END IF;
    IF COALESCE(btrim(v_case.final_action),'')='' AND COALESCE(btrim(_notes),'')='' THEN RAISE EXCEPTION 'سجّل الإجراء النهائي قبل الإغلاق'; END IF;
    v_next:='closed'; v_recipient:=v_case.referred_by; v_is_final:=true;

  ELSE RAISE EXCEPTION 'إجراء غير مدعوم'; END IF;

  UPDATE public.cases SET
    status=v_next,
    assigned_to=CASE WHEN _action_type IN ('escalated_to_counselor','resubmitted','returned_to_vice_principal') THEN v_recipient
                     WHEN v_claim THEN v_actor ELSE assigned_to END,
    routed_by=CASE WHEN _action_type IN ('escalated_to_counselor','resubmitted','returned_to_vice_principal') THEN v_actor ELSE routed_by END,
    routed_at=CASE WHEN _action_type IN ('escalated_to_counselor','resubmitted','returned_to_vice_principal') THEN now() ELSE routed_at END,
    final_action=CASE WHEN _action_type='resolved' THEN _notes
                      WHEN _action_type='closed' THEN COALESCE(NULLIF(btrim(final_action),''),btrim(_notes)) ELSE final_action END,
    final_approved_by=CASE WHEN _action_type='closed' THEN v_actor ELSE final_approved_by END,
    final_approved_at=CASE WHEN _action_type='closed' THEN now() ELSE final_approved_at END,
    resolved_at=CASE WHEN _action_type IN ('resolved','closed') THEN now() ELSE resolved_at END
  WHERE id=_case_id RETURNING * INTO v_case;

  INSERT INTO public.case_actions(case_id,actor_id,action_type,from_status,to_status,notes,guidance_action,guardian_contact,treatment_plan,is_final,approved_at)
  VALUES(_case_id,v_actor,_action_type,v_from,v_next,NULLIF(btrim(_notes),''),NULLIF(btrim(_guidance_action),''),NULLIF(btrim(_guardian_contact),''),NULLIF(btrim(_treatment_plan),''),v_is_final,CASE WHEN _action_type='closed' THEN now() END);

  IF v_recipient IS NOT NULL AND v_recipient<>v_actor THEN
    INSERT INTO public.notifications(recipient_id,student_id,channel,title,body,status,sent_by,sent_at)
    VALUES(v_recipient,v_case.student_id,'in_app',
      CASE _action_type
        WHEN 'acknowledged' THEN 'تم استلام الإحالة'
        WHEN 'returned_for_completion' THEN 'إحالة معادة لاستكمال البيانات'
        WHEN 'resubmitted' THEN 'إحالة معادة من المعلم بعد الاستكمال'
        WHEN 'escalated_to_counselor' THEN 'إحالة مصعّدة للموجه الطلابي'
        WHEN 'returned_to_vice_principal' THEN 'إحالة معادة إلى وكيل شؤون الطلاب'
        WHEN 'resolved' THEN 'تمت معالجة الإحالة'
        WHEN 'closed' THEN 'أُغلقت الإحالة'
        ELSE 'تحديث على إحالة طالب' END,
      COALESCE(NULLIF(btrim(_notes),''),v_case.title),'sent',v_actor,now());
  END IF;

  RETURN v_case;
END; $function$;