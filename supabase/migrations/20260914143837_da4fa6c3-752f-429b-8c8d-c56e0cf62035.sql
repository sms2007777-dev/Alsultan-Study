ALTER TABLE public.behavior_types ADD COLUMN IF NOT EXISTS violation_system text NOT NULL DEFAULT 'داخل المدرسة';
ALTER TABLE public.behavior_violations ADD COLUMN IF NOT EXISTS violation_system text;
ALTER TABLE public.behavior_violations ADD COLUMN IF NOT EXISTS occurrence integer;