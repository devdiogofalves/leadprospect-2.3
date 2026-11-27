-- ============================================================================
-- LeadsProspect v2.0 — 001: helper de admin + RLS multi-tenant
-- Isola os dados por usuário (cada cliente só vê os próprios leads/disparos).
-- ============================================================================

-- Helper: verifica se o usuário logado é admin (não consulta user_roles
-- dentro de política — evita recursão infinita).
CREATE OR REPLACE FUNCTION public.is_admin() RETURNS boolean
LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public AS $fn$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles r
    WHERE r.user_id = auth.uid() AND r.role = 'admin'::app_role
  );
$fn$;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

-- RLS por user_id em todas as tabelas de inquilino.
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT c.oid, c.relname
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r','p')
      AND EXISTS (
        SELECT 1 FROM pg_attribute a
        WHERE a.attrelid = c.oid AND a.attname = 'user_id' AND NOT a.attisdropped
      )
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', r.relname);

    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'rls_self_'||r.relname, r.relname);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL TO authenticated ' ||
      'USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid())',
      'rls_self_'||r.relname, r.relname);

    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'rls_admin_'||r.relname, r.relname);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL TO authenticated ' ||
      'USING (public.is_admin()) WITH CHECK (public.is_admin())',
      'rls_admin_'||r.relname, r.relname);
  END LOOP;
END $$;

-- user_roles é controle de acesso: sem RLS (evita recursão).
ALTER TABLE public.user_roles DISABLE ROW LEVEL SECURITY;
