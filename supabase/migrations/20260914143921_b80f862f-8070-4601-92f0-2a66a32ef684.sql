ALTER TABLE public.behavior_types DROP CONSTRAINT IF EXISTS behavior_types_violation_degree_check;
ALTER TABLE public.behavior_types ADD CONSTRAINT behavior_types_violation_degree_check CHECK (violation_degree IS NULL OR (violation_degree BETWEEN 1 AND 6));
ALTER TABLE public.behavior_violations DROP CONSTRAINT IF EXISTS behavior_violations_violation_degree_check;
ALTER TABLE public.behavior_violations ADD CONSTRAINT behavior_violations_violation_degree_check CHECK (violation_degree IS NULL OR (violation_degree BETWEEN 1 AND 6));
ALTER TABLE public.behavior_violations DROP CONSTRAINT IF EXISTS behavior_violations_occurrence_check;
ALTER TABLE public.behavior_violations ADD CONSTRAINT behavior_violations_occurrence_check CHECK (occurrence IS NULL OR (occurrence BETWEEN 1 AND 4));