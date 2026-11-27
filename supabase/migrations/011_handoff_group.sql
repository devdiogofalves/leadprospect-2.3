-- Grupo de WhatsApp que recebe notificações de handoff para humano.
ALTER TABLE public.dispatch_settings
  ADD COLUMN IF NOT EXISTS handoff_group_jid text;
COMMENT ON COLUMN public.dispatch_settings.handoff_group_jid IS
  'JID do grupo WhatsApp (ex: 120363...@g.us) que recebe o alerta de handoff automático.';
