CREATE TABLE public.tanafas_subdomains (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid REFERENCES public.schools(id) ON DELETE CASCADE,
  subject_id uuid NOT NULL REFERENCES public.tanafas_subjects(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  order_index integer NOT NULL DEFAULT 1,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.tanafas_subdomains TO authenticated;
GRANT ALL ON public.tanafas_subdomains TO service_role;

ALTER TABLE public.tanafas_subdomains ENABLE ROW LEVEL SECURITY;

CREATE POLICY "tanafas_subdomains_read" ON public.tanafas_subdomains
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "tanafas_subdomains_manage" ON public.tanafas_subdomains
  FOR ALL TO authenticated
  USING (public.can_manage_records(auth.uid()))
  WITH CHECK (public.can_manage_records(auth.uid()));

CREATE TRIGGER tanafas_subdomains_updated_at BEFORE UPDATE ON public.tanafas_subdomains
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE UNIQUE INDEX tanafas_subdomains_unique ON public.tanafas_subdomains (subject_id, lower(btrim(name)));

ALTER TABLE public.tanafas_outcomes
  ADD COLUMN subdomain_id uuid REFERENCES public.tanafas_subdomains(id) ON DELETE CASCADE;

ALTER TABLE public.tanafas_outcomes ALTER COLUMN grade_id DROP NOT NULL;

CREATE UNIQUE INDEX tanafas_outcomes_unique_in_subdomain
  ON public.tanafas_outcomes (subdomain_id, lower(btrim(title)))
  WHERE subdomain_id IS NOT NULL;

CREATE UNIQUE INDEX tanafas_indicators_unique_in_outcome
  ON public.tanafas_indicators (outcome_id, lower(btrim(title)));