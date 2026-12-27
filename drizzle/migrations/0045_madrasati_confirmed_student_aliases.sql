CREATE TABLE public.madrasati_student_aliases (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
 student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
 source_name text NOT NULL CHECK (length(source_name) BETWEEN 1 AND 300),
 source_classroom text NOT NULL CHECK (length(source_classroom) BETWEEN 1 AND 150),
 UNIQUE(school_id,source_name,source_classroom)
);
CREATE INDEX madrasati_student_aliases_student_idx ON public.madrasati_student_aliases(student_id);
GRANT SELECT ON public.madrasati_student_aliases TO authenticated;
GRANT ALL ON public.madrasati_student_aliases TO service_role;
ALTER TABLE public.madrasati_student_aliases ENABLE ROW LEVEL SECURITY;
CREATE POLICY "School management reads confirmed aliases" ON public.madrasati_student_aliases FOR SELECT TO authenticated USING (school_id=public.nafes_staff_school() AND public.is_management(auth.uid()) AND EXISTS (SELECT 1 FROM public.students s WHERE s.id=student_id AND s.school_id=madrasati_student_aliases.school_id));
INSERT INTO public.madrasati_student_aliases(school_id,student_id,source_name,source_classroom) VALUES
('88169152-45aa-4316-9bea-3e446d3e8374','1508f6bb-0b83-4ed2-bf35-07fdf9427b5e','RAED RASHIDULLAH FADAL AHMED TAJ MLOUK','الصف الرابع الابتدائي - الرابع أ'),
('88169152-45aa-4316-9bea-3e446d3e8374','f73ac576-7e6d-4f9b-9564-40d5d866acb8','MOAAZ AEOUB ZAHEAD HOUSEAN LAL MOUHAMMEAD','الصف الخامس الابتدائي - الخامس أ'),
('88169152-45aa-4316-9bea-3e446d3e8374','02a12602-25c8-484d-b682-2e33a7ca7588','MAHER ABU ALQASIM - ABU ALKHAYR','الصف الخامس الابتدائي - الخامس ب'),
('88169152-45aa-4316-9bea-3e446d3e8374','2e95ebe3-3f19-438f-b0b5-1bc72a2c1150','RAAD ABU ALQASIM - ABU ALKHAYR','الصف الخامس الابتدائي - الخامس ب'),
('88169152-45aa-4316-9bea-3e446d3e8374','200599da-4d4b-4932-b1e8-9ba0e64d4048','MUHANNAD AEOUB ZAHEAD HOUSEAN LAL MOUHAMMEAD','الصف الخامس الابتدائي - الخامس ج'),
('88169152-45aa-4316-9bea-3e446d3e8374','ddaec95f-c38e-4c2a-9896-daab88a46daa','MOHAMMAD - - ESMAEL','الصف الخامس الابتدائي - الخامس ج'),
('88169152-45aa-4316-9bea-3e446d3e8374','4a39c65e-3e96-4faf-b70f-10b61b87ccad','عبدالرحمن حسين صالح صغير','الصف الرابع الابتدائي - الرابع أ');