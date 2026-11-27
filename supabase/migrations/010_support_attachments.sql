-- Bucket privado para anexos do suporte
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('support-attachments','support-attachments', false, 52428800, NULL)
ON CONFLICT (id) DO NOTHING;

-- Cliente envia/lê apenas arquivos da própria pasta (user_id/...)
DROP POLICY IF EXISTS support_own_insert ON storage.objects;
CREATE POLICY support_own_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id='support-attachments' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS support_own_select ON storage.objects;
CREATE POLICY support_own_select ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id='support-attachments' AND (storage.foldername(name))[1] = auth.uid()::text);

-- Admin vê tudo
DROP POLICY IF EXISTS support_admin_all ON storage.objects;
CREATE POLICY support_admin_all ON storage.objects FOR ALL TO authenticated
  USING (bucket_id='support-attachments' AND public.is_admin())
  WITH CHECK (bucket_id='support-attachments' AND public.is_admin());

-- Realtime exige PRIMARY KEY para entregar INSERT/UPDATE/DELETE
ALTER TABLE public.support_messages ADD PRIMARY KEY IF NOT EXISTS (id);
ALTER TABLE public.support_messages REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.support_messages;
