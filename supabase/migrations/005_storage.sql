-- Bucket de documentos da base de conhecimento + policies por pasta do usuário
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('knowledge-docs','knowledge-docs', false, 20971520, NULL)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS kd_insert ON storage.objects;
DROP POLICY IF EXISTS kd_select ON storage.objects;
DROP POLICY IF EXISTS kd_delete ON storage.objects;
CREATE POLICY kd_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'knowledge-docs' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY kd_select ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'knowledge-docs' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY kd_delete ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'knowledge-docs' AND (storage.foldername(name))[1] = auth.uid()::text);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.knowledge_documents TO authenticated;
