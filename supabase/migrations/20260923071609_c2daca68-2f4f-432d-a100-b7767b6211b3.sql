ALTER TABLE public.schools
  ADD COLUMN IF NOT EXISTS occasion_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS occasion_title text,
  ADD COLUMN IF NOT EXISTS occasion_message text,
  ADD COLUMN IF NOT EXISTS occasion_image_path text;

COMMENT ON COLUMN public.schools.occasion_enabled IS 'Controls whether the school occasion banner is displayed inside the platform';
COMMENT ON COLUMN public.schools.occasion_title IS 'Optional occasion title displayed in the platform banner';
COMMENT ON COLUMN public.schools.occasion_message IS 'Optional occasion message displayed in the platform banner';
COMMENT ON COLUMN public.schools.occasion_image_path IS 'Optional school-branding storage path for the occasion image';