CREATE TYPE public.app_role AS ENUM ('main_admin','principal','vice_principal','counselor','teacher','administrative_staff','student');
CREATE TYPE public.attendance_status AS ENUM ('present','absent','excused');
CREATE TYPE public.severity_level AS ENUM ('low','medium','high','critical');
CREATE TYPE public.case_status AS ENUM ('new','referred','in_progress','awaiting_guardian','resolved','closed');
CREATE TYPE public.notification_channel AS ENUM ('in_app','sms','whatsapp');

CREATE OR REPLACE FUNCTION public.set_updated_at() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN NEW.updated_at=now(); RETURN NEW; END $$;

CREATE TABLE public.schools (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL DEFAULT 'مدرستي', logo_path text, phone text, address text, academic_year_label text NOT NULL DEFAULT '1448 هـ', timezone text NOT NULL DEFAULT 'Asia/Riyadh', created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT,INSERT,UPDATE,DELETE ON public.schools TO authenticated; GRANT ALL ON public.schools TO service_role; ALTER TABLE public.schools ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.profiles (id uuid PRIMARY KEY, school_id uuid REFERENCES public.schools(id) ON DELETE SET NULL, username text NOT NULL UNIQUE, full_name text NOT NULL, email text NOT NULL UNIQUE, phone text, avatar_path text, is_active boolean NOT NULL DEFAULT true, must_change_password boolean NOT NULL DEFAULT false, preferences jsonb NOT NULL DEFAULT '{}'::jsonb, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT,INSERT,UPDATE,DELETE ON public.profiles TO authenticated; GRANT ALL ON public.profiles TO service_role; ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.user_roles (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE, role public.app_role NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(user_id,role));
GRANT SELECT ON public.user_roles TO authenticated; GRANT ALL ON public.user_roles TO service_role; ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid,_role public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=_user_id AND role=_role) $$;
CREATE OR REPLACE FUNCTION public.is_management(_user_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=_user_id AND role IN ('main_admin','principal','vice_principal','counselor','administrative_staff')) $$;
CREATE OR REPLACE FUNCTION public.is_school_staff(_user_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=_user_id AND role IN ('main_admin','principal','vice_principal','counselor','teacher','administrative_staff')) $$;
GRANT EXECUTE ON FUNCTION public.has_role(uuid,public.app_role), public.is_management(uuid), public.is_school_staff(uuid) TO authenticated;

CREATE TABLE public.academic_years (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE, label text NOT NULL, starts_on date NOT NULL, ends_on date NOT NULL, is_current boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(school_id,label));
GRANT SELECT,INSERT,UPDATE,DELETE ON public.academic_years TO authenticated; GRANT ALL ON public.academic_years TO service_role; ALTER TABLE public.academic_years ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.grades (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE, name text NOT NULL, level_number integer NOT NULL CHECK(level_number>0), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(school_id,level_number));
GRANT SELECT,INSERT,UPDATE,DELETE ON public.grades TO authenticated; GRANT ALL ON public.grades TO service_role; ALTER TABLE public.grades ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.classes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE, academic_year_id uuid NOT NULL REFERENCES public.academic_years(id) ON DELETE CASCADE, grade_id uuid NOT NULL REFERENCES public.grades(id) ON DELETE RESTRICT, name text NOT NULL, room text, capacity integer CHECK(capacity IS NULL OR capacity>0), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(academic_year_id,grade_id,name));
GRANT SELECT,INSERT,UPDATE,DELETE ON public.classes TO authenticated; GRANT ALL ON public.classes TO service_role; ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.staff_class_assignments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), staff_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE, class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE, is_homeroom boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(staff_id,class_id));
GRANT SELECT,INSERT,UPDATE,DELETE ON public.staff_class_assignments TO authenticated; GRANT ALL ON public.staff_class_assignments TO service_role; ALTER TABLE public.staff_class_assignments ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.students (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE, profile_id uuid UNIQUE REFERENCES public.profiles(id) ON DELETE SET NULL, student_number text NOT NULL, full_name text NOT NULL, class_id uuid REFERENCES public.classes(id) ON DELETE SET NULL, date_of_birth date, status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','inactive','graduated','transferred')), notes text, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(school_id,student_number));
GRANT SELECT,INSERT,UPDATE,DELETE ON public.students TO authenticated; GRANT ALL ON public.students TO service_role; ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.parents (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE, full_name text NOT NULL, phone text NOT NULL, email text, whatsapp_phone text, preferred_channel public.notification_channel NOT NULL DEFAULT 'whatsapp', verified_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT,INSERT,UPDATE,DELETE ON public.parents TO authenticated; GRANT ALL ON public.parents TO service_role; ALTER TABLE public.parents ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.student_parents (student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE, parent_id uuid NOT NULL REFERENCES public.parents(id) ON DELETE CASCADE, relationship text NOT NULL, is_primary boolean NOT NULL DEFAULT false, can_receive_messages boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(student_id,parent_id));
GRANT SELECT,INSERT,UPDATE,DELETE ON public.student_parents TO authenticated; GRANT ALL ON public.student_parents TO service_role; ALTER TABLE public.student_parents ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.attendance (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE, class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE, attendance_date date NOT NULL DEFAULT current_date, status public.attendance_status NOT NULL, reason text, recorded_by uuid NOT NULL REFERENCES public.profiles(id), recorded_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(student_id,attendance_date));
GRANT SELECT,INSERT,UPDATE,DELETE ON public.attendance TO authenticated; GRANT ALL ON public.attendance TO service_role; ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.lateness (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE, class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE, late_date date NOT NULL DEFAULT current_date, minutes_late integer NOT NULL CHECK(minutes_late>0 AND minutes_late<=600), reason text, excused boolean NOT NULL DEFAULT false, recorded_by uuid NOT NULL REFERENCES public.profiles(id), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT,INSERT,UPDATE,DELETE ON public.lateness TO authenticated; GRANT ALL ON public.lateness TO service_role; ALTER TABLE public.lateness ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.behavior_violations (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE, category text NOT NULL, description text NOT NULL, severity public.severity_level NOT NULL, occurred_at timestamptz NOT NULL DEFAULT now(), location text, status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','referred','resolved','dismissed')), reported_by uuid NOT NULL REFERENCES public.profiles(id), assigned_to uuid REFERENCES public.profiles(id), resolution text, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT,INSERT,UPDATE,DELETE ON public.behavior_violations TO authenticated; GRANT ALL ON public.behavior_violations TO service_role; ALTER TABLE public.behavior_violations ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.positive_behaviors (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE, category text NOT NULL, description text NOT NULL, points integer NOT NULL CHECK(points BETWEEN 1 AND 1000), awarded_by uuid NOT NULL REFERENCES public.profiles(id), awarded_at timestamptz NOT NULL DEFAULT now(), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT,INSERT,UPDATE,DELETE ON public.positive_behaviors TO authenticated; GRANT ALL ON public.positive_behaviors TO service_role; ALTER TABLE public.positive_behaviors ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.cases (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE, title text NOT NULL, description text NOT NULL, priority public.severity_level NOT NULL DEFAULT 'medium', status public.case_status NOT NULL DEFAULT 'new', referred_by uuid NOT NULL REFERENCES public.profiles(id), assigned_to uuid REFERENCES public.profiles(id), due_at timestamptz, resolved_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT,INSERT,UPDATE,DELETE ON public.cases TO authenticated; GRANT ALL ON public.cases TO service_role; ALTER TABLE public.cases ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.case_actions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), case_id uuid NOT NULL REFERENCES public.cases(id) ON DELETE CASCADE, actor_id uuid NOT NULL REFERENCES public.profiles(id), action_type text NOT NULL, from_status public.case_status, to_status public.case_status, notes text, created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT,INSERT,UPDATE,DELETE ON public.case_actions TO authenticated; GRANT ALL ON public.case_actions TO service_role; ALTER TABLE public.case_actions ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.notifications (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), recipient_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE, student_id uuid REFERENCES public.students(id) ON DELETE CASCADE, parent_id uuid REFERENCES public.parents(id) ON DELETE CASCADE, channel public.notification_channel NOT NULL, title text NOT NULL, body text NOT NULL, status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','sent','failed','read')), provider_message_id text, sent_by uuid REFERENCES public.profiles(id), sent_at timestamptz, read_at timestamptz, error_message text, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT,INSERT,UPDATE,DELETE ON public.notifications TO authenticated; GRANT ALL ON public.notifications TO service_role; ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.attachments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid NOT NULL REFERENCES public.profiles(id), student_id uuid REFERENCES public.students(id) ON DELETE CASCADE, case_id uuid REFERENCES public.cases(id) ON DELETE CASCADE, bucket text NOT NULL, storage_path text NOT NULL UNIQUE, file_name text NOT NULL, mime_type text NOT NULL, size_bytes bigint NOT NULL CHECK(size_bytes>0 AND size_bytes<=20971520), created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT,INSERT,UPDATE,DELETE ON public.attachments TO authenticated; GRANT ALL ON public.attachments TO service_role; ALTER TABLE public.attachments ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.communication_settings (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), school_id uuid NOT NULL UNIQUE REFERENCES public.schools(id) ON DELETE CASCADE, sms_provider text NOT NULL DEFAULT 'taqnyat' CHECK(sms_provider IN ('taqnyat','unifonic','twilio','none')), sms_enabled boolean NOT NULL DEFAULT false, whatsapp_enabled boolean NOT NULL DEFAULT true, sender_name text, otp_enabled boolean NOT NULL DEFAULT false, otp_expiry_minutes integer NOT NULL DEFAULT 5 CHECK(otp_expiry_minutes BETWEEN 1 AND 30), configured_by uuid REFERENCES public.profiles(id), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT,INSERT,UPDATE,DELETE ON public.communication_settings TO authenticated; GRANT ALL ON public.communication_settings TO service_role; ALTER TABLE public.communication_settings ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.audit_logs (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, school_id uuid REFERENCES public.schools(id) ON DELETE SET NULL, actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL, action text NOT NULL, entity_type text NOT NULL, entity_id text, details jsonb NOT NULL DEFAULT '{}'::jsonb, ip_address inet, user_agent text, created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.audit_logs TO authenticated; GRANT ALL ON public.audit_logs TO service_role; ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY profiles_read ON public.profiles FOR SELECT TO authenticated USING (id=auth.uid() OR public.is_school_staff(auth.uid()));
CREATE POLICY profiles_self_update ON public.profiles FOR UPDATE TO authenticated USING (id=auth.uid()) WITH CHECK (id=auth.uid());
CREATE POLICY profiles_admin_manage ON public.profiles FOR ALL TO authenticated USING (public.has_role(auth.uid(),'main_admin')) WITH CHECK (public.has_role(auth.uid(),'main_admin'));
CREATE POLICY roles_read_self_or_admin ON public.user_roles FOR SELECT TO authenticated USING (user_id=auth.uid() OR public.is_management(auth.uid()));
CREATE POLICY roles_admin_manage ON public.user_roles FOR ALL TO authenticated USING (public.has_role(auth.uid(),'main_admin')) WITH CHECK (public.has_role(auth.uid(),'main_admin'));
CREATE POLICY schools_read ON public.schools FOR SELECT TO authenticated USING (EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=auth.uid() AND p.school_id=schools.id));
CREATE POLICY schools_admin_update ON public.schools FOR UPDATE TO authenticated USING (public.has_role(auth.uid(),'main_admin')) WITH CHECK (public.has_role(auth.uid(),'main_admin'));

CREATE POLICY academic_years_read ON public.academic_years FOR SELECT TO authenticated USING (true); CREATE POLICY academic_years_manage ON public.academic_years FOR ALL TO authenticated USING (public.is_management(auth.uid())) WITH CHECK (public.is_management(auth.uid()));
CREATE POLICY grades_read ON public.grades FOR SELECT TO authenticated USING (true); CREATE POLICY grades_manage ON public.grades FOR ALL TO authenticated USING (public.is_management(auth.uid())) WITH CHECK (public.is_management(auth.uid()));
CREATE POLICY classes_read ON public.classes FOR SELECT TO authenticated USING (true); CREATE POLICY classes_manage ON public.classes FOR ALL TO authenticated USING (public.is_management(auth.uid())) WITH CHECK (public.is_management(auth.uid()));
CREATE POLICY assignments_read ON public.staff_class_assignments FOR SELECT TO authenticated USING (staff_id=auth.uid() OR public.is_management(auth.uid())); CREATE POLICY assignments_manage ON public.staff_class_assignments FOR ALL TO authenticated USING (public.is_management(auth.uid())) WITH CHECK (public.is_management(auth.uid()));

CREATE POLICY students_read ON public.students FOR SELECT TO authenticated USING (profile_id=auth.uid() OR public.is_school_staff(auth.uid()));
CREATE POLICY students_manage ON public.students FOR ALL TO authenticated USING (public.is_management(auth.uid())) WITH CHECK (public.is_management(auth.uid()));
CREATE POLICY parents_staff ON public.parents FOR ALL TO authenticated USING (public.is_school_staff(auth.uid())) WITH CHECK (public.is_school_staff(auth.uid()));
CREATE POLICY student_parents_staff ON public.student_parents FOR ALL TO authenticated USING (public.is_school_staff(auth.uid())) WITH CHECK (public.is_school_staff(auth.uid()));

CREATE POLICY attendance_read ON public.attendance FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid()) OR EXISTS(SELECT 1 FROM public.students s WHERE s.id=attendance.student_id AND s.profile_id=auth.uid()));
CREATE POLICY attendance_staff_write ON public.attendance FOR ALL TO authenticated USING (public.is_school_staff(auth.uid())) WITH CHECK (public.is_school_staff(auth.uid()));
CREATE POLICY lateness_read ON public.lateness FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid()) OR EXISTS(SELECT 1 FROM public.students s WHERE s.id=lateness.student_id AND s.profile_id=auth.uid()));
CREATE POLICY lateness_staff_write ON public.lateness FOR ALL TO authenticated USING (public.is_school_staff(auth.uid())) WITH CHECK (public.is_school_staff(auth.uid()));
CREATE POLICY violations_read ON public.behavior_violations FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid()) OR EXISTS(SELECT 1 FROM public.students s WHERE s.id=behavior_violations.student_id AND s.profile_id=auth.uid()));
CREATE POLICY violations_staff_write ON public.behavior_violations FOR ALL TO authenticated USING (public.is_school_staff(auth.uid())) WITH CHECK (public.is_school_staff(auth.uid()));
CREATE POLICY positive_read ON public.positive_behaviors FOR SELECT TO authenticated USING (public.is_school_staff(auth.uid()) OR EXISTS(SELECT 1 FROM public.students s WHERE s.id=positive_behaviors.student_id AND s.profile_id=auth.uid()));
CREATE POLICY positive_staff_write ON public.positive_behaviors FOR ALL TO authenticated USING (public.is_school_staff(auth.uid())) WITH CHECK (public.is_school_staff(auth.uid()));

CREATE POLICY cases_read ON public.cases FOR SELECT TO authenticated USING (public.is_management(auth.uid()) OR referred_by=auth.uid() OR assigned_to=auth.uid() OR EXISTS(SELECT 1 FROM public.students s WHERE s.id=cases.student_id AND s.profile_id=auth.uid()));
CREATE POLICY cases_staff_create ON public.cases FOR INSERT TO authenticated WITH CHECK (public.is_school_staff(auth.uid()) AND referred_by=auth.uid());
CREATE POLICY cases_manage ON public.cases FOR UPDATE TO authenticated USING (public.is_management(auth.uid()) OR assigned_to=auth.uid()) WITH CHECK (public.is_management(auth.uid()) OR assigned_to=auth.uid());
CREATE POLICY case_actions_read ON public.case_actions FOR SELECT TO authenticated USING (EXISTS(SELECT 1 FROM public.cases c WHERE c.id=case_actions.case_id AND (public.is_management(auth.uid()) OR c.referred_by=auth.uid() OR c.assigned_to=auth.uid())));
CREATE POLICY case_actions_create ON public.case_actions FOR INSERT TO authenticated WITH CHECK (actor_id=auth.uid() AND public.is_school_staff(auth.uid()));

CREATE POLICY notifications_read ON public.notifications FOR SELECT TO authenticated USING (recipient_id=auth.uid() OR public.is_management(auth.uid()));
CREATE POLICY notifications_staff_create ON public.notifications FOR INSERT TO authenticated WITH CHECK (public.is_school_staff(auth.uid()) AND (sent_by=auth.uid() OR sent_by IS NULL));
CREATE POLICY notifications_update ON public.notifications FOR UPDATE TO authenticated USING (recipient_id=auth.uid() OR public.is_management(auth.uid())) WITH CHECK (recipient_id=auth.uid() OR public.is_management(auth.uid()));
CREATE POLICY attachments_read ON public.attachments FOR SELECT TO authenticated USING (owner_id=auth.uid() OR public.is_school_staff(auth.uid()));
CREATE POLICY attachments_create ON public.attachments FOR INSERT TO authenticated WITH CHECK (owner_id=auth.uid());
CREATE POLICY attachments_delete ON public.attachments FOR DELETE TO authenticated USING (owner_id=auth.uid() OR public.is_management(auth.uid()));
CREATE POLICY communication_admin ON public.communication_settings FOR ALL TO authenticated USING (public.has_role(auth.uid(),'main_admin')) WITH CHECK (public.has_role(auth.uid(),'main_admin'));
CREATE POLICY audit_admin_read ON public.audit_logs FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'main_admin') OR public.has_role(auth.uid(),'principal'));

CREATE POLICY storage_profiles_read ON storage.objects FOR SELECT TO authenticated USING (bucket_id='profile-images');
CREATE POLICY storage_profiles_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id='profile-images' AND (storage.foldername(name))[1]=auth.uid()::text);
CREATE POLICY storage_profiles_update ON storage.objects FOR UPDATE TO authenticated USING (bucket_id='profile-images' AND (storage.foldername(name))[1]=auth.uid()::text);
CREATE POLICY storage_profiles_delete ON storage.objects FOR DELETE TO authenticated USING (bucket_id='profile-images' AND (storage.foldername(name))[1]=auth.uid()::text);
CREATE POLICY storage_attachments_read ON storage.objects FOR SELECT TO authenticated USING (bucket_id='school-attachments' AND public.is_school_staff(auth.uid()));
CREATE POLICY storage_attachments_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id='school-attachments' AND (storage.foldername(name))[1]=auth.uid()::text AND public.is_school_staff(auth.uid()));
CREATE POLICY storage_attachments_delete ON storage.objects FOR DELETE TO authenticated USING (bucket_id='school-attachments' AND ((storage.foldername(name))[1]=auth.uid()::text OR public.is_management(auth.uid())));

CREATE INDEX attendance_date_class_idx ON public.attendance(attendance_date,class_id); CREATE INDEX lateness_date_class_idx ON public.lateness(late_date,class_id); CREATE INDEX violations_student_status_idx ON public.behavior_violations(student_id,status); CREATE INDEX positive_student_date_idx ON public.positive_behaviors(student_id,awarded_at DESC); CREATE INDEX cases_status_assigned_idx ON public.cases(status,assigned_to); CREATE INDEX notifications_recipient_status_idx ON public.notifications(recipient_id,status); CREATE INDEX audit_created_idx ON public.audit_logs(created_at DESC); CREATE INDEX students_class_idx ON public.students(class_id);

DO $$ DECLARE t text; BEGIN FOREACH t IN ARRAY ARRAY['schools','profiles','academic_years','grades','classes','students','parents','attendance','lateness','behavior_violations','positive_behaviors','cases','notifications','communication_settings'] LOOP EXECUTE format('CREATE TRIGGER %I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at()',t,t); END LOOP; END $$;

WITH school AS (INSERT INTO public.schools(name,academic_year_label) VALUES ('مدرستي','1448 هـ') RETURNING id), year_row AS (INSERT INTO public.academic_years(school_id,label,starts_on,ends_on,is_current) SELECT id,'1448 هـ','2026-08-23','2027-06-24',true FROM school RETURNING school_id), grade_rows AS (INSERT INTO public.grades(school_id,name,level_number) SELECT school_id,x.name,x.level FROM year_row CROSS JOIN (VALUES ('الصف الأول',1),('الصف الثاني',2),('الصف الثالث',3),('الصف الرابع',4),('الصف الخامس',5),('الصف السادس',6)) AS x(name,level) RETURNING school_id) INSERT INTO public.communication_settings(school_id,sms_provider,sms_enabled,whatsapp_enabled) SELECT DISTINCT school_id,'taqnyat',false,true FROM grade_rows;

ALTER PUBLICATION supabase_realtime ADD TABLE public.attendance, public.lateness, public.behavior_violations, public.positive_behaviors, public.cases, public.case_actions, public.notifications;