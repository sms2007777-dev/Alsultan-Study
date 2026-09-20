create or replace function public.public_positive_stars()
returns json
language sql
stable
security definer
set search_path = public
as $$
  with pos as (
    select student_id, sum(points)::int as points
    from positive_behaviors
    where is_cancelled = false
    group by student_id
  ),
  bdge as (
    select student_id, sum(points_granted)::int as points
    from student_badges
    where status <> 'revoked'
    group by student_id
  ),
  pts as (
    select coalesce(p.student_id, b.student_id) as student_id,
           coalesce(p.points, 0) as behavior_points,
           coalesce(b.points, 0) as badge_points,
           coalesce(p.points, 0) + coalesce(b.points, 0) as points
    from pos p
    full join bdge b on b.student_id = p.student_id
  ),
  ranked as (
    select
      split_part(s.full_name, ' ', 1) as first_name,
      nullif(split_part(s.full_name, ' ', 2), '') as second_name,
      g.name as grade_name,
      c.name as class_name,
      c.id as class_id,
      t.behavior_points,
      t.badge_points,
      t.points
    from students s
    join pts t on t.student_id = s.id and t.points > 0
    left join classes c on c.id = s.class_id
    left join grades g on g.id = c.grade_id
    where s.status = 'active'
  ),
  absentees as (
    select distinct student_id from attendance where is_cancelled = false and status <> 'present'
  ),
  violators as (
    select distinct student_id from behavior_violations where is_cancelled = false
  ),
  disciplined as (
    select
      split_part(s.full_name, ' ', 1) as first_name,
      nullif(split_part(s.full_name, ' ', 2), '') as second_name,
      g.name as grade_name,
      c.name as class_name
    from students s
    left join classes c on c.id = s.class_id
    left join grades g on g.id = c.grade_id
    where s.status = 'active'
      and not exists (select 1 from absentees a where a.student_id = s.id)
      and not exists (select 1 from violators v where v.student_id = s.id)
  )
  select json_build_object(
    'students', coalesce((
      select json_agg(row_to_json(t)) from (
        select first_name, second_name, grade_name, class_name,
               behavior_points, badge_points, points,
               rank() over (order by points desc) as rank
        from ranked order by points desc, first_name, second_name limit 30
      ) t
    ), '[]'::json),
    'classes', coalesce((
      select json_agg(row_to_json(t)) from (
        select grade_name, class_name, sum(points)::int as points,
               rank() over (order by sum(points) desc) as rank
        from ranked group by class_id, class_name, grade_name
        order by sum(points) desc limit 15
      ) t
    ), '[]'::json),
    'discipline', coalesce((
      select json_agg(row_to_json(t)) from (
        select first_name, second_name, grade_name, class_name
        from disciplined order by grade_name, class_name, first_name, second_name limit 60
      ) t
    ), '[]'::json),
    'generated_at', now()
  );
$$;
revoke all on function public.public_positive_stars() from public;
grant execute on function public.public_positive_stars() to anon;
grant execute on function public.public_positive_stars() to authenticated;