ALTER TABLE public.students ADD COLUMN IF NOT EXISTS national_id text, ADD COLUMN IF NOT EXISTS phone text;
CREATE UNIQUE INDEX IF NOT EXISTS students_school_national_id_key ON public.students(school_id, national_id) WHERE national_id IS NOT NULL;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS national_id text;
ALTER TABLE public.lateness ADD COLUMN IF NOT EXISTS late_type text NOT NULL DEFAULT 'morning', ADD COLUMN IF NOT EXISTS period_number integer;
ALTER TABLE public.lateness DROP CONSTRAINT IF EXISTS lateness_late_type_check;
ALTER TABLE public.lateness ADD CONSTRAINT lateness_late_type_check CHECK (late_type IN ('morning','class'));

CREATE TABLE IF NOT EXISTS public.behavior_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('positive','violation')),
  name text NOT NULL,
  points integer NOT NULL DEFAULT 0,
  severity severity_level NOT NULL DEFAULT 'low',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.behavior_types TO authenticated;
GRANT ALL ON public.behavior_types TO service_role;
ALTER TABLE public.behavior_types ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS behavior_types_read ON public.behavior_types;
CREATE POLICY behavior_types_read ON public.behavior_types FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS behavior_types_manage ON public.behavior_types;
CREATE POLICY behavior_types_manage ON public.behavior_types FOR ALL TO authenticated USING (public.is_management(auth.uid())) WITH CHECK (public.is_management(auth.uid()));
DROP TRIGGER IF EXISTS behavior_types_updated_at ON public.behavior_types;
CREATE TRIGGER behavior_types_updated_at BEFORE UPDATE ON public.behavior_types FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

INSERT INTO public.behavior_types (school_id, kind, name, points, severity)
SELECT s.id, v.kind, v.name, v.points, v.severity::severity_level
FROM public.schools s
CROSS JOIN (VALUES
  ('positive','التميز في الحضور والانضباط',5,'low'),
  ('positive','المشاركة الفاعلة في الحصة',5,'low'),
  ('positive','مساعدة الزملاء',3,'low'),
  ('positive','النظافة والمظهر اللائق',3,'low'),
  ('positive','التفوق الدراسي',10,'low'),
  ('positive','الالتزام بالواجبات',5,'low'),
  ('violation','التأخر المتكرر',0,'low'),
  ('violation','عدم إحضار الكتب والأدوات',0,'low'),
  ('violation','إزعاج داخل الفصل',0,'medium'),
  ('violation','استخدام الجوال أثناء الحصة',0,'medium'),
  ('violation','الإساءة اللفظية للزملاء',0,'high'),
  ('violation','الإضرار بممتلكات المدرسة',0,'high'),
  ('violation','الاعتداء الجسدي',0,'critical')
) AS v(kind,name,points,severity)
WHERE NOT EXISTS (SELECT 1 FROM public.behavior_types bt WHERE bt.school_id = s.id AND bt.name = v.name AND bt.kind = v.kind);

INSERT INTO public.classes (school_id, academic_year_id, grade_id, name)
SELECT g.school_id, ay.id, g.id, g.name || ' / ' || sec.label
FROM public.grades g
JOIN public.academic_years ay ON ay.school_id = g.school_id AND ay.is_current
CROSS JOIN (VALUES ('أ'),('ب')) AS sec(label)
WHERE NOT EXISTS (
  SELECT 1 FROM public.classes c WHERE c.grade_id = g.id AND c.name = g.name || ' / ' || sec.label
);