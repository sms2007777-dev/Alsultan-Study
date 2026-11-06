ALTER FUNCTION public.capture_school_archive(uuid,text) SET jit = off;
CREATE INDEX IF NOT EXISTS archive_students_school_idx ON public.students(school_id,id);
CREATE INDEX IF NOT EXISTS archive_profiles_school_idx ON public.profiles(school_id,id);