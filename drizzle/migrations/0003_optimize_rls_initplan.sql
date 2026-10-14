-- تسريع سياسات الصلاحيات: حساب هوية المستخدم ودوره مرة واحدة لكل استعلام بدل كل صف
DO $$
DECLARE
  r record;
  q text;
  c text;
  stmt text;
BEGIN
  FOR r IN SELECT schemaname, tablename, policyname, cmd, qual, with_check FROM pg_policies WHERE schemaname = 'public' LOOP
    q := r.qual; c := r.with_check;
    IF q IS NOT NULL THEN
      q := replace(q, 'auth.uid()', '(SELECT auth.uid())');
      q := regexp_replace(q, '((public\.)?(is_school_staff|is_management|can_manage_records))\(\(SELECT auth\.uid\(\)\)\)', '(SELECT \1((SELECT auth.uid())))', 'g');
      q := regexp_replace(q, '((public\.)?has_role)\(\(SELECT auth\.uid\(\)\), (''[a-z_]+''::(public\.)?app_role)\)', '(SELECT \1((SELECT auth.uid()), \3))', 'g');
    END IF;
    IF c IS NOT NULL THEN
      c := replace(c, 'auth.uid()', '(SELECT auth.uid())');
      c := regexp_replace(c, '((public\.)?(is_school_staff|is_management|can_manage_records))\(\(SELECT auth\.uid\(\)\)\)', '(SELECT \1((SELECT auth.uid())))', 'g');
      c := regexp_replace(c, '((public\.)?has_role)\(\(SELECT auth\.uid\(\)\), (''[a-z_]+''::(public\.)?app_role)\)', '(SELECT \1((SELECT auth.uid()), \3))', 'g');
    END IF;
    IF q IS NOT DISTINCT FROM r.qual AND c IS NOT DISTINCT FROM r.with_check THEN CONTINUE; END IF;
    stmt := format('ALTER POLICY %I ON %I.%I', r.policyname, r.schemaname, r.tablename);
    IF q IS NOT NULL THEN stmt := stmt || ' USING (' || q || ')'; END IF;
    IF c IS NOT NULL THEN stmt := stmt || ' WITH CHECK (' || c || ')'; END IF;
    EXECUTE stmt;
  END LOOP;
END $$;