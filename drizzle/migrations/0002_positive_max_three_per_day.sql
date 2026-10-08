CREATE OR REPLACE FUNCTION public.prevent_same_item_same_day()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public'
AS $function$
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
    IF (SELECT count(*) FROM public.positive_behaviors p WHERE p.id <> NEW.id AND p.student_id = NEW.student_id
      AND p.awarded_by = NEW.awarded_by AND NOT p.is_cancelled AND p.occurred_on = NEW.occurred_on) >= 3 THEN
      RAISE EXCEPTION 'الحد الأقصى 3 سلوكيات إيجابية للطالب نفسه من المعلم نفسه في اليوم';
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
END; $function$;