CREATE OR REPLACE FUNCTION public.public_positive_stars()
 RETURNS json
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH cfg AS (
    SELECT coalesce((SELECT deduct_violations_from_points FROM motivation_settings LIMIT 1), true) AS deduct_on
  ),
  pos AS (
    SELECT student_id, sum(points)::int AS points
    FROM positive_behaviors WHERE is_cancelled = false GROUP BY student_id
  ),
  bdge AS (
    SELECT student_id, sum(points_granted)::int AS points
    FROM student_badges WHERE status <> 'revoked' GROUP BY student_id
  ),
  viol AS (
    SELECT v.student_id, sum(coalesce(v.deduction_points, 0))::int AS points
    FROM behavior_violations v, cfg
    WHERE v.is_cancelled = false AND cfg.deduct_on GROUP BY v.student_id
  ),
  period_abs AS (
    SELECT student_id, sum(greatest(deduction, 1))::int AS points FROM (
      SELECT a.student_id, max(coalesce(a.deduction_points, 0)) AS deduction
      FROM attendance a, cfg
      WHERE a.is_cancelled = false AND a.status <> 'present'
        AND coalesce(a.absence_type, 'full_day') = 'period' AND cfg.deduct_on
      GROUP BY a.student_id, a.attendance_date, a.period_number
    ) q GROUP BY student_id
  ),
  pts AS (
    SELECT s.id AS student_id,
           coalesce(p.points, 0) AS behavior_points,
           coalesce(b.points, 0) AS badge_points,
           coalesce(p.points, 0) + coalesce(b.points, 0)
             - coalesce(v.points, 0) - coalesce(pa.points, 0) AS points
    FROM students s
    LEFT JOIN pos p ON p.student_id = s.id
    LEFT JOIN bdge b ON b.student_id = s.id
    LEFT JOIN viol v ON v.student_id = s.id
    LEFT JOIN period_abs pa ON pa.student_id = s.id
    WHERE coalesce(p.points, 0) + coalesce(b.points, 0) > 0
  ),
  ranked AS (
    SELECT
      split_part(s.full_name, ' ', 1) AS first_name,
      nullif(split_part(s.full_name, ' ', 2), '') AS second_name,
      g.name AS grade_name, c.name AS class_name, c.id AS class_id,
      t.behavior_points, t.badge_points, t.points
    FROM students s
    JOIN pts t ON t.student_id = s.id AND t.points > 0
    LEFT JOIN classes c ON c.id = s.class_id
    LEFT JOIN grades g ON g.id = c.grade_id
    WHERE s.status = 'active'
  ),
  disciplined AS (
    SELECT
      split_part(s.full_name, ' ', 1) AS first_name,
      nullif(split_part(s.full_name, ' ', 2), '') AS second_name,
      g.name AS grade_name, c.name AS class_name
    FROM students s
    LEFT JOIN classes c ON c.id = s.class_id
    LEFT JOIN grades g ON g.id = c.grade_id
    LEFT JOIN LATERAL (
      SELECT w.starts_on FROM school_weeks w
      JOIN schools sc ON sc.id = s.school_id
      WHERE w.school_id = s.school_id
        AND w.week_number = coalesce(sc.discipline_start_week, 4)
      ORDER BY w.starts_on LIMIT 1
    ) cutoff ON true
    WHERE s.status = 'active'
      AND NOT EXISTS (
        SELECT 1 FROM attendance a
        WHERE a.student_id = s.id AND a.is_cancelled = false AND a.status <> 'present'
          AND a.attendance_date >= coalesce(cutoff.starts_on, date '1900-01-01')
      )
      AND NOT EXISTS (
        SELECT 1 FROM behavior_violations v
        WHERE v.student_id = s.id AND v.is_cancelled = false
          AND v.occurred_at::date >= coalesce(cutoff.starts_on, date '1900-01-01')
      )
  )
  SELECT json_build_object(
    'students', coalesce((
      SELECT json_agg(row_to_json(t)) FROM (
        SELECT first_name, second_name, grade_name, class_name,
               behavior_points, badge_points, points,
               rank() OVER (ORDER BY points DESC) AS rank
        FROM ranked ORDER BY points DESC, first_name, second_name LIMIT 30
      ) t
    ), '[]'::json),
    'classes', coalesce((
      SELECT json_agg(row_to_json(t)) FROM (
        SELECT grade_name, class_name, sum(points)::int AS points,
               rank() OVER (ORDER BY sum(points) DESC) AS rank
        FROM ranked GROUP BY class_id, class_name, grade_name
        ORDER BY sum(points) DESC LIMIT 15
      ) t
    ), '[]'::json),
    'discipline', coalesce((
      SELECT json_agg(row_to_json(t)) FROM (
        SELECT first_name, second_name, grade_name, class_name
        FROM disciplined ORDER BY grade_name, class_name, first_name, second_name
      ) t
    ), '[]'::json),
    'generated_at', now()
  );
$function$;