ALTER TABLE public.motivation_settings
  ADD COLUMN IF NOT EXISTS deduct_violations_from_points boolean NOT NULL DEFAULT true;