ALTER TABLE public.behavior_form_entries ADD COLUMN teacher_id uuid REFERENCES public.profiles(id) ON DELETE RESTRICT;
CREATE UNIQUE INDEX behavior_form_entries_teacher_student_watch_idx ON public.behavior_form_entries (school_id, teacher_id, student_id) WHERE form_id = 'watch' AND teacher_id IS NOT NULL AND student_id IS NOT NULL;
CREATE INDEX behavior_form_entries_teacher_idx ON public.behavior_form_entries (teacher_id, updated_at DESC) WHERE teacher_id IS NOT NULL;
CREATE OR REPLACE FUNCTION public.validate_teacher_watch_form() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.teacher_id IS NOT NULL AND (NEW.teacher_id IS DISTINCT FROM OLD.teacher_id OR NEW.student_id IS DISTINCT FROM OLD.student_id OR NEW.school_id IS DISTINCT FROM OLD.school_id OR NEW.form_id IS DISTINCT FROM OLD.form_id) THEN
    RAISE EXCEPTION 'لا يمكن تغيير المعلم أو الطالب المرتبط بالنموذج المحفوظ';
  END IF;
  IF NEW.teacher_id IS NOT NULL THEN
    IF NEW.form_id <> 'watch' OR NEW.student_id IS NULL THEN RAISE EXCEPTION 'نموذج الرصد يتطلب معلمًا وطالبًا محددين'; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=NEW.teacher_id AND p.school_id=NEW.school_id) OR NOT EXISTS (SELECT 1 FROM public.students s WHERE s.id=NEW.student_id AND s.school_id=NEW.school_id) THEN RAISE EXCEPTION 'المعلم والطالب يجب أن ينتميا إلى مدرسة النموذج'; END IF;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER behavior_form_entries_teacher_scope BEFORE INSERT OR UPDATE ON public.behavior_form_entries FOR EACH ROW EXECUTE FUNCTION public.validate_teacher_watch_form();