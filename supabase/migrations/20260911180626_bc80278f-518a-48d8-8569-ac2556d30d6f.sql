ALTER TABLE public.behavior_types DROP CONSTRAINT behavior_types_violation_degree_check;
ALTER TABLE public.behavior_types ADD CONSTRAINT behavior_types_violation_degree_check CHECK (violation_degree IS NULL OR violation_degree BETWEEN 1 AND 5);
ALTER TABLE public.behavior_violations DROP CONSTRAINT behavior_violations_violation_degree_check;
ALTER TABLE public.behavior_violations ADD CONSTRAINT behavior_violations_violation_degree_check CHECK (violation_degree IS NULL OR violation_degree BETWEEN 1 AND 5);