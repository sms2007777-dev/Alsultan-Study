CREATE FUNCTION public.standard_target_validate() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE school uuid;
BEGIN
 IF TG_OP='DELETE' THEN
  IF EXISTS(SELECT 1 FROM public.standard_cycles WHERE id=OLD.cycle_id) AND (EXISTS(SELECT 1 FROM public.standard_participation p JOIN public.standard_stages s ON s.id=p.stage_id WHERE s.cycle_id=OLD.cycle_id AND p.class_id=OLD.class_id) OR EXISTS(SELECT 1 FROM public.standard_results p JOIN public.standard_stages s ON s.id=p.stage_id WHERE s.cycle_id=OLD.cycle_id AND p.class_id=OLD.class_id)) THEN RAISE EXCEPTION 'لا يمكن إزالة فصل له مشاركة أو نتائج محفوظة'; END IF;
  RETURN OLD;
 END IF;
 SELECT school_id INTO school FROM public.standard_cycles WHERE id=NEW.cycle_id;
 IF NOT EXISTS(SELECT 1 FROM public.classes WHERE id=NEW.class_id AND school_id=school) THEN RAISE EXCEPTION 'الفصل لا يتبع المدرسة'; END IF;
 RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.standard_target_validate() FROM PUBLIC,anon,authenticated;
DROP TRIGGER standard_target_guard ON public.standard_target_classes;
CREATE TRIGGER standard_target_guard BEFORE INSERT OR DELETE ON public.standard_target_classes FOR EACH ROW EXECUTE FUNCTION public.standard_target_validate();