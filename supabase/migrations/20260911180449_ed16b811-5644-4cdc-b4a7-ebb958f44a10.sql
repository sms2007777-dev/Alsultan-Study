CREATE TABLE public.school_stages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (name IN ('المرحلة الابتدائية','المرحلة المتوسطة','المرحلة الثانوية')),
  order_index integer NOT NULL CHECK (order_index BETWEEN 1 AND 3),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (school_id, name),
  UNIQUE (school_id, order_index)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.school_stages TO authenticated;
GRANT ALL ON public.school_stages TO service_role;
ALTER TABLE public.school_stages ENABLE ROW LEVEL SECURITY;
CREATE POLICY school_stages_read ON public.school_stages FOR SELECT TO authenticated USING (true);
CREATE POLICY school_stages_manage ON public.school_stages FOR ALL TO authenticated USING (public.is_management(auth.uid())) WITH CHECK (public.is_management(auth.uid()));
CREATE TRIGGER school_stages_updated_at BEFORE UPDATE ON public.school_stages FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS primary_color text NOT NULL DEFAULT '#1D4ED8' CHECK (primary_color ~ '^#[0-9A-Fa-f]{6}$');
ALTER TABLE public.grades ADD COLUMN IF NOT EXISTS stage_id uuid REFERENCES public.school_stages(id) ON DELETE RESTRICT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS staff_specialty text CHECK (staff_specialty IS NULL OR staff_specialty IN ('student_affairs','educational_affairs','school_affairs','student_guidance'));
ALTER TABLE public.behavior_types ADD COLUMN IF NOT EXISTS violation_degree integer CHECK (violation_degree IS NULL OR violation_degree BETWEEN 1 AND 4);
ALTER TABLE public.behavior_types ADD COLUMN IF NOT EXISTS guide_category text;
ALTER TABLE public.behavior_violations ADD COLUMN IF NOT EXISTS behavior_type_id uuid REFERENCES public.behavior_types(id) ON DELETE SET NULL;
ALTER TABLE public.behavior_violations ADD COLUMN IF NOT EXISTS violation_degree integer CHECK (violation_degree IS NULL OR violation_degree BETWEEN 1 AND 4);
ALTER TABLE public.behavior_violations ADD COLUMN IF NOT EXISTS guide_category text;
ALTER TABLE public.cases ADD COLUMN IF NOT EXISTS referral_reason text;
ALTER TABLE public.cases ADD COLUMN IF NOT EXISTS problem_details text;
ALTER TABLE public.cases ADD COLUMN IF NOT EXISTS referrer_action text;
ALTER TABLE public.cases ADD COLUMN IF NOT EXISTS routed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.cases ADD COLUMN IF NOT EXISTS routed_at timestamptz;

INSERT INTO public.school_stages (school_id, name, order_index)
SELECT schools.id, stage.name, stage.order_index
FROM public.schools
CROSS JOIN (VALUES
    ('المرحلة الابتدائية', 1),
    ('المرحلة المتوسطة', 2),
    ('المرحلة الثانوية', 3)
) AS stage(name, order_index)
ON CONFLICT (school_id, name) DO UPDATE SET order_index = EXCLUDED.order_index;

UPDATE public.grades g
SET stage_id = s.id
FROM public.school_stages s
WHERE s.school_id = g.school_id
  AND s.name = 'المرحلة الابتدائية'
  AND g.stage_id IS NULL;

INSERT INTO public.grades (school_id, name, level_number)
SELECT s.school_id, level_data.name, level_data.level_number
FROM public.school_stages s
CROSS JOIN (VALUES
  ('الأول المتوسط', 101), ('الثاني المتوسط', 102), ('الثالث المتوسط', 103)
) AS level_data(name, level_number)
WHERE s.name = 'المرحلة المتوسطة'
  AND NOT EXISTS (SELECT 1 FROM public.grades g WHERE g.school_id = s.school_id AND g.name = level_data.name);

INSERT INTO public.grades (school_id, name, level_number)
SELECT s.school_id, level_data.name, level_data.level_number
FROM public.school_stages s
CROSS JOIN (VALUES
  ('الأول الثانوي', 201), ('الثاني الثانوي', 202), ('الثالث الثانوي', 203)
) AS level_data(name, level_number)
WHERE s.name = 'المرحلة الثانوية'
  AND NOT EXISTS (SELECT 1 FROM public.grades g WHERE g.school_id = s.school_id AND g.name = level_data.name);

UPDATE public.grades g
SET stage_id = s.id
FROM public.school_stages s
WHERE s.school_id = g.school_id
  AND ((g.level_number BETWEEN 101 AND 103 AND s.name = 'المرحلة المتوسطة')
    OR (g.level_number BETWEEN 201 AND 203 AND s.name = 'المرحلة الثانوية'))
  AND g.stage_id IS NULL;

ALTER TABLE public.grades ALTER COLUMN stage_id SET NOT NULL;
CREATE INDEX IF NOT EXISTS grades_stage_id_idx ON public.grades(stage_id);
CREATE INDEX IF NOT EXISTS behavior_types_guide_idx ON public.behavior_types(school_id, kind, violation_degree, guide_category);
CREATE INDEX IF NOT EXISTS behavior_violations_type_idx ON public.behavior_violations(behavior_type_id);
CREATE INDEX IF NOT EXISTS cases_assignment_status_idx ON public.cases(assigned_to, status, created_at DESC);

DROP POLICY IF EXISTS cases_manage ON public.cases;
CREATE POLICY cases_manage ON public.cases FOR UPDATE TO authenticated
USING (public.is_management(auth.uid()) OR assigned_to = auth.uid())
WITH CHECK (public.is_management(auth.uid()) OR assigned_to = auth.uid() OR routed_by = auth.uid());

CREATE TRIGGER audit_school_stages AFTER INSERT OR UPDATE OR DELETE ON public.school_stages FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();