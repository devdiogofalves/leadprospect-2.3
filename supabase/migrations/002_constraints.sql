-- ============================================================================
-- LeadsProspect v2.0 — 002: constraints únicas (necessárias para upsert/onConflict)
-- ============================================================================

-- Configurações por usuário
ALTER TABLE public.automation_settings        ADD CONSTRAINT IF NOT EXISTS automation_settings_user_id_key UNIQUE (user_id);
ALTER TABLE public.dispatch_settings          ADD CONSTRAINT IF NOT EXISTS dispatch_settings_user_id_key UNIQUE (user_id);
ALTER TABLE public.qualification_settings     ADD CONSTRAINT IF NOT EXISTS qualification_settings_user_id_key UNIQUE (user_id);
ALTER TABLE public.prospecting_profiles       ADD CONSTRAINT IF NOT EXISTS prospecting_profiles_user_id_key UNIQUE (user_id);
ALTER TABLE public.mavi_briefing              ADD CONSTRAINT IF NOT EXISTS mavi_briefing_user_id_key UNIQUE (user_id);
ALTER TABLE public.social_brand_profile       ADD CONSTRAINT IF NOT EXISTS social_brand_profile_user_id_key UNIQUE (user_id);
ALTER TABLE public.user_integrations          ADD CONSTRAINT IF NOT EXISTS user_integrations_user_id_key UNIQUE (user_id);
ALTER TABLE public.company_branding           ADD CONSTRAINT IF NOT EXISTS company_branding_user_id_key UNIQUE (user_id);
ALTER TABLE public.google_calendar_tokens     ADD CONSTRAINT IF NOT EXISTS google_calendar_tokens_user_id_key UNIQUE (user_id);
ALTER TABLE public.client_subscriptions       ADD CONSTRAINT IF NOT EXISTS client_subscriptions_user_id_key UNIQUE (user_id);
ALTER TABLE public.user_menu_permissions      ADD CONSTRAINT IF NOT EXISTS user_menu_permissions_user_id_key UNIQUE (user_id);

-- Chaves de API por provedor
ALTER TABLE public.user_api_keys              ADD CONSTRAINT IF NOT EXISTS user_api_keys_user_provider_key UNIQUE (user_id, provider);

-- Organização de leads
ALTER TABLE public.lead_tag_assignments       ADD CONSTRAINT IF NOT EXISTS lead_tag_assignments_key UNIQUE (tag_id, source, source_id);
ALTER TABLE public.lead_folder_items          ADD CONSTRAINT IF NOT EXISTS lead_folder_items_key UNIQUE (folder_id, source, source_id);
ALTER TABLE public.lead_pipeline_status       ADD CONSTRAINT IF NOT EXISTS lead_pipeline_status_source_key UNIQUE (source, source_id);

-- Senha temporária (usada no "enviar boas-vindas")
ALTER TABLE public.client_subscriptions       ADD COLUMN IF NOT EXISTS temp_password text;

NOTIFY pgrst, 'reload schema';

-- Confirmação de WhatsApp
ALTER TABLE public.empresas_enriquecidas ADD COLUMN IF NOT EXISTS whatsapp_ok boolean;
ALTER TABLE public.empresas_enriquecidas ADD COLUMN IF NOT EXISTS whatsapp_checked_at timestamptz;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS whatsapp_ok boolean;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS whatsapp_checked_at timestamptz;

-- Chaves únicas para upsert em empresas_enriquecidas
CREATE UNIQUE INDEX IF NOT EXISTS ee_user_cnpj_key ON public.empresas_enriquecidas (user_id, cnpj);
