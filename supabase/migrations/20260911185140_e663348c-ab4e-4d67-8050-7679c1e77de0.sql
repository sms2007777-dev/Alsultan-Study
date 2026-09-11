ALTER TABLE public.cases
  ADD COLUMN IF NOT EXISTS case_type text NOT NULL DEFAULT 'other'
    CHECK (case_type IN ('absence','morning_lateness','class_lateness','behavior_violation','other')),
  ADD COLUMN IF NOT EXISTS occurred_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS final_action text,
  ADD COLUMN IF NOT EXISTS final_approved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS final_approved_at timestamptz;

ALTER TABLE public.case_actions
  ADD COLUMN IF NOT EXISTS guidance_action text,
  ADD COLUMN IF NOT EXISTS guardian_contact text,
  ADD COLUMN IF NOT EXISTS treatment_plan text,
  ADD COLUMN IF NOT EXISTS is_final boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS approved_at timestamptz;

CREATE INDEX IF NOT EXISTS cases_referrer_status_created_idx ON public.cases(referred_by, status, created_at DESC);
CREATE INDEX IF NOT EXISTS cases_type_status_created_idx ON public.cases(case_type, status, created_at DESC);
CREATE INDEX IF NOT EXISTS case_actions_case_created_idx ON public.case_actions(case_id, created_at);

CREATE OR REPLACE FUNCTION public.assign_referral_to_student_affairs()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_school uuid; v_assignee uuid;
BEGIN
  SELECT school_id INTO v_school FROM public.students WHERE id=NEW.student_id;
  SELECT p.id INTO v_assignee FROM public.profiles p JOIN public.user_roles ur ON ur.user_id=p.id AND ur.role='vice_principal'
  WHERE p.school_id=v_school AND p.is_active AND p.staff_specialty='student_affairs' ORDER BY p.created_at LIMIT 1;
  IF v_assignee IS NULL THEN RAISE EXCEPTION 'لا يوجد وكيل شؤون طلاب نشط لاستقبال الإحالة'; END IF;
  NEW.assigned_to:=v_assignee; NEW.status:='with_vice_principal'; NEW.routed_by:=NEW.referred_by; NEW.routed_at:=now();
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS assign_referral_to_student_affairs ON public.cases;
CREATE TRIGGER assign_referral_to_student_affairs BEFORE INSERT ON public.cases FOR EACH ROW EXECUTE FUNCTION public.assign_referral_to_student_affairs();

CREATE OR REPLACE FUNCTION public.log_new_referral()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.case_actions(case_id,actor_id,action_type,to_status,notes)
  VALUES(NEW.id,NEW.referred_by,'created',NEW.status,COALESCE(NEW.referrer_action,'تم إرسال الإحالة إلى وكيل شؤون الطلاب'));
  INSERT INTO public.notifications(recipient_id,student_id,channel,title,body,status,sent_by,sent_at)
  VALUES(NEW.assigned_to,NEW.student_id,'in_app','إحالة طلابية جديدة',NEW.title||' — يرجى مراجعة الحالة','sent',NEW.referred_by,now());
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS log_new_referral ON public.cases;
CREATE TRIGGER log_new_referral AFTER INSERT ON public.cases FOR EACH ROW EXECUTE FUNCTION public.log_new_referral();

CREATE OR REPLACE FUNCTION public.perform_case_action(_case_id uuid,_action_type text,_notes text DEFAULT NULL,_assignee_id uuid DEFAULT NULL,_guidance_action text DEFAULT NULL,_guardian_contact text DEFAULT NULL,_treatment_plan text DEFAULT NULL)
RETURNS public.cases LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_actor uuid:=auth.uid(); v_case public.cases; v_from public.case_status; v_role public.app_role; v_specialty text; v_target_role public.app_role; v_next public.case_status; v_recipient uuid; v_is_final boolean:=false;
BEGIN
  IF v_actor IS NULL THEN RAISE EXCEPTION 'يجب تسجيل الدخول'; END IF;
  SELECT * INTO v_case FROM public.cases WHERE id=_case_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'الإحالة غير موجودة'; END IF;
  v_from:=v_case.status;
  SELECT ur.role,p.staff_specialty INTO v_role,v_specialty FROM public.user_roles ur JOIN public.profiles p ON p.id=ur.user_id WHERE ur.user_id=v_actor LIMIT 1;
  IF _action_type='acknowledged' THEN
    IF v_actor<>v_case.assigned_to OR v_role<>'vice_principal' OR v_specialty<>'student_affairs' OR v_case.status<>'with_vice_principal' THEN RAISE EXCEPTION 'غير مصرح باستلام الإحالة'; END IF;
    v_next:='in_progress'; v_recipient:=v_case.referred_by;
  ELSIF _action_type='returned_for_completion' THEN
    IF v_actor<>v_case.assigned_to OR v_role NOT IN ('vice_principal','counselor') OR COALESCE(btrim(_notes),'')='' THEN RAISE EXCEPTION 'سبب الإعادة وصلاحية المستلم مطلوبة'; END IF;
    v_next:='returned_for_completion'; v_recipient:=v_case.referred_by;
  ELSIF _action_type='resubmitted' THEN
    IF v_actor<>v_case.referred_by OR v_case.status<>'returned_for_completion' THEN RAISE EXCEPTION 'غير مصرح بإعادة الإرسال'; END IF;
    SELECT p.id INTO v_recipient FROM public.profiles p JOIN public.user_roles ur ON ur.user_id=p.id AND ur.role='vice_principal' WHERE p.school_id=(SELECT school_id FROM public.students WHERE id=v_case.student_id) AND p.staff_specialty='student_affairs' AND p.is_active LIMIT 1;
    IF v_recipient IS NULL THEN RAISE EXCEPTION 'لا يوجد وكيل شؤون طلاب نشط'; END IF; v_next:='with_vice_principal';
  ELSIF _action_type='escalated_to_counselor' THEN
    IF v_role<>'vice_principal' OR v_specialty<>'student_affairs' OR v_actor<>v_case.assigned_to THEN RAISE EXCEPTION 'التصعيد متاح لوكيل شؤون الطلاب فقط'; END IF;
    SELECT role INTO v_target_role FROM public.user_roles WHERE user_id=_assignee_id LIMIT 1;
    IF v_target_role<>'counselor' THEN RAISE EXCEPTION 'يجب اختيار موجه طلابي'; END IF; v_next:='with_counselor'; v_recipient:=_assignee_id;
  ELSIF _action_type='follow_up' THEN
    IF v_actor<>v_case.assigned_to OR v_role NOT IN ('vice_principal','counselor') THEN RAISE EXCEPTION 'غير مصرح بمتابعة الإحالة'; END IF; v_next:='follow_up'; v_recipient:=v_case.referred_by;
  ELSIF _action_type='awaiting_guardian' THEN
    IF v_actor<>v_case.assigned_to OR v_role NOT IN ('vice_principal','counselor') OR COALESCE(btrim(_guardian_contact),'')='' THEN RAISE EXCEPTION 'تفاصيل التواصل مع ولي الأمر مطلوبة'; END IF; v_next:='awaiting_guardian'; v_recipient:=v_case.referred_by;
  ELSIF _action_type='returned_to_vice_principal' THEN
    IF v_actor<>v_case.assigned_to OR v_role<>'counselor' THEN RAISE EXCEPTION 'غير مصرح بإعادة الإحالة للوكيل'; END IF;
    SELECT p.id INTO v_recipient FROM public.profiles p JOIN public.user_roles ur ON ur.user_id=p.id AND ur.role='vice_principal' WHERE p.school_id=(SELECT school_id FROM public.students WHERE id=v_case.student_id) AND p.staff_specialty='student_affairs' AND p.is_active LIMIT 1;
    IF v_recipient IS NULL THEN RAISE EXCEPTION 'لا يوجد وكيل شؤون طلاب نشط'; END IF; v_next:='with_vice_principal';
  ELSIF _action_type='resolved' THEN
    IF v_actor<>v_case.assigned_to OR v_role NOT IN ('vice_principal','counselor') OR COALESCE(btrim(_notes),'')='' THEN RAISE EXCEPTION 'الإجراء النهائي مطلوب'; END IF; v_next:='resolved'; v_recipient:=v_case.referred_by; v_is_final:=true;
  ELSIF _action_type='closed' THEN
    IF NOT public.is_management(v_actor) OR v_case.status<>'resolved' OR COALESCE(btrim(v_case.final_action),'')='' THEN RAISE EXCEPTION 'لا يمكن الإغلاق قبل تسجيل الإجراء النهائي واعتماده'; END IF; v_next:='closed'; v_recipient:=v_case.referred_by; v_is_final:=true;
  ELSE RAISE EXCEPTION 'إجراء غير مدعوم'; END IF;
  UPDATE public.cases SET status=v_next,assigned_to=CASE WHEN _action_type IN ('escalated_to_counselor','resubmitted','returned_to_vice_principal') THEN v_recipient ELSE assigned_to END,routed_by=CASE WHEN _action_type IN ('escalated_to_counselor','resubmitted','returned_to_vice_principal') THEN v_actor ELSE routed_by END,routed_at=CASE WHEN _action_type IN ('escalated_to_counselor','resubmitted','returned_to_vice_principal') THEN now() ELSE routed_at END,final_action=CASE WHEN _action_type='resolved' THEN _notes ELSE final_action END,final_approved_by=CASE WHEN _action_type='closed' THEN v_actor ELSE final_approved_by END,final_approved_at=CASE WHEN _action_type='closed' THEN now() ELSE final_approved_at END,resolved_at=CASE WHEN _action_type IN ('resolved','closed') THEN now() ELSE resolved_at END WHERE id=_case_id RETURNING * INTO v_case;
  INSERT INTO public.case_actions(case_id,actor_id,action_type,from_status,to_status,notes,guidance_action,guardian_contact,treatment_plan,is_final,approved_at) VALUES(_case_id,v_actor,_action_type,v_from,v_next,NULLIF(btrim(_notes),''),NULLIF(btrim(_guidance_action),''),NULLIF(btrim(_guardian_contact),''),NULLIF(btrim(_treatment_plan),''),v_is_final,CASE WHEN _action_type='closed' THEN now() END);
  IF v_recipient IS NOT NULL AND v_recipient<>v_actor THEN INSERT INTO public.notifications(recipient_id,student_id,channel,title,body,status,sent_by,sent_at) VALUES(v_recipient,v_case.student_id,'in_app',CASE _action_type WHEN 'acknowledged' THEN 'تم استلام الإحالة' WHEN 'returned_for_completion' THEN 'إحالة معادة لاستكمال البيانات' WHEN 'escalated_to_counselor' THEN 'إحالة مصعّدة للموجه الطلابي' WHEN 'resolved' THEN 'تمت معالجة الإحالة' WHEN 'closed' THEN 'أُغلقت الإحالة' ELSE 'تحديث على إحالة طالب' END,COALESCE(NULLIF(btrim(_notes),''),v_case.title),'sent',v_actor,now()); END IF;
  RETURN v_case;
END; $$;
GRANT EXECUTE ON FUNCTION public.perform_case_action(uuid,text,text,uuid,text,text,text) TO authenticated;

DROP POLICY IF EXISTS cases_manage ON public.cases;
CREATE POLICY cases_manage ON public.cases FOR UPDATE TO authenticated USING(public.is_management(auth.uid()) OR assigned_to=auth.uid() OR (referred_by=auth.uid() AND status='returned_for_completion')) WITH CHECK(public.is_management(auth.uid()) OR assigned_to=auth.uid() OR referred_by=auth.uid());
DROP POLICY IF EXISTS case_actions_create ON public.case_actions;
CREATE POLICY case_actions_create ON public.case_actions FOR INSERT TO authenticated WITH CHECK(actor_id=auth.uid() AND public.is_school_staff(auth.uid()) AND EXISTS(SELECT 1 FROM public.cases c WHERE c.id=case_id AND (public.is_management(auth.uid()) OR c.referred_by=auth.uid() OR c.assigned_to=auth.uid())));