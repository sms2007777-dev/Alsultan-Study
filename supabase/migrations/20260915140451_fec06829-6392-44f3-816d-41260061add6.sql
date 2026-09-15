ALTER TABLE public.tanafas_outcomes DROP CONSTRAINT IF EXISTS tanafas_outcomes_grade_id_fkey;

UPDATE public.tanafas_outcomes o
SET grade_id = g.id
FROM public.tanafas_grades tg
JOIN public.grades g ON tg.name LIKE g.name || '%'
WHERE o.grade_id = tg.id;

UPDATE public.tanafas_outcomes o SET grade_id = NULL
WHERE grade_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.grades g WHERE g.id = o.grade_id);

ALTER TABLE public.tanafas_outcomes ADD CONSTRAINT tanafas_outcomes_grade_id_fkey
  FOREIGN KEY (grade_id) REFERENCES public.grades(id) ON DELETE SET NULL;