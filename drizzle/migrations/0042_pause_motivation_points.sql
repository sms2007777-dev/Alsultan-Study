ALTER TABLE public.motivation_settings ADD COLUMN IF NOT EXISTS points_paused_at timestamptz;
COMMENT ON COLUMN public.motivation_settings.points_paused_at IS 'When set, records entered at or after this time do not count toward motivation points until resumed.';

DO $migration$
DECLARE definition text; pause_by_student text; pause_by_school text;
BEGIN
 SELECT pg_get_functiondef('public.public_positive_stars()'::regprocedure) INTO definition;
 pause_by_student := ', ''infinity''::timestamptz)';
 IF position('p.occurred_on >= coalesce((SELECT m.season_starts_on FROM motivation_settings m JOIN students s ON s.school_id=m.school_id WHERE s.id=p.student_id LIMIT 1), date ''1900-01-01'') GROUP BY student_id' IN definition) = 0
   OR position('(b.awarded_at AT TIME ZONE ''Asia/Riyadh'')::date >= coalesce((SELECT m.season_starts_on FROM motivation_settings m JOIN students s ON s.school_id=m.school_id WHERE s.id=b.student_id LIMIT 1), date ''1900-01-01'') GROUP BY student_id' IN definition) = 0
   OR position('WHERE s.id=es.student_id LIMIT 1), date ''1900-01-01'') GROUP BY es.student_id' IN definition) = 0
   OR position('(v.occurred_at AT TIME ZONE ''Asia/Riyadh'')::date >= coalesce((SELECT m.season_starts_on FROM motivation_settings m WHERE m.school_id=s.school_id LIMIT 1), date ''1900-01-01'')' IN definition) = 0
   OR position('a.attendance_date >= coalesce((SELECT m.season_starts_on FROM motivation_settings m WHERE m.school_id=s.school_id LIMIT 1), date ''1900-01-01'')' IN definition) = 0 THEN
   RAISE EXCEPTION 'Unexpected public stars function definition';
 END IF;
 definition := replace(definition,
  'p.occurred_on >= coalesce((SELECT m.season_starts_on FROM motivation_settings m JOIN students s ON s.school_id=m.school_id WHERE s.id=p.student_id LIMIT 1), date ''1900-01-01'') GROUP BY student_id',
  'p.occurred_on >= coalesce((SELECT m.season_starts_on FROM motivation_settings m JOIN students s ON s.school_id=m.school_id WHERE s.id=p.student_id LIMIT 1), date ''1900-01-01'') AND p.created_at < coalesce((SELECT m.points_paused_at FROM motivation_settings m JOIN students s ON s.school_id=m.school_id WHERE s.id=p.student_id LIMIT 1)' || pause_by_student || ' GROUP BY student_id');
 definition := replace(definition,
  '(b.awarded_at AT TIME ZONE ''Asia/Riyadh'')::date >= coalesce((SELECT m.season_starts_on FROM motivation_settings m JOIN students s ON s.school_id=m.school_id WHERE s.id=b.student_id LIMIT 1), date ''1900-01-01'') GROUP BY student_id',
  '(b.awarded_at AT TIME ZONE ''Asia/Riyadh'')::date >= coalesce((SELECT m.season_starts_on FROM motivation_settings m JOIN students s ON s.school_id=m.school_id WHERE s.id=b.student_id LIMIT 1), date ''1900-01-01'') AND b.created_at < coalesce((SELECT m.points_paused_at FROM motivation_settings m JOIN students s ON s.school_id=m.school_id WHERE s.id=b.student_id LIMIT 1)' || pause_by_student || ' GROUP BY student_id');
 definition := replace(definition,
  'WHERE s.id=es.student_id LIMIT 1), date ''1900-01-01'') GROUP BY es.student_id',
  'WHERE s.id=es.student_id LIMIT 1), date ''1900-01-01'') AND es.created_at < coalesce((SELECT m.points_paused_at FROM motivation_settings m JOIN students s ON s.school_id=m.school_id WHERE s.id=es.student_id LIMIT 1)' || pause_by_student || ' GROUP BY es.student_id');
 pause_by_school := ' AND %s < coalesce((SELECT m.points_paused_at FROM motivation_settings m WHERE m.school_id=s.school_id LIMIT 1), ''infinity''::timestamptz)';
 definition := replace(definition,
  '(v.occurred_at AT TIME ZONE ''Asia/Riyadh'')::date >= coalesce((SELECT m.season_starts_on FROM motivation_settings m WHERE m.school_id=s.school_id LIMIT 1), date ''1900-01-01'')',
  '(v.occurred_at AT TIME ZONE ''Asia/Riyadh'')::date >= coalesce((SELECT m.season_starts_on FROM motivation_settings m WHERE m.school_id=s.school_id LIMIT 1), date ''1900-01-01'')' || format(pause_by_school, 'v.created_at'));
 definition := replace(definition,
  'a.attendance_date >= coalesce((SELECT m.season_starts_on FROM motivation_settings m WHERE m.school_id=s.school_id LIMIT 1), date ''1900-01-01'')',
  'a.attendance_date >= coalesce((SELECT m.season_starts_on FROM motivation_settings m WHERE m.school_id=s.school_id LIMIT 1), date ''1900-01-01'')' || format(pause_by_school, 'a.recorded_at'));
 EXECUTE definition;
END;
$migration$;