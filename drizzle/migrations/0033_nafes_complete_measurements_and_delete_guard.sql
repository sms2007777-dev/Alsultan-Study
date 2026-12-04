CREATE OR REPLACE VIEW public.nafes_result_totals WITH (security_invoker = true) AS
SELECT r.id AS result_id, r.test_id, r.student_id, r.class_id, r.class_name, r.is_absent, r.recorded_by, r.updated_at,
 CASE WHEN r.is_absent THEN NULL WHEN t.entry_mode='total' THEN r.total_score
 WHEN qs.answered=(SELECT count(*) FROM public.nafes_test_questions q WHERE q.test_id=r.test_id) THEN qs.score ELSE NULL END AS score,
 coalesce(qs.answered,0) AS answered_count
FROM public.nafes_student_results r JOIN public.nafes_tests t ON t.id=r.test_id
LEFT JOIN LATERAL(SELECT sum(s.score) score,count(*)::integer answered FROM public.nafes_question_scores s WHERE s.result_id=r.id) qs ON true;
CREATE OR REPLACE VIEW public.nafes_outcome_results WITH (security_invoker = true) AS
SELECT r.test_id,r.id AS result_id,r.student_id,r.class_id,l.outcome_id,
 count(*)::integer AS question_count,count(s.id)::integer AS answered_count,
 (sum(q.max_score*l.weight/100.0) FILTER(WHERE s.id IS NOT NULL))::numeric(9,2) AS max_score,
 (sum(s.score*l.weight/100.0) FILTER(WHERE s.id IS NOT NULL))::numeric(9,2) AS score
FROM public.nafes_student_results r JOIN public.nafes_tests t ON t.id=r.test_id AND t.entry_mode='detailed'
JOIN public.nafes_test_questions q ON q.test_id=r.test_id JOIN public.nafes_question_outcomes l ON l.question_id=q.id
LEFT JOIN public.nafes_question_scores s ON s.result_id=r.id AND s.question_id=q.id
WHERE NOT r.is_absent GROUP BY r.test_id,r.id,r.student_id,r.class_id,l.outcome_id
HAVING count(s.id)=count(*);

CREATE OR REPLACE FUNCTION public.nafes_delete_test(_test_id uuid,_reason text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE t public.nafes_tests; n integer;
BEGIN
 SELECT * INTO t FROM public.nafes_tests WHERE id=_test_id FOR UPDATE;
 IF NOT FOUND OR t.school_id IS DISTINCT FROM public.nafes_staff_school() THEN RAISE EXCEPTION 'الاختبار غير موجود'; END IF;
 SELECT count(*) INTO n FROM public.nafes_student_results WHERE test_id=_test_id;
 IF n>0 THEN
  IF NOT public.nafes_can_manage() THEN RAISE EXCEPTION 'حذف اختبار رُصدت له نتائج متاح للإدارة فقط'; END IF;
  IF coalesce(btrim(_reason),'')='' THEN RAISE EXCEPTION 'اكتب سبب حذف الاختبار'; END IF;
 ELSIF NOT(public.nafes_can_manage() OR(t.created_by=auth.uid() AND t.status<>'approved' AND public.nafes_can_record())) THEN RAISE EXCEPTION 'غير مصرح لك بحذف هذا الاختبار'; END IF;
 INSERT INTO public.audit_logs(school_id,actor_id,action,entity_type,entity_id,details)
 VALUES(t.school_id,auth.uid(),'delete_nafes_test_reason','nafes_tests',_test_id::text,jsonb_build_object('reason',coalesce(btrim(_reason),''),'title',t.title,'test_date',t.test_date,'results',n));
 PERFORM set_config('app.nafes_delete_id',_test_id::text,true);
 DELETE FROM public.nafes_tests WHERE id=_test_id;
 PERFORM set_config('app.nafes_delete_id','',true);
END $$;
CREATE OR REPLACE FUNCTION public.nafes_guard_test_delete() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF auth.uid() IS NOT NULL AND EXISTS(SELECT 1 FROM public.nafes_student_results WHERE test_id=OLD.id)
  AND current_setting('app.nafes_delete_id',true) IS DISTINCT FROM OLD.id::text THEN RAISE EXCEPTION 'احذف الاختبار من إجراء الحذف الموثق مع ذكر السبب'; END IF;
 RETURN OLD;
END $$;
REVOKE EXECUTE ON FUNCTION public.nafes_guard_test_delete() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER nafes_test_delete_guard BEFORE DELETE ON public.nafes_tests FOR EACH ROW EXECUTE FUNCTION public.nafes_guard_test_delete();