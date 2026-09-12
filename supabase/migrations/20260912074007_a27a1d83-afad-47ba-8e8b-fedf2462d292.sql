CREATE TABLE public.auth_attempts (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email text NOT NULL,
  action text NOT NULL,
  success boolean NOT NULL DEFAULT false,
  reason text,
  user_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.auth_attempts TO authenticated;
GRANT ALL ON public.auth_attempts TO service_role;
ALTER TABLE public.auth_attempts ENABLE ROW LEVEL SECURITY;
CREATE POLICY auth_attempts_admin_read ON public.auth_attempts FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'main_admin') OR public.has_role(auth.uid(),'principal'));
CREATE INDEX auth_attempts_email_created_idx ON public.auth_attempts(lower(email), created_at DESC);