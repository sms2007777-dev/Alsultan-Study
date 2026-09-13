CREATE TABLE public.report_letterhead (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE UNIQUE,
  education_directorate text,
  school_name text,
  department text,
  academic_year text,
  principal_name text,
  vice_principal_name text,
  ministry_logo_path text,
  updated_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE ON public.report_letterhead TO authenticated;
GRANT ALL ON public.report_letterhead TO service_role;

ALTER TABLE public.report_letterhead ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff can read letterhead" ON public.report_letterhead
FOR SELECT TO authenticated
USING (public.is_school_staff(auth.uid()));

CREATE POLICY "Management can insert letterhead" ON public.report_letterhead
FOR INSERT TO authenticated
WITH CHECK (public.is_management(auth.uid()));

CREATE POLICY "Management can update letterhead" ON public.report_letterhead
FOR UPDATE TO authenticated
USING (public.is_management(auth.uid()))
WITH CHECK (public.is_management(auth.uid()));

CREATE TRIGGER set_report_letterhead_updated_at
BEFORE UPDATE ON public.report_letterhead
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();