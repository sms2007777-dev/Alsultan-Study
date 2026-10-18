CREATE TABLE public.initiatives (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES public.profiles(id),
  title text NOT NULL,
  description text,
  domain text NOT NULL DEFAULT 'positive',
  class_id uuid REFERENCES public.classes(id) ON DELETE SET NULL,
  base_start date NOT NULL,
  base_end date NOT NULL,
  eval_start date NOT NULL,
  eval_end date,
  target_percent integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.initiatives TO authenticated;
GRANT ALL ON public.initiatives TO service_role;
ALTER TABLE public.initiatives ENABLE ROW LEVEL SECURITY;
CREATE POLICY ini_select ON public.initiatives FOR SELECT TO authenticated USING (school_id = (SELECT p.school_id FROM public.profiles p WHERE p.id = (SELECT auth.uid())));
CREATE POLICY ini_insert ON public.initiatives FOR INSERT TO authenticated WITH CHECK (created_by = (SELECT auth.uid()) AND school_id = (SELECT p.school_id FROM public.profiles p WHERE p.id = (SELECT auth.uid())));
CREATE POLICY ini_update ON public.initiatives FOR UPDATE TO authenticated USING (created_by = (SELECT auth.uid()) OR (SELECT public.can_manage_records((SELECT auth.uid())))) WITH CHECK (school_id = (SELECT p.school_id FROM public.profiles p WHERE p.id = (SELECT auth.uid())));
CREATE POLICY ini_delete ON public.initiatives FOR DELETE TO authenticated USING (created_by = (SELECT auth.uid()) OR (SELECT public.can_manage_records((SELECT auth.uid()))));
CREATE TRIGGER ini_updated BEFORE UPDATE ON public.initiatives FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();