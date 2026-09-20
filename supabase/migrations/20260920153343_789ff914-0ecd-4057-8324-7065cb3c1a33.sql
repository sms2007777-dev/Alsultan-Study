create or replace function public.public_positive_stars()
returns json
language sql
stable
security definer
set search_path = public
as $$
  with pts as (
    select student_id, sum(points)::int as points
    from positive_behaviors
    where is_cancelled = false
    group by student_id
  ),
  ranked as (
    select
      split_part(s.full_name, ' ', 1) as first_name,
      nullif(split_part(s.full_name, ' ', 2), '') as second_name,
      g.name as grade_name,
      c.name as class_name,
      c.id as class_id,
      p.points
    from students s
    join pts p on p.student_id = s.id and p.points > 0
    left join classes c on c.id = s.class_id
    left join grades g on g.id = c.grade_id
    where s.status = 'active'
  )
  select json_build_object(
    'students', coalesce((
      select json_agg(row_to_json(t)) from (
        select first_name, second_name, grade_name, class_name, points,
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
    'generated_at', now()
  );
$$;
revoke all on function public.public_positive_stars() from public;
grant execute on function public.public_positive_stars() to anon;
grant execute on function public.public_positive_stars() to authenticated;