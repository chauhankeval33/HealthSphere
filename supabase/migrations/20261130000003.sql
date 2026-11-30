-- HealthSphere baseline: fresh Supabase projects only.
BEGIN;
SET LOCAL search_path = public, extensions, pg_catalog;
CREATE INDEX idx_hs_ai_analyses_owner ON public.healthsphere_ai_analyses USING btree (owner_id);
CREATE INDEX idx_hs_ai_analyses_patient ON public.healthsphere_ai_analyses USING btree (patient_id);
CREATE INDEX idx_hs_ai_analyses_document ON public.healthsphere_ai_analyses USING btree (document_id);
CREATE INDEX idx_hs_chat_owner_patient ON public.healthsphere_chat_messages USING btree (owner_id, patient_id);
CREATE INDEX idx_hs_chat_conversation ON public.healthsphere_chat_messages USING btree (conversation_id, created_at);
CREATE INDEX idx_hs_chunks_embedding ON public.healthsphere_document_chunks USING hnsw (embedding vector_cosine_ops);
CREATE INDEX idx_hs_chunks_owner ON public.healthsphere_document_chunks USING btree (owner_id);
CREATE INDEX idx_hs_chunks_patient ON public.healthsphere_document_chunks USING btree (patient_id);
CREATE INDEX idx_hs_chunks_document ON public.healthsphere_document_chunks USING btree (document_id);
CREATE INDEX idx_hs_documents_owner ON public.healthsphere_documents USING btree (owner_id);
CREATE INDEX idx_hs_documents_patient ON public.healthsphere_documents USING btree (patient_id);
CREATE INDEX idx_hs_patients_owner ON public.healthsphere_patients USING btree (owner_id);
CREATE INDEX idx_visit_notes_patient_id ON public.healthsphere_visit_notes USING btree (patient_id);
CREATE INDEX idx_visit_notes_owner_id ON public.healthsphere_visit_notes USING btree (owner_id);
CREATE INDEX idx_visit_notes_visit_date ON public.healthsphere_visit_notes USING btree (visit_date DESC);
COMMIT;
