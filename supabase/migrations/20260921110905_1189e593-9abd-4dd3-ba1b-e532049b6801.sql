CREATE POLICY "student_badges_update_own" ON public.student_badges
FOR UPDATE TO authenticated
USING (awarded_by = auth.uid() AND is_automatic = false AND status = 'active')
WITH CHECK (awarded_by = auth.uid() AND is_automatic = false AND status = 'active');