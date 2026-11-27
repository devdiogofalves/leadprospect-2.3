-- 2.3: cadastro público e chatbot de ajuda (dados auxiliares)
-- As edge functions cadastro-publico e ajuda-chat são stateless; esta migration
-- garante que as tabelas usadas pelo cadastro existam com os defaults corretos.
ALTER TABLE public.dispatch_settings ADD COLUMN IF NOT EXISTS handoff_group_jid text;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS email_enviado boolean DEFAULT false;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS data_envio_email timestamptz;
UPDATE public.smtp_config SET port=465 WHERE id=1 AND port<>465;
