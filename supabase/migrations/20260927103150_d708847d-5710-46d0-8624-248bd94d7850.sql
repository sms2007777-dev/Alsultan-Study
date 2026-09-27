CREATE OR REPLACE FUNCTION public.prevent_same_item_same_day()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
DECLARE v_day date;
BEGIN
  IF TG_TABLE_NAME = 'behavior_violations' THEN
    IF NEW.is_cancelled THEN RETURN NEW; END IF;
    v_day := (NEW.occurred_at AT TIME ZONE 'Asia/Riyadh')::date;
    IF EXISTS (SELECT 1 FROM public.behavior_violations v WHERE v.id <> NEW.id AND v.student_id = NEW.student_id
      AND v.reported_by = NEW.reported_by AND NOT v.is_cancelled AND v.category = NEW.category
      AND (v.occurred_at AT TIME ZONE 'Asia/Riyadh')::date = v_day) THEN
      RAISE EXCEPTION 'سُجّلت هذه المخالفة نفسها لهذا الطالب من المعلم نفسه في هذا اليوم';
    END IF;
  ELSIF TG_TABLE_NAME = 'positive_behaviors' THEN
    IF NEW.is_cancelled THEN RETURN NEW; END IF;
    IF EXISTS (SELECT 1 FROM public.positive_behaviors p WHERE p.id <> NEW.id AND p.student_id = NEW.student_id
      AND p.awarded_by = NEW.awarded_by AND NOT p.is_cancelled AND p.category = NEW.category
      AND p.occurred_on = NEW.occurred_on) THEN
      RAISE EXCEPTION 'سُجّل هذا السلوك الإيجابي نفسه لهذا الطالب من المعلم نفسه في هذا اليوم';
    END IF;
  ELSIF TG_TABLE_NAME = 'student_badges' THEN
    IF NEW.status <> 'active' OR NEW.awarded_by IS NULL THEN RETURN NEW; END IF;
    v_day := (NEW.awarded_at AT TIME ZONE 'Asia/Riyadh')::date;
    IF EXISTS (SELECT 1 FROM public.student_badges b WHERE b.id <> NEW.id AND b.student_id = NEW.student_id
      AND b.awarded_by = NEW.awarded_by AND b.status = 'active'
      AND (b.badge_id = NEW.badge_id OR (NEW.badge_id IS NULL AND b.badge_title = NEW.badge_title))
      AND (b.awarded_at AT TIME ZONE 'Asia/Riyadh')::date = v_day) THEN
      RAISE EXCEPTION 'مُنحت هذه الشارة نفسها لهذا الطالب من المعلم نفسه في هذا اليوم';
    END IF;
  END IF;
  RETURN NEW;
END; $$;

CREATE TRIGGER trg_violation_same_item_day BEFORE INSERT ON public.behavior_violations FOR EACH ROW EXECUTE FUNCTION public.prevent_same_item_same_day();
CREATE TRIGGER trg_positive_same_item_day BEFORE INSERT ON public.positive_behaviors FOR EACH ROW EXECUTE FUNCTION public.prevent_same_item_same_day();
CREATE TRIGGER trg_badge_same_item_day BEFORE INSERT ON public.student_badges FOR EACH ROW EXECUTE FUNCTION public.prevent_same_item_same_day();