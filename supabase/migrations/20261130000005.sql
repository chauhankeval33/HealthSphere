-- HealthSphere baseline: fresh Supabase projects only.
BEGIN;
SET LOCAL search_path = public, extensions, pg_catalog;
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types) VALUES ('healthsphere-reports', 'healthsphere-reports', false, NULL, NULL);
CREATE POLICY "HealthSphere users can view own reports" ON storage.objects AS PERMISSIVE FOR SELECT TO authenticated USING (((bucket_id = 'healthsphere-reports'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));
CREATE POLICY "HealthSphere users can upload own reports" ON storage.objects AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (((bucket_id = 'healthsphere-reports'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));
CREATE POLICY "HealthSphere users can update own reports" ON storage.objects AS PERMISSIVE FOR UPDATE TO authenticated USING (((bucket_id = 'healthsphere-reports'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text))) WITH CHECK (((bucket_id = 'healthsphere-reports'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));
CREATE POLICY "HealthSphere users can delete own reports" ON storage.objects AS PERMISSIVE FOR DELETE TO authenticated USING (((bucket_id = 'healthsphere-reports'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));
COMMIT;
