BEGIN;
REVOKE ALL ON FUNCTION public.commit_healthsphere_observations(uuid,uuid,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.save_healthsphere_observations_server(p_owner_id uuid,p_patient_id uuid,p_document_id uuid,p_status text,p_rows jsonb,p_expected_name text,p_expected_dob date,p_storage_path text)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE n integer;
BEGIN
 IF p_owner_id IS NULL OR p_patient_id IS NULL OR p_document_id IS NULL THEN RAISE EXCEPTION 'Missing identity'; END IF;
 PERFORM 1 FROM public.healthsphere_patients WHERE id=p_patient_id AND owner_id=p_owner_id AND full_name=p_expected_name AND date_of_birth IS NOT DISTINCT FROM p_expected_dob FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Patient changed or not found'; END IF;
 PERFORM 1 FROM public.healthsphere_documents WHERE id=p_document_id AND patient_id=p_patient_id AND owner_id=p_owner_id AND storage_path=p_storage_path FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Document changed or not found'; END IF;
 IF p_status IS NULL OR p_status NOT IN ('completed','identity_conflict','review_required') OR jsonb_typeof(p_rows) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid extraction'; END IF;
 n := jsonb_array_length(p_rows);
 IF n>200 OR (p_status='completed' AND (n=0 OR p_expected_dob IS NULL)) OR (p_status<>'completed' AND n<>0) THEN RAISE EXCEPTION 'Invalid row count or identity'; END IF;
 DELETE FROM public.healthsphere_medical_observations WHERE document_id=p_document_id AND owner_id=p_owner_id AND patient_id=p_patient_id;
 INSERT INTO public.healthsphere_medical_observations(owner_id,patient_id,document_id,metric_code,metric_name,category,value,unit,observation_date,source_page,source_text)
 SELECT p_owner_id,p_patient_id,p_document_id,r.metric_code,r.metric_name,r.category,r.value,r.unit,r.observation_date,r.source_page,r.source_text FROM jsonb_to_recordset(p_rows) AS r(metric_code text,metric_name text,category text,value numeric,unit text,observation_date date,source_page integer,source_text text);
 INSERT INTO public.healthsphere_observation_extractions(document_id,patient_id,owner_id,status) VALUES(p_document_id,p_patient_id,p_owner_id,p_status) ON CONFLICT(document_id) DO UPDATE SET status=excluded.status,completed_at=now();
 RETURN n;
END; $$;
REVOKE ALL ON FUNCTION public.save_healthsphere_observations_server(uuid,uuid,uuid,text,jsonb,text,date,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.save_healthsphere_observations_server(uuid,uuid,uuid,text,jsonb,text,date,text) TO service_role;
COMMIT;
