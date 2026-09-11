ALTER TABLE public.positive_behaviors
  ADD COLUMN IF NOT EXISTS occurred_on date NOT NULL DEFAULT CURRENT_DATE,
  ADD COLUMN IF NOT EXISTS period_number integer,
  ADD COLUMN IF NOT EXISTS attachment_path text,
  ADD COLUMN IF NOT EXISTS encouragement_message text,
  ADD COLUMN IF NOT EXISTS behavior_type_id uuid REFERENCES public.behavior_types(id),
  ADD COLUMN IF NOT EXISTS updated_by uuid REFERENCES public.profiles(id);

CREATE INDEX IF NOT EXISTS positive_behaviors_occurred_on_idx ON public.positive_behaviors(occurred_on DESC);
CREATE INDEX IF NOT EXISTS positive_behaviors_student_idx ON public.positive_behaviors(student_id, occurred_on DESC);
CREATE INDEX IF NOT EXISTS positive_behaviors_awarded_by_idx ON public.positive_behaviors(awarded_by, occurred_on DESC);

CREATE TABLE IF NOT EXISTS public.motivation_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL UNIQUE REFERENCES public.schools(id) ON DELETE CASCADE,
  daily_entry_limit integer NOT NULL DEFAULT 20,
  weekly_points_cap integer,
  encouragement_enabled boolean NOT NULL DEFAULT true,
  season_label text NOT NULL DEFAULT 'الفصل الدراسي الحالي',
  season_starts_on date,
  season_ends_on date,
  updated_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE ON public.motivation_settings TO authenticated;
GRANT ALL ON public.motivation_settings TO service_role;

ALTER TABLE public.motivation_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "staff read motivation settings" ON public.motivation_settings;
CREATE POLICY "staff read motivation settings" ON public.motivation_settings
  FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid()));

DROP POLICY IF EXISTS "admin insert motivation settings" ON public.motivation_settings;
CREATE POLICY "admin insert motivation settings" ON public.motivation_settings
  FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'main_admin'));

DROP POLICY IF EXISTS "admin update motivation settings" ON public.motivation_settings;
CREATE POLICY "admin update motivation settings" ON public.motivation_settings
  FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'main_admin')) WITH CHECK (public.has_role(auth.uid(), 'main_admin'));

DROP TRIGGER IF EXISTS motivation_settings_updated_at ON public.motivation_settings;
CREATE TRIGGER motivation_settings_updated_at BEFORE UPDATE ON public.motivation_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

INSERT INTO public.motivation_settings (school_id)
SELECT s.id FROM public.schools s
ON CONFLICT (school_id) DO NOTHING;

INSERT INTO public.behavior_types (school_id, kind, name, points, severity, is_active)
SELECT s.id, 'positive', v.name, v.points, 'low', true
FROM public.schools s
CROSS JOIN (VALUES
  ('الانضباط والالتزام', 5),
  ('الحضور المنتظم', 3),
  ('الالتزام بالطابور الصباحي', 2),
  ('احترام المعلمين والعاملين', 5),
  ('احترام الزملاء', 3),
  ('التعاون والمساعدة', 3),
  ('المبادرة وتحمل المسؤولية', 5),
  ('المحافظة على الممتلكات المدرسية', 3),
  ('النظافة والترتيب', 2),
  ('المشاركة الصفية', 2),
  ('المشاركة في الأنشطة', 3),
  ('التميز الأكاديمي', 5),
  ('مساعدة الطلاب الآخرين', 3),
  ('القيادة الإيجابية', 5),
  ('المبادرات التطوعية', 5),
  ('تطبيق القيم والسلوكيات الحميدة', 4),
  ('تمثيل المدرسة بصورة مشرفة', 10),
  ('المبادرة في حل المشكلات', 4),
  ('المحافظة على البيئة المدرسية', 3),
  ('مبادرة مدرسية متميزة', 10)
) AS v(name, points)
WHERE NOT EXISTS (
  SELECT 1 FROM public.behavior_types bt
  WHERE bt.school_id = s.id AND bt.kind = 'positive' AND bt.name = v.name
);