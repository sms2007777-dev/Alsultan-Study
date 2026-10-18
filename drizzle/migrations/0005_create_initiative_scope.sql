ALTER TABLE public.initiatives ADD COLUMN class_ids uuid[];
ALTER TABLE public.initiatives ADD COLUMN stage_ids uuid[];
COMMENT ON COLUMN public.initiatives.class_id IS 'DEPRECATED: replaced by class_ids (multiple classes) and stage_ids (stages scope)';