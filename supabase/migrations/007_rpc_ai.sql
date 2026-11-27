-- ============================================================================
-- LeadsProspect v2.0 — 007: RPC de chaves de IA (própria ou admin compartilhada)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_ai_key_for_user(_user_id uuid, _provider text)
RETURNS text
LANGUAGE sql SECURITY DEFINER STABLE AS $fn$
  SELECT coalesce(
    (SELECT k.api_key FROM public.user_api_keys k
      WHERE k.user_id = _user_id AND k.provider = _provider AND k.api_key <> ''),
    (SELECT k.api_key
       FROM public.admin_shared_apis s
       JOIN public.user_api_keys k
         ON k.user_id = (SELECT r.user_id FROM public.user_roles r WHERE r.role = 'admin' ORDER BY r.user_id LIMIT 1)
        AND k.provider = s.provider
      WHERE s.client_id = _user_id AND s.enabled AND s.provider = _provider AND k.api_key <> ''
      LIMIT 1)
  );
$fn$;
GRANT EXECUTE ON FUNCTION public.get_ai_key_for_user(uuid,text) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
