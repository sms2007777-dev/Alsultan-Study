ALTER TABLE public.behavior_types ADD COLUMN IF NOT EXISTS deduction_points integer;
ALTER TABLE public.behavior_violations ADD COLUMN IF NOT EXISTS deduction_points integer;
ALTER TABLE public.behavior_types ADD CONSTRAINT behavior_types_deduction_range CHECK (deduction_points IS NULL OR (deduction_points >= 0 AND deduction_points <= 100));
ALTER TABLE public.behavior_violations ADD CONSTRAINT behavior_violations_deduction_range CHECK (deduction_points IS NULL OR (deduction_points >= 0 AND deduction_points <= 100));