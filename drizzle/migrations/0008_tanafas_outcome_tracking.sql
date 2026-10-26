CREATE TABLE public.tanafas_outcome_tracking (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id uuid NOT NULL,
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  outcome_id uuid NOT NULL REFERENCES public.tanafas_outcomes(id) ON DELETE CASCADE,
  needs_reinforcement boolean,
  reinforcement_done boolean NOT NULL DEFAULT false,
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (teacher_id, class_id, outcome_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tanafas_outcome_tracking TO authenticated;
GRANT ALL ON public.tanafas_outcome_tracking TO service_role;
ALTER TABLE public.tanafas_outcome_tracking ENABLE ROW LEVEL SECURITY;
CREATE POLICY "outcome_tracking_read" ON public.tanafas_outcome_tracking FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid()));
CREATE POLICY "outcome_tracking_insert" ON public.tanafas_outcome_tracking FOR INSERT TO authenticated WITH CHECK (teacher_id = auth.uid() OR public.is_management(auth.uid()));
CREATE POLICY "outcome_tracking_update" ON public.tanafas_outcome_tracking FOR UPDATE TO authenticated USING (teacher_id = auth.uid() OR public.is_management(auth.uid())) WITH CHECK (teacher_id = auth.uid() OR public.is_management(auth.uid()));
CREATE POLICY "outcome_tracking_delete" ON public.tanafas_outcome_tracking FOR DELETE TO authenticated USING (teacher_id = auth.uid() OR public.is_management(auth.uid()));
CREATE TRIGGER outcome_tracking_updated_at BEFORE UPDATE ON public.tanafas_outcome_tracking FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();