CREATE TABLE public.school_terms (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  name text NOT NULL,
  starts_on date NOT NULL,
  ends_on date NOT NULL,
  order_index integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.school_terms TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.school_terms TO authenticated;
GRANT ALL ON public.school_terms TO service_role;
ALTER TABLE public.school_terms ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff can read terms" ON public.school_terms FOR SELECT TO authenticated USING (is_school_staff(auth.uid()));
CREATE POLICY "management manage terms" ON public.school_terms FOR ALL TO authenticated USING (is_management(auth.uid())) WITH CHECK (is_management(auth.uid()));

CREATE TABLE public.school_weeks (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  term_id uuid REFERENCES public.school_terms(id) ON DELETE CASCADE,
  week_number integer NOT NULL,
  label text NOT NULL,
  starts_on date NOT NULL,
  ends_on date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (school_id, week_number)
);
GRANT SELECT ON public.school_weeks TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.school_weeks TO authenticated;
GRANT ALL ON public.school_weeks TO service_role;
ALTER TABLE public.school_weeks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff can read weeks" ON public.school_weeks FOR SELECT TO authenticated USING (is_school_staff(auth.uid()));
CREATE POLICY "management manage weeks" ON public.school_weeks FOR ALL TO authenticated USING (is_management(auth.uid())) WITH CHECK (is_management(auth.uid()));

CREATE TRIGGER update_school_terms_updated_at BEFORE UPDATE ON public.school_terms FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER update_school_weeks_updated_at BEFORE UPDATE ON public.school_weeks FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();