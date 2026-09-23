ALTER TABLE public.schools
  ADD COLUMN IF NOT EXISTS occasion_starts_at timestamptz,
  ADD COLUMN IF NOT EXISTS occasion_ends_at timestamptz;

COMMENT ON COLUMN public.schools.occasion_starts_at IS 'Optional date and time when the occasion banner becomes visible';
COMMENT ON COLUMN public.schools.occasion_ends_at IS 'Optional date and time when the occasion banner stops being visible';