CREATE TABLE public.standard_cycles(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,title text NOT NULL,academic_year text NOT NULL DEFAULT '',recommendations text NOT NULL DEFAULT '',mastery_min numeric NOT NULL DEFAULT 80 CHECK(mastery_min>0 AND mastery_min<=100),created_by uuid NOT NULL REFERENCES public.profiles(id),created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT,INSERT,UPDATE,DELETE ON public.standard_cycles TO authenticated; GRANT ALL ON public.standard_cycles TO service_role;
ALTER TABLE public.standard_cycles ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.standard_target_classes(cycle_id uuid NOT NULL REFERENCES public.standard_cycles(id) ON DELETE CASCADE,class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,PRIMARY KEY(cycle_id,class_id));
GRANT SELECT,INSERT,UPDATE,DELETE ON public.standard_target_classes TO authenticated; GRANT ALL ON public.standard_target_classes TO service_role;
ALTER TABLE public.standard_target_classes ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.standard_stages(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),cycle_id uuid NOT NULL REFERENCES public.standard_cycles(id) ON DELETE CASCADE,school_id uuid NOT NULL REFERENCES public.schools(id),phase text NOT NULL CHECK(phase IN('diagnostic','progress','impact','cumulative')),round_number integer NOT NULL DEFAULT 1 CHECK(round_number>0),title text NOT NULL,scheduled_on date,sequence integer NOT NULL DEFAULT 1,notes text NOT NULL DEFAULT '',created_by uuid NOT NULL REFERENCES public.profiles(id),created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT,INSERT,UPDATE,DELETE ON public.standard_stages TO authenticated; GRANT ALL ON public.standard_stages TO service_role;
ALTER TABLE public.standard_stages ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.standard_participation(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),stage_id uuid NOT NULL REFERENCES public.standard_stages(id) ON DELETE CASCADE,school_id uuid NOT NULL REFERENCES public.schools(id),student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,class_id uuid NOT NULL REFERENCES public.classes(id),status text NOT NULL DEFAULT 'pending' CHECK(status IN('pending','tested','absent','makeup')),absence_reason text NOT NULL DEFAULT '',action text NOT NULL DEFAULT '',makeup_on date,updated_by uuid NOT NULL REFERENCES public.profiles(id),updated_at timestamptz NOT NULL DEFAULT now(),UNIQUE(stage_id,student_id));
GRANT SELECT,INSERT,UPDATE,DELETE ON public.standard_participation TO authenticated; GRANT ALL ON public.standard_participation TO service_role;
ALTER TABLE public.standard_participation ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.standard_results(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),stage_id uuid NOT NULL REFERENCES public.standard_stages(id) ON DELETE CASCADE,school_id uuid NOT NULL REFERENCES public.schools(id),student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,class_id uuid NOT NULL REFERENCES public.classes(id),subject_id uuid NOT NULL REFERENCES public.subjects(id),domain text NOT NULL DEFAULT '',score numeric NOT NULL CHECK(score>=0),max_score numeric NOT NULL CHECK(max_score>0),updated_by uuid NOT NULL REFERENCES public.profiles(id),updated_at timestamptz NOT NULL DEFAULT now(),UNIQUE(stage_id,student_id,subject_id,domain));
GRANT SELECT,INSERT,UPDATE,DELETE ON public.standard_results TO authenticated; GRANT ALL ON public.standard_results TO service_role;
ALTER TABLE public.standard_results ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.standard_checklist(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),stage_id uuid NOT NULL REFERENCES public.standard_stages(id) ON DELETE CASCADE,school_id uuid NOT NULL REFERENCES public.schools(id),category text NOT NULL CHECK(category IN('preparation','execution')),title text NOT NULL,status text NOT NULL DEFAULT 'pending' CHECK(status IN('pending','doing','done','na')),responsible_id uuid REFERENCES public.profiles(id),notes text NOT NULL DEFAULT '',created_by uuid NOT NULL REFERENCES public.profiles(id),updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT,INSERT,UPDATE,DELETE ON public.standard_checklist TO authenticated; GRANT ALL ON public.standard_checklist TO service_role;
ALTER TABLE public.standard_checklist ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.standard_issues(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),stage_id uuid NOT NULL REFERENCES public.standard_stages(id) ON DELETE CASCADE,school_id uuid NOT NULL REFERENCES public.schools(id),kind text NOT NULL,title text NOT NULL,occurred_at timestamptz NOT NULL DEFAULT now(),student_ids uuid[] NOT NULL DEFAULT '{}',action text NOT NULL DEFAULT '',status text NOT NULL DEFAULT 'open' CHECK(status IN('open','doing','resolved')),responsible_id uuid REFERENCES public.profiles(id),created_by uuid NOT NULL REFERENCES public.profiles(id),updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT,INSERT,UPDATE,DELETE ON public.standard_issues TO authenticated; GRANT ALL ON public.standard_issues TO service_role;
ALTER TABLE public.standard_issues ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.standard_plans(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),stage_id uuid NOT NULL REFERENCES public.standard_stages(id) ON DELETE CASCADE,school_id uuid NOT NULL REFERENCES public.schools(id),subject_id uuid NOT NULL REFERENCES public.subjects(id),domain text NOT NULL DEFAULT '',skill text NOT NULL,student_ids uuid[] NOT NULL DEFAULT '{}',teacher_id uuid NOT NULL REFERENCES public.profiles(id),action text NOT NULL DEFAULT '',status text NOT NULL DEFAULT 'planned' CHECK(status IN('planned','doing','done')),planned_on date,completed_on date,notes text NOT NULL DEFAULT '',created_by uuid NOT NULL REFERENCES public.profiles(id),updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT,INSERT,UPDATE,DELETE ON public.standard_plans TO authenticated; GRANT ALL ON public.standard_plans TO service_role;
ALTER TABLE public.standard_plans ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.standard_evidence(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),stage_id uuid NOT NULL REFERENCES public.standard_stages(id) ON DELETE CASCADE,school_id uuid NOT NULL REFERENCES public.schools(id),title text NOT NULL,description text NOT NULL DEFAULT '',storage_path text NOT NULL UNIQUE,mime_type text NOT NULL,checklist_id uuid REFERENCES public.standard_checklist(id) ON DELETE CASCADE,issue_id uuid REFERENCES public.standard_issues(id) ON DELETE CASCADE,plan_id uuid REFERENCES public.standard_plans(id) ON DELETE CASCADE,created_by uuid NOT NULL REFERENCES public.profiles(id),created_at timestamptz NOT NULL DEFAULT now(),CHECK(num_nonnulls(checklist_id,issue_id,plan_id)<=1));
GRANT SELECT,INSERT,UPDATE,DELETE ON public.standard_evidence TO authenticated; GRANT ALL ON public.standard_evidence TO service_role;
ALTER TABLE public.standard_evidence ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.standard_manage(_school uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM public.profiles p JOIN public.user_roles r ON r.user_id=p.id WHERE p.id=auth.uid() AND p.is_active AND p.school_id=_school AND r.role IN('main_admin','principal','vice_principal','counselor','administrative_staff')) $$;
CREATE FUNCTION public.standard_access(_cycle uuid,_write boolean DEFAULT false,_class uuid DEFAULT NULL) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM public.standard_cycles c JOIN public.profiles p ON p.school_id=c.school_id JOIN public.user_roles r ON r.user_id=p.id WHERE c.id=_cycle AND p.id=auth.uid() AND p.is_active AND (r.role IN('main_admin','principal','vice_principal','counselor','administrative_staff') OR (NOT _write AND r.role='activity_leader') OR (r.role='teacher' AND EXISTS(SELECT 1 FROM public.standard_target_classes tc JOIN public.staff_class_assignments a ON a.class_id=tc.class_id WHERE tc.cycle_id=c.id AND a.staff_id=p.id AND (_class IS NULL OR tc.class_id=_class))))) $$;
CREATE FUNCTION public.standard_stage_access(_stage uuid,_write boolean DEFAULT false,_class uuid DEFAULT NULL) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT public.standard_access(s.cycle_id,_write,_class) FROM public.standard_stages s WHERE s.id=_stage $$;
REVOKE EXECUTE ON FUNCTION public.standard_manage(uuid),public.standard_access(uuid,boolean,uuid),public.standard_stage_access(uuid,boolean,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.standard_manage(uuid),public.standard_access(uuid,boolean,uuid),public.standard_stage_access(uuid,boolean,uuid) TO authenticated,service_role;
CREATE POLICY standard_cycles_read ON public.standard_cycles FOR SELECT TO authenticated USING((select public.standard_access(id)));
CREATE POLICY standard_cycles_insert ON public.standard_cycles FOR INSERT TO authenticated WITH CHECK(created_by=(select auth.uid()) AND (select public.standard_manage(school_id)));
CREATE POLICY standard_cycles_update ON public.standard_cycles FOR UPDATE TO authenticated USING((select public.standard_manage(school_id))) WITH CHECK((select public.standard_manage(school_id)));
CREATE POLICY standard_cycles_delete ON public.standard_cycles FOR DELETE TO authenticated USING((select public.standard_manage(school_id)));
CREATE POLICY standard_targets_read ON public.standard_target_classes FOR SELECT TO authenticated USING(public.standard_access(cycle_id,false,class_id));
CREATE POLICY standard_targets_insert ON public.standard_target_classes FOR INSERT TO authenticated WITH CHECK(EXISTS(SELECT 1 FROM public.standard_cycles c WHERE c.id=cycle_id AND public.standard_manage(c.school_id)));
CREATE POLICY standard_targets_update ON public.standard_target_classes FOR UPDATE TO authenticated USING(false) WITH CHECK(false);
CREATE POLICY standard_targets_delete ON public.standard_target_classes FOR DELETE TO authenticated USING(EXISTS(SELECT 1 FROM public.standard_cycles c WHERE c.id=cycle_id AND public.standard_manage(c.school_id)));
CREATE POLICY standard_stages_read ON public.standard_stages FOR SELECT TO authenticated USING(public.standard_access(cycle_id));
CREATE POLICY standard_stages_insert ON public.standard_stages FOR INSERT TO authenticated WITH CHECK(public.standard_manage(school_id) AND created_by=(select auth.uid()));
CREATE POLICY standard_stages_update ON public.standard_stages FOR UPDATE TO authenticated USING(public.standard_manage(school_id)) WITH CHECK(public.standard_manage(school_id));
CREATE POLICY standard_stages_delete ON public.standard_stages FOR DELETE TO authenticated USING(public.standard_manage(school_id));
DO $$ DECLARE t text; scoped text; owner text; BEGIN FOREACH t IN ARRAY ARRAY['standard_participation','standard_results','standard_checklist','standard_issues','standard_plans','standard_evidence'] LOOP
 scoped:=CASE WHEN t IN('standard_participation','standard_results') THEN 'class_id' ELSE 'NULL' END;
 owner:=CASE WHEN t IN('standard_participation','standard_results') THEN 'true' ELSE '(created_by=(select auth.uid()) OR public.standard_manage(school_id))' END;
 EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING(public.standard_stage_access(stage_id,false,%s))',t||'_read',t,scoped);
 EXECUTE format('CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK(public.standard_stage_access(stage_id,true,%s) AND %s)',t||'_insert',t,scoped,CASE WHEN t IN('standard_participation','standard_results') THEN 'updated_by=(select auth.uid())' ELSE 'created_by=(select auth.uid())' END);
 EXECUTE format('CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING(public.standard_stage_access(stage_id,true,%s) AND %s) WITH CHECK(public.standard_stage_access(stage_id,true,%s) AND %s)',t||'_update',t,scoped,owner,scoped,owner);
 EXECUTE format('CREATE POLICY %I ON public.%I FOR DELETE TO authenticated USING(public.standard_stage_access(stage_id,true,%s) AND %s)',t||'_delete',t,scoped,owner);
 END LOOP; END $$;

CREATE FUNCTION public.standard_validate() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE school uuid; cyc uuid; cls uuid; st uuid; actor uuid:=auth.uid(); target uuid; link_stage uuid;
BEGIN
 IF TG_TABLE_NAME='standard_cycles' THEN
  IF TG_OP='UPDATE' AND(NEW.school_id<>OLD.school_id OR NEW.created_by<>OLD.created_by) THEN RAISE EXCEPTION 'لا يمكن نقل برنامج المتابعة أو تغيير منشئه'; END IF;
  IF TG_OP='INSERT' THEN NEW.created_by:=coalesce(actor,NEW.created_by); END IF; RETURN NEW;
 END IF;
 IF TG_TABLE_NAME='standard_target_classes' THEN
  SELECT school_id INTO school FROM public.standard_cycles WHERE id=coalesce(NEW.cycle_id,OLD.cycle_id);
  IF TG_OP='DELETE' THEN
   IF EXISTS(SELECT 1 FROM public.standard_participation p JOIN public.standard_stages s ON s.id=p.stage_id WHERE s.cycle_id=OLD.cycle_id AND p.class_id=OLD.class_id) OR EXISTS(SELECT 1 FROM public.standard_results p JOIN public.standard_stages s ON s.id=p.stage_id WHERE s.cycle_id=OLD.cycle_id AND p.class_id=OLD.class_id) THEN RAISE EXCEPTION 'لا يمكن إزالة فصل له مشاركة أو نتائج محفوظة'; END IF; RETURN OLD;
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public.classes WHERE id=NEW.class_id AND school_id=school) THEN RAISE EXCEPTION 'الفصل لا يتبع المدرسة'; END IF; RETURN NEW;
 END IF;
 IF TG_TABLE_NAME='standard_stages' THEN
  SELECT school_id INTO school FROM public.standard_cycles WHERE id=NEW.cycle_id; NEW.school_id:=school;
  IF TG_OP='UPDATE' AND(NEW.cycle_id<>OLD.cycle_id OR NEW.phase<>OLD.phase OR NEW.round_number<>OLD.round_number) AND(EXISTS(SELECT 1 FROM public.standard_participation WHERE stage_id=OLD.id) OR EXISTS(SELECT 1 FROM public.standard_results WHERE stage_id=OLD.id)) THEN RAISE EXCEPTION 'لا يمكن تغيير المرحلة بعد بدء الرصد'; END IF;
 ELSE
  SELECT school_id,cycle_id INTO school,cyc FROM public.standard_stages WHERE id=NEW.stage_id; NEW.school_id:=school;
  IF TG_OP='UPDATE' AND NEW.stage_id<>OLD.stage_id THEN RAISE EXCEPTION 'لا يمكن نقل السجل لمرحلة أخرى'; END IF;
  IF TG_TABLE_NAME IN('standard_participation','standard_results') THEN
   IF TG_OP='UPDATE' AND(NEW.student_id<>OLD.student_id) THEN RAISE EXCEPTION 'لا يمكن تغيير طالب السجل'; END IF;
   SELECT class_id INTO cls FROM public.students WHERE id=NEW.student_id AND school_id=school;
   IF TG_OP='UPDATE' THEN cls:=OLD.class_id; END IF;
   IF NOT EXISTS(SELECT 1 FROM public.standard_target_classes WHERE cycle_id=cyc AND class_id=cls) OR(actor IS NOT NULL AND NOT public.standard_access(cyc,true,cls)) THEN RAISE EXCEPTION 'الطالب ليس من فصول المتابعة المصرح بها'; END IF;
   NEW.class_id:=cls; NEW.updated_by:=coalesce(actor,NEW.updated_by);
  END IF;
  IF TG_TABLE_NAME='standard_participation' THEN
   IF NEW.status IN('absent','makeup') AND btrim(NEW.absence_reason)='' THEN RAISE EXCEPTION 'سبب الغياب مطلوب'; END IF;
   IF NEW.status='makeup' AND NEW.makeup_on IS NULL THEN RAISE EXCEPTION 'تاريخ استكمال الاختبار مطلوب'; END IF;
  ELSIF TG_TABLE_NAME='standard_results' THEN
   NEW.domain:=btrim(NEW.domain);
   IF NEW.score>NEW.max_score THEN RAISE EXCEPTION 'الدرجة أعلى من الدرجة العظمى'; END IF;
   IF NOT EXISTS(SELECT 1 FROM public.subjects WHERE id=NEW.subject_id AND school_id=school) THEN RAISE EXCEPTION 'المادة لا تتبع المدرسة'; END IF;
   IF NOT EXISTS(SELECT 1 FROM public.standard_participation WHERE stage_id=NEW.stage_id AND student_id=NEW.student_id AND status IN('tested','makeup')) THEN RAISE EXCEPTION 'حدد الطالب مختبرًا أو مستكملًا قبل إدخال نتيجته'; END IF;
  ELSIF TG_TABLE_NAME='standard_issues' OR TG_TABLE_NAME='standard_plans' THEN
   FOREACH target IN ARRAY NEW.student_ids LOOP
    SELECT class_id INTO cls FROM public.students WHERE id=target AND school_id=school;
    IF cls IS NULL OR NOT EXISTS(SELECT 1 FROM public.standard_target_classes WHERE cycle_id=cyc AND class_id=cls) OR(actor IS NOT NULL AND NOT public.standard_access(cyc,true,cls)) THEN RAISE EXCEPTION 'الطلاب المتأثرون أو المستهدفون يجب أن يكونوا من فصولك المستهدفة'; END IF;
   END LOOP;
   IF TG_TABLE_NAME='standard_plans' THEN
    NEW.domain:=btrim(NEW.domain);
    IF NOT EXISTS(SELECT 1 FROM public.subjects WHERE id=NEW.subject_id AND school_id=school) THEN RAISE EXCEPTION 'مادة المعالجة لا تتبع المدرسة'; END IF;
    IF NOT EXISTS(SELECT 1 FROM public.profiles p JOIN public.user_roles r ON r.user_id=p.id WHERE p.id=NEW.teacher_id AND p.school_id=school AND p.is_active AND r.role='teacher') THEN RAISE EXCEPTION 'اختر معلمًا نشطًا من المدرسة'; END IF;
    IF NEW.status='done' AND NEW.completed_on IS NULL THEN RAISE EXCEPTION 'تاريخ تنفيذ المعالجة مطلوب'; END IF;
   END IF;
  ELSIF TG_TABLE_NAME='standard_evidence' THEN
   IF NEW.checklist_id IS NOT NULL THEN SELECT stage_id INTO link_stage FROM public.standard_checklist WHERE id=NEW.checklist_id; END IF;
   IF NEW.issue_id IS NOT NULL THEN SELECT stage_id INTO link_stage FROM public.standard_issues WHERE id=NEW.issue_id; END IF;
   IF NEW.plan_id IS NOT NULL THEN SELECT stage_id INTO link_stage FROM public.standard_plans WHERE id=NEW.plan_id; END IF;
   IF num_nonnulls(NEW.checklist_id,NEW.issue_id,NEW.plan_id)>0 AND link_stage IS DISTINCT FROM NEW.stage_id THEN RAISE EXCEPTION 'الشاهد يجب أن يتبع مرحلة الإجراء'; END IF;
   IF split_part(NEW.storage_path,'/',1)<>school::text OR split_part(NEW.storage_path,'/',2)<>NEW.stage_id::text OR split_part(NEW.storage_path,'/',3)<>NEW.created_by::text THEN RAISE EXCEPTION 'مسار الشاهد غير مصرح'; END IF;
  END IF;
  IF TG_TABLE_NAME IN('standard_checklist','standard_issues') AND NEW.responsible_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.profiles p JOIN public.user_roles r ON r.user_id=p.id WHERE p.id=NEW.responsible_id AND p.school_id=school AND p.is_active AND r.role<>'student') THEN RAISE EXCEPTION 'اختر مسؤولًا نشطًا من المدرسة'; END IF;
 END IF;
 IF TG_OP='INSERT' AND TG_TABLE_NAME NOT IN('standard_participation','standard_results') THEN NEW.created_by:=coalesce(actor,NEW.created_by); END IF;
 IF TG_OP='UPDATE' AND TG_TABLE_NAME NOT IN('standard_participation','standard_results') THEN NEW.created_by:=OLD.created_by; END IF;
 IF TG_TABLE_NAME IN('standard_participation','standard_results','standard_checklist','standard_issues','standard_plans') THEN NEW.updated_at:=now(); END IF;
 RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.standard_validate() FROM PUBLIC,anon,authenticated;
DO $$ DECLARE t text; BEGIN FOREACH t IN ARRAY ARRAY['standard_cycles','standard_stages','standard_participation','standard_results','standard_checklist','standard_issues','standard_plans','standard_evidence'] LOOP EXECUTE format('CREATE TRIGGER standard_validate BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.standard_validate()',t); END LOOP; END $$;
CREATE TRIGGER standard_target_guard BEFORE INSERT OR DELETE ON public.standard_target_classes FOR EACH ROW EXECUTE FUNCTION public.standard_validate();
CREATE FUNCTION public.standard_audit() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN INSERT INTO public.audit_logs(school_id,actor_id,action,entity_type,entity_id,details) VALUES(CASE WHEN TG_OP='DELETE' THEN OLD.school_id ELSE NEW.school_id END,auth.uid(),lower(TG_OP),TG_TABLE_NAME,CASE WHEN TG_OP='DELETE' THEN OLD.id::text ELSE NEW.id::text END,jsonb_build_object('before',CASE WHEN TG_OP IN('DELETE','UPDATE') THEN to_jsonb(OLD) END,'after',CASE WHEN TG_OP IN('INSERT','UPDATE') THEN to_jsonb(NEW) END)); RETURN coalesce(NEW,OLD); END $$;
REVOKE EXECUTE ON FUNCTION public.standard_audit() FROM PUBLIC,anon,authenticated;
DO $$ DECLARE t text; BEGIN FOREACH t IN ARRAY ARRAY['standard_cycles','standard_stages','standard_participation','standard_results','standard_checklist','standard_issues','standard_plans','standard_evidence'] LOOP EXECUTE format('CREATE TRIGGER standard_audit AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.standard_audit()',t); EXECUTE format('CREATE INDEX %I ON public.%I(school_id)',t||'_school_idx',t); EXECUTE format('CREATE INDEX %I ON public.%I(%I)',t||'_actor_idx',t,CASE WHEN t IN('standard_participation','standard_results') THEN 'updated_by' ELSE 'created_by' END); IF t NOT IN('standard_cycles','standard_stages') THEN EXECUTE format('CREATE INDEX %I ON public.%I(stage_id)',t||'_stage_idx',t); END IF; END LOOP; END $$;
CREATE INDEX standard_stages_cycle_idx ON public.standard_stages(cycle_id,sequence);
CREATE INDEX standard_targets_class_idx ON public.standard_target_classes(class_id);
CREATE INDEX standard_participation_student_idx ON public.standard_participation(student_id); CREATE INDEX standard_participation_class_idx ON public.standard_participation(class_id);
CREATE INDEX standard_results_student_idx ON public.standard_results(student_id); CREATE INDEX standard_results_class_idx ON public.standard_results(class_id); CREATE INDEX standard_results_subject_idx ON public.standard_results(subject_id);
CREATE INDEX standard_checklist_responsible_idx ON public.standard_checklist(responsible_id); CREATE INDEX standard_issues_responsible_idx ON public.standard_issues(responsible_id); CREATE INDEX standard_plans_teacher_idx ON public.standard_plans(teacher_id); CREATE INDEX standard_plans_subject_idx ON public.standard_plans(subject_id);
CREATE INDEX standard_evidence_checklist_idx ON public.standard_evidence(checklist_id); CREATE INDEX standard_evidence_issue_idx ON public.standard_evidence(issue_id); CREATE INDEX standard_evidence_plan_idx ON public.standard_evidence(plan_id);
CREATE POLICY standard_evidence_files_read ON storage.objects FOR SELECT TO authenticated USING(bucket_id='standard-evidence' AND EXISTS(SELECT 1 FROM public.standard_stages s WHERE s.id::text=(storage.foldername(name))[2] AND s.school_id::text=(storage.foldername(name))[1] AND public.standard_stage_access(s.id)));
CREATE POLICY standard_evidence_files_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK(bucket_id='standard-evidence' AND owner_id=(select auth.uid())::text AND (storage.foldername(name))[3]=(select auth.uid())::text AND EXISTS(SELECT 1 FROM public.standard_stages s WHERE s.id::text=(storage.foldername(name))[2] AND s.school_id::text=(storage.foldername(name))[1] AND public.standard_stage_access(s.id,true)));
CREATE POLICY standard_evidence_files_delete ON storage.objects FOR DELETE TO authenticated USING(bucket_id='standard-evidence' AND EXISTS(SELECT 1 FROM public.standard_stages s WHERE s.id::text=(storage.foldername(name))[2] AND s.school_id::text=(storage.foldername(name))[1] AND public.standard_stage_access(s.id,true) AND(owner_id=(select auth.uid())::text OR public.standard_manage(s.school_id))));