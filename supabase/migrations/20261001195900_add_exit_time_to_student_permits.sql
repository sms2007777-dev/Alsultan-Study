ALTER TABLE public.student_permits
  ADD COLUMN exit_time time;

COMMENT ON COLUMN public.student_permits.exit_time IS 'Student departure or permit time in the school local time zone.';
