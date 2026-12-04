CREATE OR REPLACE FUNCTION public.standard_validate() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE school uuid; cyc uuid; cls uuid; actor uuid:=auth.uid(); target uuid; link_stage uuid;
BEGIN
 IF TG_TABLE_NAME='standard_cycles' THEN
  IF TG_OP='UPDATE' AND(NEW.school_id<>OLD.school_id OR NEW.created_by<>OLD.created_by) THEN RAISE EXCEPTION 'لا يمكن نقل برنامج المتابعة أو تغيير منشئه'; END IF;
  IF TG_OP='INSERT' THEN NEW.created_by:=coalesce(actor,NEW.created_by); END IF; RETURN NEW;
 END IF;
 IF TG_TABLE_NAME='standard_target_classes' THEN
  IF TG_OP='DELETE' THEN
   IF EXISTS(SELECT 1 FROM public.standard_participation p JOIN public.standard_stages s ON s.id=p.stage_id WHERE s.cycle_id=OLD.cycle_id AND p.class_id=OLD.class_id) OR EXISTS(SELECT 1 FROM public.standard_results p JOIN public.standard_stages s ON s.id=p.stage_id WHERE s.cycle_id=OLD.cycle_id AND p.class_id=OLD.class_id) THEN RAISE EXCEPTION 'لا يمكن إزالة فصل له مشاركة أو نتائج محفوظة'; END IF; RETURN OLD;
  END IF;
  SELECT school_id INTO school FROM public.standard_cycles WHERE id=NEW.cycle_id;
  IF NOT EXISTS(SELECT 1 FROM public.classes WHERE id=NEW.class_id AND school_id=school) THEN RAISE EXCEPTION 'الفصل لا يتبع المدرسة'; END IF; RETURN NEW;
 END IF;
 IF TG_TABLE_NAME='standard_stages' THEN
  SELECT school_id INTO school FROM public.standard_cycles WHERE id=NEW.cycle_id; NEW.school_id:=school;
  IF TG_OP='UPDATE' THEN
   IF (NEW.cycle_id<>OLD.cycle_id OR NEW.phase<>OLD.phase OR NEW.round_number<>OLD.round_number) AND(EXISTS(SELECT 1 FROM public.standard_participation WHERE stage_id=OLD.id) OR EXISTS(SELECT 1 FROM public.standard_results WHERE stage_id=OLD.id)) THEN RAISE EXCEPTION 'لا يمكن تغيير المرحلة بعد بدء الرصد'; END IF;
  END IF;
 ELSE
  SELECT school_id,cycle_id INTO school,cyc FROM public.standard_stages WHERE id=NEW.stage_id; NEW.school_id:=school;
  IF TG_OP='UPDATE' THEN IF NEW.stage_id<>OLD.stage_id THEN RAISE EXCEPTION 'لا يمكن نقل السجل لمرحلة أخرى'; END IF; END IF;
  IF TG_TABLE_NAME IN('standard_participation','standard_results') THEN
   IF TG_OP='UPDATE' THEN
    IF NEW.student_id<>OLD.student_id THEN RAISE EXCEPTION 'لا يمكن تغيير طالب السجل'; END IF;
    cls:=OLD.class_id;
   ELSE
    SELECT class_id INTO cls FROM public.students WHERE id=NEW.student_id AND school_id=school;
   END IF;
   IF cls IS NULL OR NOT EXISTS(SELECT 1 FROM public.standard_target_classes WHERE cycle_id=cyc AND class_id=cls) OR(actor IS NOT NULL AND NOT public.standard_access(cyc,true,cls)) THEN RAISE EXCEPTION 'الطالب ليس من فصول المتابعة المصرح بها'; END IF;
   NEW.class_id:=cls; NEW.updated_by:=coalesce(actor,NEW.updated_by); NEW.updated_at:=now();
  END IF;
  IF TG_TABLE_NAME='standard_participation' THEN
   IF NEW.status IN('absent','makeup') AND btrim(NEW.absence_reason)='' THEN RAISE EXCEPTION 'سبب الغياب مطلوب'; END IF;
   IF NEW.status='makeup' AND NEW.makeup_on IS NULL THEN RAISE EXCEPTION 'تاريخ استكمال الاختبار مطلوب'; END IF;
   IF NEW.status NOT IN('tested','makeup') AND EXISTS(SELECT 1 FROM public.standard_results WHERE stage_id=NEW.stage_id AND student_id=NEW.student_id) THEN RAISE EXCEPTION 'احذف نتائج الطالب قبل تغيير حالته إلى غير مختبر'; END IF;
  ELSIF TG_TABLE_NAME='standard_results' THEN
   NEW.domain:=btrim(NEW.domain);
   IF NEW.score>NEW.max_score THEN RAISE EXCEPTION 'الدرجة أعلى من الدرجة العظمى'; END IF;
   IF NOT EXISTS(SELECT 1 FROM public.subjects WHERE id=NEW.subject_id AND school_id=school) THEN RAISE EXCEPTION 'المادة لا تتبع المدرسة'; END IF;
   IF NOT EXISTS(SELECT 1 FROM public.standard_participation WHERE stage_id=NEW.stage_id AND student_id=NEW.student_id AND status IN('tested','makeup')) THEN RAISE EXCEPTION 'حدد الطالب مختبرًا أو مستكملًا قبل إدخال نتيجته'; END IF;
  ELSIF TG_TABLE_NAME IN('standard_issues','standard_plans') THEN
   FOREACH target IN ARRAY NEW.student_ids LOOP
    cls:=NULL; SELECT class_id INTO cls FROM public.students WHERE id=target AND school_id=school;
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
   IF split_part(NEW.storage_path,'/',1)<>school::text OR split_part(NEW.storage_path,'/',2)<>NEW.stage_id::text OR split_part(NEW.storage_path,'/',3)<>coalesce(actor,NEW.created_by)::text THEN RAISE EXCEPTION 'مسار الشاهد غير مصرح'; END IF;
  END IF;
  IF TG_TABLE_NAME IN('standard_checklist','standard_issues') THEN
   IF NEW.responsible_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.profiles p JOIN public.user_roles r ON r.user_id=p.id WHERE p.id=NEW.responsible_id AND p.school_id=school AND p.is_active AND r.role<>'student') THEN RAISE EXCEPTION 'اختر مسؤولًا نشطًا من المدرسة'; END IF;
  END IF;
  IF TG_TABLE_NAME IN('standard_checklist','standard_issues','standard_plans') THEN NEW.updated_at:=now(); END IF;
 END IF;
 IF TG_TABLE_NAME NOT IN('standard_participation','standard_results') THEN
  IF TG_OP='INSERT' THEN NEW.created_by:=coalesce(actor,NEW.created_by); ELSE NEW.created_by:=OLD.created_by; END IF;
 END IF;
 RETURN NEW;
END $$;