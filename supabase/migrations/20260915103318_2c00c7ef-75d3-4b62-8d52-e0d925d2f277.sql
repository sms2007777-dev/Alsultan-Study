-- ========== تنافس: المراحل ==========
CREATE TABLE public.tanafas_stages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid REFERENCES public.schools(id) ON DELETE CASCADE,
  name text NOT NULL,
  order_index integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tanafas_stages TO authenticated;
GRANT ALL ON public.tanafas_stages TO service_role;
ALTER TABLE public.tanafas_stages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tanafas_stages_read" ON public.tanafas_stages FOR SELECT TO authenticated USING (true);
CREATE POLICY "tanafas_stages_manage" ON public.tanafas_stages FOR ALL TO authenticated
  USING (public.can_manage_records(auth.uid())) WITH CHECK (public.can_manage_records(auth.uid()));
CREATE TRIGGER tanafas_stages_updated_at BEFORE UPDATE ON public.tanafas_stages FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ========== تنافس: الصفوف ==========
CREATE TABLE public.tanafas_grades (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  stage_id uuid NOT NULL REFERENCES public.tanafas_stages(id) ON DELETE CASCADE,
  name text NOT NULL,
  order_index integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tanafas_grades TO authenticated;
GRANT ALL ON public.tanafas_grades TO service_role;
ALTER TABLE public.tanafas_grades ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tanafas_grades_read" ON public.tanafas_grades FOR SELECT TO authenticated USING (true);
CREATE POLICY "tanafas_grades_manage" ON public.tanafas_grades FOR ALL TO authenticated
  USING (public.can_manage_records(auth.uid())) WITH CHECK (public.can_manage_records(auth.uid()));
CREATE TRIGGER tanafas_grades_updated_at BEFORE UPDATE ON public.tanafas_grades FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ========== تنافس: المواد ==========
CREATE TABLE public.tanafas_subjects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid REFERENCES public.schools(id) ON DELETE CASCADE,
  name text NOT NULL,
  icon text NOT NULL DEFAULT '📘',
  color text NOT NULL DEFAULT '#1e407c',
  order_index integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tanafas_subjects TO authenticated;
GRANT ALL ON public.tanafas_subjects TO service_role;
ALTER TABLE public.tanafas_subjects ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tanafas_subjects_read" ON public.tanafas_subjects FOR SELECT TO authenticated USING (true);
CREATE POLICY "tanafas_subjects_manage" ON public.tanafas_subjects FOR ALL TO authenticated
  USING (public.can_manage_records(auth.uid())) WITH CHECK (public.can_manage_records(auth.uid()));
CREATE TRIGGER tanafas_subjects_updated_at BEFORE UPDATE ON public.tanafas_subjects FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ========== تنافس: نواتج التعلم ==========
CREATE TABLE public.tanafas_outcomes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  grade_id uuid NOT NULL REFERENCES public.tanafas_grades(id) ON DELETE CASCADE,
  subject_id uuid NOT NULL REFERENCES public.tanafas_subjects(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  order_index integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tanafas_outcomes TO authenticated;
GRANT ALL ON public.tanafas_outcomes TO service_role;
ALTER TABLE public.tanafas_outcomes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tanafas_outcomes_read" ON public.tanafas_outcomes FOR SELECT TO authenticated USING (true);
CREATE POLICY "tanafas_outcomes_manage" ON public.tanafas_outcomes FOR ALL TO authenticated
  USING (public.can_manage_records(auth.uid())) WITH CHECK (public.can_manage_records(auth.uid()));
CREATE TRIGGER tanafas_outcomes_updated_at BEFORE UPDATE ON public.tanafas_outcomes FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ========== تنافس: المؤشرات ==========
CREATE TABLE public.tanafas_indicators (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  outcome_id uuid NOT NULL REFERENCES public.tanafas_outcomes(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  points integer NOT NULL DEFAULT 10,
  order_index integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tanafas_indicators TO authenticated;
GRANT ALL ON public.tanafas_indicators TO service_role;
ALTER TABLE public.tanafas_indicators ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tanafas_indicators_read" ON public.tanafas_indicators FOR SELECT TO authenticated USING (true);
CREATE POLICY "tanafas_indicators_manage" ON public.tanafas_indicators FOR ALL TO authenticated
  USING (public.can_manage_records(auth.uid())) WITH CHECK (public.can_manage_records(auth.uid()));
CREATE TRIGGER tanafas_indicators_updated_at BEFORE UPDATE ON public.tanafas_indicators FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ========== تنافس: سجل الإنجاز ==========
CREATE TABLE public.tanafas_achievements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  indicator_id uuid NOT NULL REFERENCES public.tanafas_indicators(id) ON DELETE CASCADE,
  class_id uuid REFERENCES public.classes(id) ON DELETE SET NULL,
  points integer NOT NULL DEFAULT 10,
  note text,
  teacher_id uuid NOT NULL REFERENCES public.profiles(id),
  updated_by uuid REFERENCES public.profiles(id),
  achieved_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (student_id, indicator_id)
);
CREATE INDEX tanafas_achievements_student_idx ON public.tanafas_achievements(student_id);
CREATE INDEX tanafas_achievements_indicator_idx ON public.tanafas_achievements(indicator_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tanafas_achievements TO authenticated;
GRANT ALL ON public.tanafas_achievements TO service_role;
ALTER TABLE public.tanafas_achievements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tanafas_achievements_read" ON public.tanafas_achievements FOR SELECT TO authenticated USING (true);
CREATE POLICY "tanafas_achievements_insert" ON public.tanafas_achievements FOR INSERT TO authenticated
  WITH CHECK (public.is_school_staff(auth.uid()) AND teacher_id = auth.uid());
CREATE POLICY "tanafas_achievements_update" ON public.tanafas_achievements FOR UPDATE TO authenticated
  USING (teacher_id = auth.uid() OR public.can_manage_records(auth.uid()))
  WITH CHECK (teacher_id = auth.uid() OR public.can_manage_records(auth.uid()));
CREATE POLICY "tanafas_achievements_delete" ON public.tanafas_achievements FOR DELETE TO authenticated
  USING (teacher_id = auth.uid() OR public.can_manage_records(auth.uid()));
CREATE TRIGGER tanafas_achievements_updated_at BEFORE UPDATE ON public.tanafas_achievements FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER audit_tanafas_achievements AFTER INSERT OR UPDATE OR DELETE ON public.tanafas_achievements FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();

-- ========== تنافس: الشارات ==========
CREATE TABLE public.tanafas_badges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid REFERENCES public.schools(id) ON DELETE CASCADE,
  title text NOT NULL,
  icon text NOT NULL DEFAULT '🏅',
  description text,
  condition_type text NOT NULL DEFAULT 'points',
  threshold integer NOT NULL DEFAULT 1,
  subject_id uuid REFERENCES public.tanafas_subjects(id) ON DELETE CASCADE,
  order_index integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tanafas_badges TO authenticated;
GRANT ALL ON public.tanafas_badges TO service_role;
ALTER TABLE public.tanafas_badges ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tanafas_badges_read" ON public.tanafas_badges FOR SELECT TO authenticated USING (true);
CREATE POLICY "tanafas_badges_manage" ON public.tanafas_badges FOR ALL TO authenticated
  USING (public.can_manage_records(auth.uid())) WITH CHECK (public.can_manage_records(auth.uid()));
CREATE TRIGGER tanafas_badges_updated_at BEFORE UPDATE ON public.tanafas_badges FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ========== تنافس: الإعدادات ==========
CREATE TABLE public.tanafas_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid REFERENCES public.schools(id) ON DELETE CASCADE,
  levels jsonb NOT NULL DEFAULT '[{"name":"مشارك","min":0,"icon":"🔹"},{"name":"متقدم","min":50,"icon":"🔸"},{"name":"متميز","min":120,"icon":"⭐"},{"name":"متقن","min":250,"icon":"🎖"},{"name":"بطل تنافس","min":400,"icon":"🏆"}]'::jsonb,
  quotes jsonb NOT NULL DEFAULT '["كل مؤشر تنجزه… خطوة نحو التميز","تنافس اليوم… تتميز غدًا","إنجازك يصنع الفرق","أتقن، نافس، تميز"]'::jsonb,
  updated_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tanafas_settings TO authenticated;
GRANT ALL ON public.tanafas_settings TO service_role;
ALTER TABLE public.tanafas_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tanafas_settings_read" ON public.tanafas_settings FOR SELECT TO authenticated USING (true);
CREATE POLICY "tanafas_settings_manage" ON public.tanafas_settings FOR ALL TO authenticated
  USING (public.can_manage_records(auth.uid())) WITH CHECK (public.can_manage_records(auth.uid()));
CREATE TRIGGER tanafas_settings_updated_at BEFORE UPDATE ON public.tanafas_settings FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ========== التجهيز المبدئي ==========
INSERT INTO public.tanafas_stages (school_id, name, order_index)
SELECT s.id, 'المرحلة الابتدائية', 1 FROM public.schools s;

INSERT INTO public.tanafas_grades (stage_id, name, order_index)
SELECT st.id, g.name, g.ord FROM public.tanafas_stages st
CROSS JOIN (VALUES ('الصف الثالث الابتدائي', 3), ('الصف السادس الابتدائي', 6)) AS g(name, ord);

INSERT INTO public.tanafas_subjects (school_id, name, icon, order_index)
SELECT s.id, v.name, v.icon, v.ord FROM public.schools s
CROSS JOIN (VALUES ('الرياضيات','📐',1), ('العلوم','🔬',2), ('القراءة','📖',3)) AS v(name, icon, ord);

INSERT INTO public.tanafas_badges (school_id, title, icon, description, condition_type, threshold, order_index)
SELECT s.id, v.title, v.icon, v.descr, v.ctype, v.th, v.ord FROM public.schools s
CROSS JOIN (VALUES
  ('بطل البداية','🏅','عند تحقيق أول مؤشر','first',1,1),
  ('نجم التميز','⭐','عند تحقيق 10 مؤشرات','indicators',10,2),
  ('بطل تنافس','🏆','عند الوصول إلى 200 نقطة','points',200,3)
) AS v(title, icon, descr, ctype, th, ord);

INSERT INTO public.tanafas_badges (school_id, title, icon, description, condition_type, threshold, subject_id, order_index)
SELECT sub.school_id,
  CASE sub.name WHEN 'القراءة' THEN 'بطل القراءة' WHEN 'الرياضيات' THEN 'بطل الرياضيات' ELSE 'بطل العلوم' END,
  sub.icon, 'تميز في مؤشرات ' || sub.name, 'subject_points', 100, sub.id, 10 + sub.order_index
FROM public.tanafas_subjects sub;

INSERT INTO public.tanafas_settings (school_id) SELECT s.id FROM public.schools s;