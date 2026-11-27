-- Colunas de enriquecimento (Receita + WhatsApp)
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS whatsapp_ok boolean;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS whatsapp_checked_at timestamptz;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS atividade_principal text;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS nome_fantasia text;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS cnpj_busca_tentada_em timestamptz;

ALTER TABLE public.empresas_enriquecidas ADD COLUMN IF NOT EXISTS whatsapp_ok boolean;
ALTER TABLE public.empresas_enriquecidas ADD COLUMN IF NOT EXISTS whatsapp_checked_at timestamptz;
CREATE UNIQUE INDEX IF NOT EXISTS ee_user_cnpj_key ON public.empresas_enriquecidas (user_id, cnpj);
