ALTER TABLE public.motivation_settings
  ADD COLUMN IF NOT EXISTS teacher_ranking_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS teacher_points jsonb NOT NULL DEFAULT '{"attendance":1,"lateness":1,"violation":2,"positive":3,"permit":1,"referral":4,"badge":3,"activeDay":2}'::jsonb;