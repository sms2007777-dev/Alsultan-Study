CREATE POLICY "school branding authenticated read"
ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'school-branding');

CREATE POLICY "school branding main admin insert"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'school-branding' AND public.has_role(auth.uid(), 'main_admin'));

CREATE POLICY "school branding main admin update"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'school-branding' AND public.has_role(auth.uid(), 'main_admin'))
WITH CHECK (bucket_id = 'school-branding' AND public.has_role(auth.uid(), 'main_admin'));

CREATE POLICY "school branding main admin delete"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'school-branding' AND public.has_role(auth.uid(), 'main_admin'));