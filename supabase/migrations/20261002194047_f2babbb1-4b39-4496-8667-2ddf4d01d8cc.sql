CREATE TABLE public.sso_oauth_clients (
  redirect_uri text PRIMARY KEY,
  provider text NOT NULL DEFAULT 'sultan',
  client_id text NOT NULL,
  client_secret text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.sso_oauth_clients TO service_role;
ALTER TABLE public.sso_oauth_clients ENABLE ROW LEVEL SECURITY;