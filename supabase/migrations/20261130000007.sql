BEGIN;
REVOKE TRUNCATE ON public.healthsphere_ai_analyses, public.healthsphere_chat_messages, public.healthsphere_document_chunks, public.healthsphere_documents, public.healthsphere_patients, public.healthsphere_visit_notes FROM PUBLIC, anon, authenticated, service_role;
ALTER TABLE public.healthsphere_documents ADD CONSTRAINT hs_documents_identity_unique UNIQUE(id,patient_id,owner_id);
CREATE TABLE public.healthsphere_observation_extractions (
 document_id uuid PRIMARY KEY, patient_id uuid NOT NULL, owner_id uuid NOT NULL,
 status text NOT NULL CHECK(status IN ('completed','identity_conflict','review_required')),
 completed_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(document_id,patient_id,owner_id) REFERENCES public.healthsphere_documents(id,patient_id,owner_id) ON DELETE CASCADE
);
CREATE TABLE public.healthsphere_medical_observations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid NOT NULL, patient_id uuid NOT NULL, document_id uuid NOT NULL,
 metric_code text NOT NULL, metric_name text NOT NULL, category text NOT NULL,
 value numeric NOT NULL CHECK(value NOT IN ('NaN'::numeric,'Infinity'::numeric,'-Infinity'::numeric)),
 unit text NOT NULL CHECK(btrim(unit) <> ''), observation_date date NOT NULL,
 source_page integer NOT NULL CHECK(source_page >= 1), source_text text NOT NULL CHECK(length(source_text) BETWEEN 1 AND 2000),
 review_status text NOT NULL DEFAULT 'ai_extracted' CHECK(review_status IN ('ai_extracted','verified','rejected')),
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(document_id,patient_id,owner_id) REFERENCES public.healthsphere_documents(id,patient_id,owner_id) ON DELETE CASCADE,
 UNIQUE(document_id,metric_code,observation_date,value,unit)
);
CREATE INDEX hs_obs_trend ON public.healthsphere_medical_observations(owner_id,patient_id,metric_code,observation_date);
CREATE INDEX hs_obs_doc ON public.healthsphere_medical_observations(document_id);
CREATE INDEX hs_extract_patient ON public.healthsphere_observation_extractions(owner_id,patient_id);
ALTER TABLE public.healthsphere_medical_observations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.healthsphere_observation_extractions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.healthsphere_medical_observations, public.healthsphere_observation_extractions FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON public.healthsphere_medical_observations, public.healthsphere_observation_extractions TO authenticated;
CREATE POLICY hs_obs_read ON public.healthsphere_medical_observations FOR SELECT TO authenticated USING(owner_id=auth.uid());
CREATE POLICY hs_extract_read ON public.healthsphere_observation_extractions FOR SELECT TO authenticated USING(owner_id=auth.uid());
-- Caller-supplied data is unverified; RPC is not a trusted clinical attestation.
CREATE FUNCTION public.commit_healthsphere_observations(p_patient_id uuid,p_document_id uuid,p_status text,p_rows jsonb) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE n integer; u uuid := auth.uid();
BEGIN
 IF u IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
 PERFORM 1 FROM public.healthsphere_documents WHERE id=p_document_id AND patient_id=p_patient_id AND owner_id=u FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Document not found'; END IF;
 IF p_status IS NULL OR p_status NOT IN ('completed','identity_conflict','review_required') OR jsonb_typeof(p_rows) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid extraction'; END IF;
 n := jsonb_array_length(p_rows);
 IF n>200 OR (p_status='completed' AND n=0) OR (p_status<>'completed' AND n<>0) THEN RAISE EXCEPTION 'Invalid row count'; END IF;
 DELETE FROM public.healthsphere_medical_observations WHERE document_id=p_document_id AND owner_id=u AND patient_id=p_patient_id;
 INSERT INTO public.healthsphere_medical_observations(owner_id,patient_id,document_id,metric_code,metric_name,category,value,unit,observation_date,source_page,source_text)
 SELECT u,p_patient_id,p_document_id,r.metric_code,r.metric_name,r.category,r.value,r.unit,r.observation_date,r.source_page,r.source_text FROM jsonb_to_recordset(p_rows) AS r(metric_code text,metric_name text,category text,value numeric,unit text,observation_date date,source_page integer,source_text text);
 INSERT INTO public.healthsphere_observation_extractions(document_id,patient_id,owner_id,status) VALUES(p_document_id,p_patient_id,u,p_status) ON CONFLICT(document_id) DO UPDATE SET status=excluded.status,completed_at=now();
 RETURN n;
END; $$;
REVOKE ALL ON FUNCTION public.commit_healthsphere_observations(uuid,uuid,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.commit_healthsphere_observations(uuid,uuid,text,jsonb) TO authenticated;
COMMIT;
