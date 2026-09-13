CREATE TABLE public.subjects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  name text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (school_id, name)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.subjects TO authenticated;
GRANT ALL ON public.subjects TO service_role;
ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff read subjects" ON public.subjects FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid()));
CREATE POLICY "management manage subjects" ON public.subjects FOR ALL TO authenticated USING (public.is_management(auth.uid())) WITH CHECK (public.is_management(auth.uid()));
CREATE TRIGGER set_subjects_updated_at BEFORE UPDATE ON public.subjects FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.staff_subjects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  subject_id uuid NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (staff_id, subject_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.staff_subjects TO authenticated;
GRANT ALL ON public.staff_subjects TO service_role;
ALTER TABLE public.staff_subjects ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff read staff subjects" ON public.staff_subjects FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid()));
CREATE POLICY "management manage staff subjects" ON public.staff_subjects FOR ALL TO authenticated USING (public.is_management(auth.uid())) WITH CHECK (public.is_management(auth.uid()));

INSERT INTO public.subjects (school_id, name)
SELECT s.id, v.name FROM public.schools s
CROSS JOIN (VALUES ('القرآن الكريم'),('التربية الإسلامية'),('اللغة العربية'),('الرياضيات'),('العلوم'),('الدراسات الاجتماعية'),('اللغة الإنجليزية'),('التربية الفنية'),('التربية البدنية'),('المهارات الرقمية'),('المهارات الحياتية والأسرية'),('التفكير الناقد')) AS v(name)
ON CONFLICT DO NOTHING;