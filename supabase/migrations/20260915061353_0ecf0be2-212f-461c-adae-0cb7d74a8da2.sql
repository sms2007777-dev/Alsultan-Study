ALTER FUNCTION public.admin_reply_case(uuid,text) SECURITY INVOKER;
ALTER FUNCTION public.admin_transfer_case(uuid,uuid,text) SECURITY INVOKER;
ALTER FUNCTION public.admin_delete_case(uuid,text) SECURITY INVOKER;
ALTER FUNCTION public.admin_delete_record(text,uuid,text) SECURITY INVOKER;

DROP POLICY IF EXISTS cases_admin_delete ON public.cases;
CREATE POLICY cases_admin_delete ON public.cases
FOR DELETE TO authenticated
USING (public.has_role(auth.uid(),'main_admin') OR public.has_role(auth.uid(),'principal'));

DROP POLICY IF EXISTS case_actions_admin_delete ON public.case_actions;
CREATE POLICY case_actions_admin_delete ON public.case_actions
FOR DELETE TO authenticated
USING (public.has_role(auth.uid(),'main_admin') OR public.has_role(auth.uid(),'principal'));

DROP POLICY IF EXISTS audit_logs_main_admin_insert ON public.audit_logs;
CREATE POLICY audit_logs_main_admin_insert ON public.audit_logs
FOR INSERT TO authenticated
WITH CHECK (actor_id = auth.uid() AND public.has_role(auth.uid(),'main_admin'));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.cases TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.case_actions TO authenticated;
GRANT SELECT, INSERT ON public.audit_logs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.attachments TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.attendance TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.lateness TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.behavior_violations TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.positive_behaviors TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_permits TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_badges TO authenticated;