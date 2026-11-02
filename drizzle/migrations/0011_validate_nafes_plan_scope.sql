CREATE OR REPLACE FUNCTION public.validate_nafes_plan_scope()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE v_subject uuid; v_grade uuid; v_class_grade uuid;
BEGIN
  SELECT subject_id, grade_id INTO v_subject, v_grade FROM public.tanafas_outcomes WHERE id = NEW.outcome_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'ناتج التعلم غير موجود' USING ERRCODE = '23514'; END IF;
  IF NEW.subject_id IS DISTINCT FROM v_subject THEN
    RAISE EXCEPTION 'يجب أن تكون جميع نواتج الخطة من المادة نفسها' USING ERRCODE = '23514';
  END IF;
  IF NEW.grade_id IS NULL THEN NEW.grade_id := v_grade; END IF;
  IF NEW.grade_id IS NULL OR (v_grade IS NOT NULL AND NEW.grade_id IS DISTINCT FROM v_grade) THEN
    RAISE EXCEPTION 'ناتج التعلم لا يتوافق مع صف الخطة' USING ERRCODE = '23514';
  END IF;
  IF NEW.class_id IS NOT NULL THEN
    SELECT grade_id INTO v_class_grade FROM public.classes WHERE id = NEW.class_id;
    IF NOT FOUND OR v_class_grade IS DISTINCT FROM NEW.grade_id THEN
      RAISE EXCEPTION 'الفصل لا يتوافق مع صف الخطة' USING ERRCODE = '23514';
    END IF;
  END IF;
  IF NEW.indicator_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.tanafas_indicators WHERE id = NEW.indicator_id AND outcome_id = NEW.outcome_id) THEN
    RAISE EXCEPTION 'المؤشر لا يتبع ناتج التعلم المختار' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER validate_nafes_plan_scope BEFORE INSERT OR UPDATE ON public.tanafas_plan_items FOR EACH ROW EXECUTE FUNCTION public.validate_nafes_plan_scope();