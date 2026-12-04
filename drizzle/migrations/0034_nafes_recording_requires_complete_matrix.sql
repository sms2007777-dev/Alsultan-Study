CREATE OR REPLACE FUNCTION public.nafes_require_recording_matrix() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE t public.nafes_tests; n integer; marks numeric;
BEGIN
 SELECT * INTO t FROM public.nafes_tests WHERE id=NEW.test_id FOR UPDATE;
 IF t.entry_mode='detailed' THEN
  SELECT count(*),coalesce(sum(max_score),0) INTO n,marks FROM public.nafes_test_questions WHERE test_id=t.id;
  IF n=0 OR n<>t.question_count OR marks<>t.total_score THEN RAISE EXCEPTION 'أكمل مصفوفة الأسئلة وعددها ودرجاتها قبل بدء الرصد'; END IF;
  IF EXISTS(SELECT 1 FROM public.nafes_test_questions q WHERE q.test_id=t.id AND coalesce((SELECT sum(l.weight) FROM public.nafes_question_outcomes l WHERE l.question_id=q.id),0)<>100) THEN RAISE EXCEPTION 'اربط كل سؤال بنواتج مجموع أوزانها ١٠٠٪ قبل بدء الرصد'; END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.nafes_require_recording_matrix() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER nafes_result_matrix_guard BEFORE INSERT ON public.nafes_student_results FOR EACH ROW EXECUTE FUNCTION public.nafes_require_recording_matrix();