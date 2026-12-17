CREATE OR REPLACE FUNCTION public.set_motivation_points_paused(_school_id uuid, _paused boolean) RETURNS timestamptz LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE stopped timestamptz;
BEGIN
 IF NOT public.has_role(auth.uid(), 'main_admin'::public.app_role) THEN RAISE EXCEPTION 'Not allowed' USING ERRCODE='42501'; END IF;
 UPDATE public.motivation_settings SET points_paused_at = CASE WHEN _paused THEN coalesce(points_paused_at, clock_timestamp()) ELSE NULL END, updated_by=auth.uid(), updated_at=now() WHERE school_id=_school_id RETURNING points_paused_at INTO stopped;
 IF NOT FOUND THEN RAISE EXCEPTION 'Save motivation settings first'; END IF;
 RETURN stopped;
END $$;
REVOKE ALL ON FUNCTION public.set_motivation_points_paused(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_motivation_points_paused(uuid, boolean) TO authenticated;