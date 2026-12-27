CREATE OR REPLACE FUNCTION public.import_madrasati_absence(_date date, _mode text, _rows jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE actor uuid := auth.uid(); school uuid; item jsonb; sid uuid; cid uuid; result jsonb := '[]'::jsonb; nums integer[]; n integer; count_rows integer;
BEGIN
  school := public.nafes_staff_school();
  IF actor IS NULL OR school IS NULL OR NOT public.is_management(actor) THEN RAISE EXCEPTION 'ليس لديك صلاحية استيراد الغياب'; END IF;
  IF _date IS NULL OR _date > (now() AT TIME ZONE 'Asia/Riyadh')::date OR _mode NOT IN ('period','full_day') THEN RAISE EXCEPTION 'تاريخ أو نوع غياب غير صالح'; END IF;
  IF jsonb_typeof(_rows) <> 'array' OR jsonb_array_length(_rows) < 1 OR jsonb_array_length(_rows) > 3000 THEN RAISE EXCEPTION 'دفعة غياب غير صالحة'; END IF;
  -- Lock in consistent order so concurrent imports for the same students serialize.
  PERFORM s.id FROM public.students s WHERE s.school_id=school AND s.id IN (SELECT (r->>'student_id')::uuid FROM jsonb_array_elements(_rows) r) ORDER BY s.id FOR UPDATE;
  FOR item IN SELECT value FROM jsonb_array_elements(_rows) LOOP
    sid := (item->>'student_id')::uuid;
    SELECT s.class_id INTO cid FROM public.students s JOIN public.classes c ON c.id=s.class_id WHERE s.id=sid AND s.school_id=school AND c.school_id=school AND s.status='active';
    IF cid IS NULL THEN RAISE EXCEPTION 'طالب غير متاح في المدرسة'; END IF;
    IF EXISTS(SELECT 1 FROM public.attendance WHERE student_id=sid AND attendance_date=_date) THEN
      result := result || jsonb_build_array(jsonb_build_object('student_id',sid,'status','duplicate','records',0)); CONTINUE;
    END IF;
    count_rows := 0;
    IF _mode='period' THEN
      SELECT array_agg(DISTINCT v::integer ORDER BY v::integer) INTO nums FROM jsonb_array_elements_text(item->'periods') v;
      IF nums IS NULL OR EXISTS(SELECT 1 FROM unnest(nums) p WHERE p<1 OR p>7) THEN RAISE EXCEPTION 'حصص الغياب غير صالحة'; END IF;
    ELSE nums := ARRAY[0]; END IF;
    FOREACH n IN ARRAY nums LOOP
      INSERT INTO public.attendance(student_id,class_id,attendance_date,status,absence_type,period_number,reason,recorded_by,deduction_points)
      VALUES(sid,cid,_date,CASE WHEN (item->>'excused')::boolean THEN 'excused'::public.attendance_status ELSE 'absent'::public.attendance_status END,_mode,CASE WHEN _mode='period' THEN n ELSE NULL END,'مستورد من منصة مدرستي',actor,0);
      count_rows := count_rows+1;
    END LOOP;
    result := result || jsonb_build_array(jsonb_build_object('student_id',sid,'status','imported','records',count_rows));
  END LOOP;
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.import_madrasati_absence(date,text,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.import_madrasati_absence(date,text,jsonb) TO authenticated;