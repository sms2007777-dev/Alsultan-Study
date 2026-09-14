ALTER TABLE public.behavior_types DROP CONSTRAINT IF EXISTS behavior_types_violation_degree_check;
ALTER TABLE public.behavior_violations DROP CONSTRAINT IF EXISTS behavior_violations_violation_degree_check;
ALTER TABLE public.behavior_types ADD CONSTRAINT behavior_types_violation_degree_check CHECK (violation_degree IS NULL OR (violation_degree BETWEEN 1 AND 7));
ALTER TABLE public.behavior_violations ADD CONSTRAINT behavior_violations_violation_degree_check CHECK (violation_degree IS NULL OR (violation_degree BETWEEN 1 AND 7));
UPDATE public.behavior_types SET violation_degree = 7 WHERE violation_degree = 6;
UPDATE public.behavior_types SET violation_degree = 6 WHERE violation_degree = 5;
UPDATE public.behavior_violations SET violation_degree = 7 WHERE violation_degree = 6;
UPDATE public.behavior_violations SET violation_degree = 6 WHERE violation_degree = 5;