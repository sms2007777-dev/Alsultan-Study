-- Read-only integration regression: each public total must respect the saved school season.
WITH actual AS (
  SELECT value AS row FROM json_array_elements(public.public_positive_stars()->'all_students')
), expected AS (
  SELECT s.id,
    COALESCE((SELECT SUM(p.points) FROM public.positive_behaviors p WHERE p.student_id=s.id AND NOT p.is_cancelled AND p.occurred_on>=COALESCE(m.season_starts_on,date '1900-01-01') AND p.created_at<COALESCE(m.points_paused_at,'infinity'::timestamptz)),0) AS behavior_points,
    COALESCE((SELECT SUM(b.points_granted) FROM public.student_badges b WHERE b.student_id=s.id AND b.status<>'revoked' AND (b.awarded_at AT TIME ZONE 'Asia/Riyadh')::date>=COALESCE(m.season_starts_on,date '1900-01-01') AND b.created_at<COALESCE(m.points_paused_at,'infinity'::timestamptz)),0) AS badge_points,
    COALESCE((SELECT SUM(es.points) FROM public.exam_scores es JOIN public.exams e ON e.id=es.exam_id WHERE es.student_id=s.id AND e.exam_date>=COALESCE(m.season_starts_on,date '1900-01-01') AND es.created_at<COALESCE(m.points_paused_at,'infinity'::timestamptz)),0) AS exam_points
  FROM public.students s LEFT JOIN public.motivation_settings m ON m.school_id=s.school_id WHERE s.status='active'
)
SELECT COUNT(*) FILTER (WHERE (a.row->>'behavior_points')::integer IS DISTINCT FROM e.behavior_points) AS behavior_mismatches,
 COUNT(*) FILTER (WHERE (a.row->>'badge_points')::integer IS DISTINCT FROM e.badge_points) AS badge_mismatches,
 COUNT(*) FILTER (WHERE (a.row->>'exam_points')::integer IS DISTINCT FROM e.exam_points) AS exam_mismatches,
 COUNT(*) AS checked_students
FROM expected e LEFT JOIN actual a ON (a.row->>'student_id')::uuid=e.id;