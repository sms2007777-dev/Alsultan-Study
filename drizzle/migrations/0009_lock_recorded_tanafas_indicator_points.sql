CREATE OR REPLACE FUNCTION public.prevent_tanafas_achievement_rewrite()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.student_id IS DISTINCT FROM OLD.student_id
     OR NEW.indicator_id IS DISTINCT FROM OLD.indicator_id
     OR NEW.points IS DISTINCT FROM OLD.points
     OR NEW.teacher_id IS DISTINCT FROM OLD.teacher_id
     OR NEW.class_id IS DISTINCT FROM OLD.class_id
     OR NEW.achieved_at IS DISTINCT FROM OLD.achieved_at THEN
    RAISE EXCEPTION 'تم رصد هذا المؤشر مسبقًا؛ احذف النقاط أولًا ثم أعد الرصد.' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER prevent_tanafas_achievement_rewrite
BEFORE UPDATE ON public.tanafas_achievements
FOR EACH ROW EXECUTE FUNCTION public.prevent_tanafas_achievement_rewrite();