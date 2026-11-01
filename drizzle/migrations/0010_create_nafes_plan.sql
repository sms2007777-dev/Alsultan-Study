CREATE TABLE public.tanafas_plan_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id uuid NOT NULL REFERENCES public.tanafas_subjects(id) ON DELETE CASCADE,
  grade_id uuid REFERENCES public.grades(id) ON DELETE SET NULL,
  class_id uuid REFERENCES public.classes(id) ON DELETE SET NULL,
  teacher_id uuid,
  outcome_id uuid NOT NULL REFERENCES public.tanafas_outcomes(id) ON DELETE CASCADE,
  indicator_id uuid REFERENCES public.tanafas_indicators(id) ON DELETE SET NULL,
  current_level text,
  target text,
  week_label text,
  day_label text,
  plan_date date,
  practices text[] NOT NULL DEFAULT '{}',
  execution_result text,
  completion_percent integer NOT NULL DEFAULT 0,
  corrective_actions text,
  status text NOT NULL DEFAULT 'planned',
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tanafas_plan_items TO authenticated;
GRANT ALL ON public.tanafas_plan_items TO service_role;
ALTER TABLE public.tanafas_plan_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "plan_items_read" ON public.tanafas_plan_items FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid()));
CREATE POLICY "plan_items_insert" ON public.tanafas_plan_items FOR INSERT TO authenticated WITH CHECK (teacher_id = auth.uid() OR public.is_management(auth.uid()));
CREATE POLICY "plan_items_update" ON public.tanafas_plan_items FOR UPDATE TO authenticated USING (teacher_id = auth.uid() OR public.is_management(auth.uid())) WITH CHECK (teacher_id = auth.uid() OR public.is_management(auth.uid()));
CREATE POLICY "plan_items_delete" ON public.tanafas_plan_items FOR DELETE TO authenticated USING (teacher_id = auth.uid() OR public.is_management(auth.uid()));
CREATE TRIGGER plan_items_updated_at BEFORE UPDATE ON public.tanafas_plan_items FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.tanafas_plan_evidence (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_item_id uuid NOT NULL REFERENCES public.tanafas_plan_items(id) ON DELETE CASCADE,
  file_path text,
  file_name text,
  file_type text,
  execution_date date,
  pre_score numeric,
  post_score numeric,
  note text,
  uploaded_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tanafas_plan_evidence TO authenticated;
GRANT ALL ON public.tanafas_plan_evidence TO service_role;
ALTER TABLE public.tanafas_plan_evidence ENABLE ROW LEVEL SECURITY;
CREATE POLICY "plan_evidence_read" ON public.tanafas_plan_evidence FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid()));
CREATE POLICY "plan_evidence_insert" ON public.tanafas_plan_evidence FOR INSERT TO authenticated WITH CHECK (uploaded_by = auth.uid() OR public.is_management(auth.uid()));
CREATE POLICY "plan_evidence_update" ON public.tanafas_plan_evidence FOR UPDATE TO authenticated USING (uploaded_by = auth.uid() OR public.is_management(auth.uid())) WITH CHECK (uploaded_by = auth.uid() OR public.is_management(auth.uid()));
CREATE POLICY "plan_evidence_delete" ON public.tanafas_plan_evidence FOR DELETE TO authenticated USING (uploaded_by = auth.uid() OR public.is_management(auth.uid()));

CREATE TABLE public.tanafas_plan_practices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  order_index integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tanafas_plan_practices TO authenticated;
GRANT ALL ON public.tanafas_plan_practices TO service_role;
ALTER TABLE public.tanafas_plan_practices ENABLE ROW LEVEL SECURITY;
CREATE POLICY "plan_practices_read" ON public.tanafas_plan_practices FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid()));
CREATE POLICY "plan_practices_write" ON public.tanafas_plan_practices FOR INSERT TO authenticated WITH CHECK (public.is_school_staff(auth.uid()));
CREATE POLICY "plan_practices_update" ON public.tanafas_plan_practices FOR UPDATE TO authenticated USING (public.is_management(auth.uid())) WITH CHECK (public.is_management(auth.uid()));
CREATE POLICY "plan_practices_delete" ON public.tanafas_plan_practices FOR DELETE TO authenticated USING (public.is_management(auth.uid()));

INSERT INTO public.tanafas_plan_practices (name, order_index) VALUES
  ('التدريب على نماذج نافس', 1),
  ('التدريس الصريح', 2),
  ('التعلم النشط', 3),
  ('المعالجة العلاجية', 4),
  ('المجموعات المرنة', 5),
  ('تحليل الأخطاء', 6),
  ('الاختبارات القصيرة', 7),
  ('الأنشطة التطبيقية', 8),
  ('التعلم بالأقران', 9),
  ('التقويم القبلي والبعدي', 10);