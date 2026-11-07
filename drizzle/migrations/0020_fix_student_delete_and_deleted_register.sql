CREATE OR REPLACE FUNCTION public.apply_exam_score_points()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_student_id uuid; v_delta integer; v_balance integer; v_exam_title text; v_actor uuid;
BEGIN
 IF TG_OP='INSERT' THEN v_student_id:=NEW.student_id; v_delta:=NEW.points; v_actor:=NEW.recorded_by;
 ELSIF TG_OP='UPDATE' THEN v_student_id:=NEW.student_id; v_delta:=NEW.points-OLD.points; v_actor:=COALESCE(NEW.updated_by,NEW.recorded_by);
 ELSE v_student_id:=OLD.student_id; v_delta:=-OLD.points; v_actor:=COALESCE(OLD.updated_by,OLD.recorded_by); END IF;
 -- Cascading student deletion must not recreate a ledger row for a missing student.
 IF v_delta=0 OR NOT EXISTS(SELECT 1 FROM public.students WHERE id=v_student_id) THEN RETURN COALESCE(NEW,OLD); END IF;
 SELECT e.title INTO v_exam_title FROM public.exams e WHERE e.id=COALESCE(NEW.exam_id,OLD.exam_id);
 SELECT COALESCE(SUM(es.points),0)::integer INTO v_balance FROM public.exam_scores es WHERE es.student_id=v_student_id;
 INSERT INTO public.student_points_ledger(student_id,source,reference_id,points,balance_after,notes,actor_id)
 VALUES(v_student_id,'exam',COALESCE(NEW.exam_id,OLD.exam_id)::text,v_delta,v_balance,'اختبار: '||COALESCE(v_exam_title,'غير محدد'),v_actor);
 RETURN COALESCE(NEW,OLD);
END; $$;
CREATE OR REPLACE FUNCTION public.write_audit_log()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_actor uuid:=auth.uid(); v_school uuid; v_entity uuid; v_details jsonb; v_class text; v_grade text; v_actor_name text;
BEGIN
 IF TG_OP='DELETE' THEN v_entity:=OLD.id; v_details:=jsonb_build_object('operation',TG_OP,'old',to_jsonb(OLD));
 ELSIF TG_OP='INSERT' THEN v_entity:=NEW.id; v_details:=jsonb_build_object('operation',TG_OP,'new',to_jsonb(NEW));
 ELSE v_entity:=NEW.id; v_details:=jsonb_build_object('operation',TG_OP,'old',to_jsonb(OLD),'new',to_jsonb(NEW)); END IF;
 SELECT p.school_id,p.full_name INTO v_school,v_actor_name FROM public.profiles p WHERE p.id=v_actor;
 IF TG_TABLE_NAME='students' AND TG_OP='DELETE' THEN
  v_school:=OLD.school_id;
  SELECT c.name,g.name INTO v_class,v_grade FROM public.classes c LEFT JOIN public.grades g ON g.id=c.grade_id WHERE c.id=OLD.class_id;
  v_details:=v_details||jsonb_build_object('class_name',v_class,'grade_name',v_grade,'actor_name',v_actor_name);
 END IF;
 INSERT INTO public.audit_logs(school_id,actor_id,action,entity_type,entity_id,details)
 VALUES(v_school,v_actor,lower(TG_OP)||'_'||TG_TABLE_NAME,TG_TABLE_NAME,v_entity::text,v_details);
 RETURN CASE WHEN TG_OP='DELETE' THEN OLD ELSE NEW END;
END; $$;
CREATE OR REPLACE FUNCTION public.get_deleted_students()
RETURNS TABLE(id bigint,student_name text,student_number text,class_name text,grade_name text,deleted_at timestamptz,deleted_by text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
 SELECT a.id,a.details->'old'->>'full_name',a.details->'old'->>'student_number',
 COALESCE(a.details->>'class_name',c.name),COALESCE(a.details->>'grade_name',g.name),a.created_at,
 COALESCE(a.details->>'actor_name',actor.full_name,'غير مسجل')
 FROM public.audit_logs a
 JOIN public.profiles caller ON caller.id=auth.uid() AND caller.school_id=a.school_id
 LEFT JOIN public.classes c ON c.id::text=a.details->'old'->>'class_id'
 LEFT JOIN public.grades g ON g.id=c.grade_id
 LEFT JOIN public.profiles actor ON actor.id=a.actor_id
 WHERE public.is_management(auth.uid()) AND a.entity_type='students' AND a.action='delete_students'
 ORDER BY a.created_at DESC,a.id DESC;
$$;
REVOKE ALL ON FUNCTION public.get_deleted_students() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_deleted_students() TO authenticated,service_role;