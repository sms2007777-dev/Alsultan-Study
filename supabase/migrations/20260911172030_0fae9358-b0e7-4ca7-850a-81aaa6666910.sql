CREATE OR REPLACE FUNCTION public.write_audit_log()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_school uuid;
  v_entity uuid;
  v_details jsonb;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_entity := OLD.id;
    v_details := jsonb_build_object('operation', TG_OP, 'old', to_jsonb(OLD));
  ELSIF TG_OP = 'INSERT' THEN
    v_entity := NEW.id;
    v_details := jsonb_build_object('operation', TG_OP, 'new', to_jsonb(NEW));
  ELSE
    v_entity := NEW.id;
    v_details := jsonb_build_object('operation', TG_OP, 'old', to_jsonb(OLD), 'new', to_jsonb(NEW));
  END IF;

  SELECT p.school_id INTO v_school FROM public.profiles p WHERE p.id = v_actor;
  INSERT INTO public.audit_logs(school_id, actor_id, action, entity_type, entity_id, details)
  VALUES (v_school, v_actor, lower(TG_OP) || '_' || TG_TABLE_NAME, TG_TABLE_NAME, v_entity::text, v_details);
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;

REVOKE ALL ON FUNCTION public.write_audit_log() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.write_audit_log() TO service_role;

CREATE TRIGGER audit_students AFTER INSERT OR UPDATE OR DELETE ON public.students FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();
CREATE TRIGGER audit_attendance AFTER INSERT OR UPDATE OR DELETE ON public.attendance FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();
CREATE TRIGGER audit_lateness AFTER INSERT OR UPDATE OR DELETE ON public.lateness FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();
CREATE TRIGGER audit_violations AFTER INSERT OR UPDATE OR DELETE ON public.behavior_violations FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();
CREATE TRIGGER audit_positive_behaviors AFTER INSERT OR UPDATE OR DELETE ON public.positive_behaviors FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();
CREATE TRIGGER audit_cases AFTER INSERT OR UPDATE OR DELETE ON public.cases FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();
CREATE TRIGGER audit_case_actions AFTER INSERT OR UPDATE OR DELETE ON public.case_actions FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();
CREATE TRIGGER audit_notifications AFTER INSERT OR UPDATE OR DELETE ON public.notifications FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();
CREATE TRIGGER audit_school_settings AFTER UPDATE ON public.schools FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();
CREATE TRIGGER audit_communication_settings AFTER UPDATE ON public.communication_settings FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();