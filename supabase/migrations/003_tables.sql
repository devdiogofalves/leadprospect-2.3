-- ============================================================================
-- LeadsProspect v2.0 — 003: tabelas novas
-- ============================================================================

-- Google OAuth (configurado em /admin)
CREATE TABLE IF NOT EXISTS public.google_oauth_config (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id text NOT NULL DEFAULT '',
  client_secret text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.google_oauth_config ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS goc_admin_all ON public.google_oauth_config;
CREATE POLICY goc_admin_all ON public.google_oauth_config FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- SMTP (configurado em /admin -> E-mail)
CREATE TABLE IF NOT EXISTS public.smtp_config (
  id integer PRIMARY KEY DEFAULT 1,
  host text NOT NULL DEFAULT '',
  port integer NOT NULL DEFAULT 587,
  username text NOT NULL DEFAULT '',
  password text NOT NULL DEFAULT '',
  sender_name text NOT NULL DEFAULT 'LeadsProspect',
  from_email text NOT NULL DEFAULT '',
  admin_email text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);
ALTER TABLE public.smtp_config ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS smtp_admin_all ON public.smtp_config;
CREATE POLICY smtp_admin_all ON public.smtp_config FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());
INSERT INTO public.smtp_config (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- Permissões de menu por usuário (quais itens do menu cada cliente vê)
CREATE TABLE IF NOT EXISTS public.user_menu_permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  menu_key text NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, menu_key)
);
ALTER TABLE public.user_menu_permissions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS umps_self_select ON public.user_menu_permissions;
DROP POLICY IF EXISTS umps_admin_all ON public.user_menu_permissions;
CREATE POLICY umps_self_select ON public.user_menu_permissions FOR SELECT TO authenticated
  USING (user_id = auth.uid());
CREATE POLICY umps_admin_all ON public.user_menu_permissions FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Isolamento por usuário nas tabelas novas
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
           WHERE n.nspname='public' AND c.relname IN ('google_oauth_config','smtp_config','user_menu_permissions')
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', r.relname);
  END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';
