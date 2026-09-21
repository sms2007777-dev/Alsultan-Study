
INSERT INTO public.staff_class_assignments (staff_id, class_id, is_homeroom)
SELECT p.id, c.id, false
FROM public.profiles p
JOIN public.user_roles r ON r.user_id = p.id
JOIN public.classes c ON c.school_id = p.school_id
WHERE r.role IN ('vice_principal','counselor','activity_leader')
  AND NOT EXISTS (
    SELECT 1 FROM public.staff_class_assignments a
    WHERE a.staff_id = p.id AND a.class_id = c.id
  );

CREATE OR REPLACE FUNCTION public.assign_leadership_to_new_class()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.staff_class_assignments (staff_id, class_id, is_homeroom)
  SELECT p.id, NEW.id, false
  FROM public.profiles p
  JOIN public.user_roles r ON r.user_id = p.id
  WHERE r.role IN ('vice_principal','counselor','activity_leader')
    AND p.school_id = NEW.school_id
    AND NOT EXISTS (
      SELECT 1 FROM public.staff_class_assignments a
      WHERE a.staff_id = p.id AND a.class_id = NEW.id
    );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS assign_leadership_on_new_class ON public.classes;
CREATE TRIGGER assign_leadership_on_new_class
AFTER INSERT ON public.classes
FOR EACH ROW EXECUTE FUNCTION public.assign_leadership_to_new_class();
