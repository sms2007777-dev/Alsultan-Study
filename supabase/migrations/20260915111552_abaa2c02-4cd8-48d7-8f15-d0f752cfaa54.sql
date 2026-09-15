CREATE OR REPLACE FUNCTION public.delete_behavior_type(_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE _kind text;
BEGIN
  SELECT kind INTO _kind FROM public.behavior_types WHERE id = _id;
  IF _kind IS NULL THEN RETURN; END IF;

  IF _kind = 'positive' THEN
    IF NOT public.is_school_staff(auth.uid()) THEN
      RAISE EXCEPTION 'not allowed';
    END IF;
  ELSE
    IF NOT public.can_manage_records(auth.uid()) THEN
      RAISE EXCEPTION 'not allowed';
    END IF;
  END IF;

  UPDATE public.positive_behaviors SET behavior_type_id = NULL WHERE behavior_type_id = _id;
  UPDATE public.behavior_violations SET behavior_type_id = NULL WHERE behavior_type_id = _id;
  DELETE FROM public.behavior_types WHERE id = _id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.delete_behavior_type(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_behavior_type(uuid) TO authenticated;