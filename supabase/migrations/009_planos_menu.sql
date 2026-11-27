-- Menus/recursos liberados por plano (gravados na assinatura e lidos pelo painel)
ALTER TABLE public.client_subscriptions ADD COLUMN IF NOT EXISTS menu_features jsonb;

-- Seed: garante que contas existentes recebam o menu do próprio plano
CREATE OR REPLACE FUNCTION public.menus_do_plano(p_plan text) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $fn$
  SELECT CASE lower(coalesce(p_plan,'free'))
    WHEN 'mensal' THEN '["comece_aqui","dashboard","google_maps","grupos_whatsapp","consulta_cnpj","dadosbooster","meus_leads","leads_enriquecidos","follow_ups","inbox_unificado","treinar_ia","prompt_preview","pipeline_crm","whatsapp","metricas","saude_sistema","apis","identidade_empresa","disparo_booster","disparo_humanizado","linkedin_buscar","linkedin_dm","disparo_email","google_calendar"]'::jsonb
    WHEN 'semestral' THEN '["comece_aqui","dashboard","google_maps","grupos_whatsapp","consulta_cnpj","dadosbooster","meus_leads","leads_enriquecidos","follow_ups","inbox_unificado","treinar_ia","prompt_preview","pipeline_crm","whatsapp","metricas","saude_sistema","apis","identidade_empresa","disparo_booster","disparo_humanizado","linkedin_buscar","linkedin_dm","disparo_email","google_calendar","instagram","instagram_dm","telegram","prospeccao_automatica","postagem","canais"]'::jsonb
    WHEN 'anual' THEN '["comece_aqui","dashboard","google_maps","grupos_whatsapp","consulta_cnpj","dadosbooster","meus_leads","leads_enriquecidos","follow_ups","inbox_unificado","treinar_ia","prompt_preview","pipeline_crm","whatsapp","metricas","saude_sistema","apis","identidade_empresa","disparo_booster","disparo_humanizado","linkedin_buscar","linkedin_dm","disparo_email","google_calendar","instagram","instagram_dm","telegram","prospeccao_automatica","postagem","canais"]'::jsonb
    WHEN 'whitelabel' THEN '["comece_aqui","dashboard","google_maps","grupos_whatsapp","consulta_cnpj","dadosbooster","meus_leads","leads_enriquecidos","follow_ups","inbox_unificado","treinar_ia","prompt_preview","pipeline_crm","whatsapp","metricas","saude_sistema","apis","identidade_empresa","disparo_booster","disparo_humanizado","linkedin_buscar","linkedin_dm","disparo_email","google_calendar","instagram","instagram_dm","telegram","prospeccao_automatica","postagem","canais"]'::jsonb
    ELSE '["comece_aqui","dashboard","google_maps","grupos_whatsapp","consulta_cnpj","dadosbooster","meus_leads","leads_enriquecidos","follow_ups","inbox_unificado","treinar_ia","prompt_preview","pipeline_crm","whatsapp","metricas","saude_sistema","apis","identidade_empresa"]'::jsonb
  END;
$fn$;

UPDATE public.client_subscriptions s
SET menu_features = public.menus_do_plano(s.plan)
WHERE s.menu_features IS NULL;
