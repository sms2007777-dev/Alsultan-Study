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
  exm AS (
    SELECT student_id, sum(score)::int AS points
    FROM exam_scores GROUP BY student_id
  ),
  viol AS (
    SELECT v.student_id, sum(coalesce(v.deduction_points, 0))::int AS points
    FROM behavior_violations v
    JOIN students s ON s.id = v.student_id
    CROSS JOIN cfg
    WHERE v.is_cancelled = false AND cfg.deduct_on
      AND NOT EXISTS (
        SELECT 1 FROM school_holidays h
        WHERE h.school_id = s.school_id AND h.holiday_date = v.occurred_at::date
      )
    GROUP BY v.student_id
  ),
  period_abs AS (
    SELECT student_id, sum(greatest(deduction, 1))::int AS points FROM (
      SELECT a.student_id, max(coalesce(a.deduction_points, 0)) AS deduction
      FROM attendance a
      JOIN students s ON s.id = a.student_id
      CROSS JOIN cfg
      WHERE a.is_cancelled = false AND a.status <> 'present'
        AND coalesce(a.absence_type, 'full_day') = 'period' AND cfg.deduct_on
        AND NOT EXISTS (
          SELECT 1 FROM school_holidays h
          WHERE h.school_id = s.school_id AND h.holiday_date = a.attendance_date
        )
      GROUP BY a.student_id, a.attendance_date, a.period_number
    ) q GROUP BY student_id
  ),
  pts AS (
    SELECT s.id AS student_id,
           coalesce(p.points, 0) AS behavior_points,
           coalesce(b.points, 0) AS badge_points,
           coalesce(e.points, 0) AS exam_points,
           coalesce(p.points, 0) + coalesce(b.points, 0) + coalesce(e.points, 0)
              - coalesce(v.points, 0) - coalesce(pa.points, 0) AS points
    FROM students s
    LEFT JOIN pos p ON p.student_id = s.id
    LEFT JOIN bdge b ON b.student_id = s.id
    LEFT JOIN exm e ON e.student_id = s.id
    LEFT JOIN viol v ON v.student_id = s.id
    LEFT JOIN period_abs pa ON pa.student_id = s.id
    WHERE s.status = 'active'
  ),
  all_ranked AS (
    SELECT
      s.id AS student_id,
      s.full_name,
      split_part(s.full_name, ' ', 1) AS first_name,
      nullif(split_part(s.full_name, ' ', 2), '') AS second_name,
      g.name AS grade_name, g.level_number AS grade_level, c.name AS class_name, c.id AS class_id,
      t.behavior_points, t.badge_points, t.exam_points, t.points,
      rank() OVER (ORDER BY t.points DESC) AS rank,
      count(*) OVER ()::int AS total_students
    FROM students s
    JOIN pts t ON t.student_id = s.id
    LEFT JOIN classes c ON c.id = s.class_id
    LEFT JOIN grades g ON g.id = c.grade_id
    WHERE s.status = 'active'
  ),
  primary_ranked AS (
    SELECT student_id, full_name, first_name, second_name, grade_name, grade_level, class_name,
           behavior_points, badge_points, exam_points, points,
           rank() OVER (ORDER BY points DESC) AS rank,
           count(*) OVER ()::int AS total_students
    FROM all_ranked
    WHERE grade_level BETWEEN 1 AND 3
  ),
  ranked AS (
    SELECT * FROM all_ranked WHERE points > 0
  ),
  base AS (
    SELECT s.id, s.school_id, s.full_name, c.name AS class_name, g.name AS grade_name,
           coalesce(cutoff.starts_on, date '1900-01-01') AS from_day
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
  ),
  school_days AS (
    SELECT count(DISTINCT a.attendance_date)::numeric AS days
    FROM attendance a
    JOIN students s ON s.id = a.student_id
    WHERE a.is_cancelled = false
      AND a.attendance_date >= (SELECT min(from_day) FROM base)
      AND NOT EXISTS (
        SELECT 1 FROM school_holidays h
        WHERE h.school_id = s.school_id AND h.holiday_date = a.attendance_date
      )
  ),
  disc AS (
    SELECT b.*,
      (SELECT count(DISTINCT a.attendance_date) FROM attendance a
         WHERE a.student_id = b.id AND a.is_cancelled = false
           AND a.status <> 'present'
           AND coalesce(a.absence_type, 'full_day') <> 'period'
           AND a.attendance_date >= b.from_day
           AND NOT EXISTS (SELECT 1 FROM school_holidays h WHERE h.school_id = b.school_id AND h.holiday_date = a.attendance_date))::int AS absent_days,
      (SELECT count(*) FROM (
         SELECT a.attendance_date, a.period_number FROM attendance a
         WHERE a.student_id = b.id AND a.is_cancelled = false
           AND a.status <> 'present'
           AND coalesce(a.absence_type, 'full_day') = 'period'
           AND a.attendance_date >= b.from_day
           AND NOT EXISTS (SELECT 1 FROM school_holidays h WHERE h.school_id = b.school_id AND h.holiday_date = a.attendance_date)
         GROUP BY a.attendance_date, a.period_number) pq)::int AS period_absences,
      (SELECT count(*) FROM lateness l
         WHERE l.student_id = b.id AND l.is_cancelled = false
           AND l.late_date >= b.from_day
           AND NOT EXISTS (SELECT 1 FROM school_holidays h WHERE h.school_id = b.school_id AND h.holiday_date = l.late_date))::int AS late_count,
      (SELECT count(*) FROM behavior_violations v
         WHERE v.student_id = b.id AND v.is_cancelled = false
           AND v.occurred_at::date >= b.from_day
           AND NOT EXISTS (SELECT 1 FROM school_holidays h WHERE h.school_id = b.school_id AND h.holiday_date = v.occurred_at::date))::int AS violation_count,
      (SELECT coalesce(sum(coalesce(v.deduction_points, 0)), 0) FROM behavior_violations v
         WHERE v.student_id = b.id AND v.is_cancelled = false
           AND v.occurred_at::date >= b.from_day
           AND NOT EXISTS (SELECT 1 FROM school_holidays h WHERE h.school_id = b.school_id AND h.holiday_date = v.occurred_at::date))::int AS violation_points
    FROM base b
  ),
  disciplined AS (
    SELECT
      split_part(full_name, ' ', 1) AS first_name,
      nullif(split_part(full_name, ' ', 2), '') AS second_name,
      grade_name, class_name, absent_days, period_absences, late_count, violation_count,
      greatest(0, round(
        50 * (1 - least(1, (absent_days + period_absences / 6.0 + late_count / 3.0)
          / greatest((SELECT days FROM school_days), 1)))
        + greatest(0, 50 - violation_points)
      ))::int AS score
    FROM disc
  )
  SELECT json_build_object(
    'students', coalesce((
      SELECT json_agg(row_to_json(t)) FROM (
        SELECT first_name, second_name, grade_name, class_name,
               behavior_points, badge_points, exam_points, points, rank
        FROM ranked ORDER BY points DESC, full_name LIMIT 30
      ) t
    ), '[]'::json),
    'all_students', coalesce((
      SELECT json_agg(row_to_json(t)) FROM (
        SELECT student_id, full_name, first_name, second_name, grade_name, grade_level, class_name,
               behavior_points, badge_points, exam_points, points, rank, total_students
        FROM all_ranked ORDER BY points DESC, full_name
      ) t
    ), '[]'::json),
    'primary_students', coalesce((
      SELECT json_agg(row_to_json(t)) FROM (
        SELECT student_id, full_name, first_name, second_name, grade_name, grade_level, class_name,
               behavior_points, badge_points, exam_points, points, rank, total_students
        FROM primary_ranked ORDER BY points DESC, full_name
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
        SELECT first_name, second_name, grade_name, class_name,
               absent_days, period_absences, late_count, violation_count, score,
               rank() OVER (ORDER BY score DESC, violation_count, absent_days, period_absences) AS rank
        FROM disciplined
        ORDER BY score DESC, violation_count, absent_days, period_absences, first_name
        LIMIT 60
      ) t
    ), '[]'::json),
    'generated_at', now()
  );
$function$;

REVOKE ALL ON FUNCTION public.public_positive_stars() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_positive_stars() TO anon, authenticated;