REVOKE ALL ON FUNCTION public.assign_referral_to_student_affairs() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.assign_referral_to_student_affairs() TO service_role;
REVOKE ALL ON FUNCTION public.log_new_referral() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.log_new_referral() TO service_role;
REVOKE ALL ON FUNCTION public.perform_case_action(uuid,text,text,uuid,text,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.perform_case_action(uuid,text,text,uuid,text,text,text) TO authenticated, service_role;