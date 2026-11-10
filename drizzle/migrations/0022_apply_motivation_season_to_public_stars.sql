DO $migration$
DECLARE definition text;
BEGIN
 SELECT pg_get_functiondef('public.public_positive_stars()'::regprocedure) INTO definition;
 IF position('FROM positive_behaviors WHERE is_cancelled = false GROUP BY student_id' IN definition) = 0 THEN RAISE EXCEPTION 'Unexpected public stars function definition'; END IF;
 definition := replace(definition,
 'FROM positive_behaviors WHERE is_cancelled = false GROUP BY student_id',
 'FROM positive_behaviors p WHERE p.is_cancelled = false AND p.occurred_on >= coalesce((SELECT m.season_starts_on FROM motivation_settings m JOIN students s ON s.school_id=m.school_id WHERE s.id=p.student_id LIMIT 1), date ''1900-01-01'') GROUP BY student_id');
 definition := replace(definition,
 'FROM student_badges WHERE status <> ''revoked'' GROUP BY student_id',
 'FROM student_badges b WHERE b.status <> ''revoked'' AND (b.awarded_at AT TIME ZONE ''Asia/Riyadh'')::date >= coalesce((SELECT m.season_starts_on FROM motivation_settings m JOIN students s ON s.school_id=m.school_id WHERE s.id=b.student_id LIMIT 1), date ''1900-01-01'') GROUP BY student_id');
 definition := replace(definition,
 'SELECT student_id, sum(score)::int AS points
    FROM exam_scores GROUP BY student_id',
 'SELECT es.student_id, sum(es.points)::int AS points
    FROM exam_scores es JOIN exams e ON e.id=es.exam_id WHERE e.exam_date >= coalesce((SELECT m.season_starts_on FROM motivation_settings m JOIN students s ON s.school_id=m.school_id WHERE s.id=es.student_id LIMIT 1), date ''1900-01-01'') GROUP BY es.student_id');
 definition := replace(definition,
 'WHERE v.is_cancelled = false AND cfg.deduct_on',
 'WHERE v.is_cancelled = false AND cfg.deduct_on
      AND (v.occurred_at AT TIME ZONE ''Asia/Riyadh'')::date >= coalesce((SELECT m.season_starts_on FROM motivation_settings m WHERE m.school_id=s.school_id LIMIT 1), date ''1900-01-01'')');
 definition := replace(definition,
 'AND coalesce(a.absence_type, ''full_day'') = ''period'' AND cfg.deduct_on',
 'AND coalesce(a.absence_type, ''full_day'') = ''period'' AND cfg.deduct_on
        AND a.attendance_date >= coalesce((SELECT m.season_starts_on FROM motivation_settings m WHERE m.school_id=s.school_id LIMIT 1), date ''1900-01-01'')');
 EXECUTE definition;
END;
$migration$;