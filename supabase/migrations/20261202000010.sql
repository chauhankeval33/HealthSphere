BEGIN;
CREATE OR REPLACE FUNCTION public.get_healthsphere_dashboard(p_months integer DEFAULT 6)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = '' AS $$
DECLARE
 v_owner uuid := auth.uid();
 v_month date;
 v_result jsonb;
BEGIN
 IF v_owner IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;
 IF p_months IS NULL OR p_months NOT BETWEEN 1 AND 24 THEN RAISE EXCEPTION 'Invalid month range' USING ERRCODE = '22023'; END IF;
 v_month := date_trunc('month', now() AT TIME ZONE 'UTC')::date;
 WITH patients AS (
 SELECT id, full_name, created_at FROM public.healthsphere_patients WHERE owner_id = v_owner
 ), documents AS (
 SELECT d.id,d.patient_id,d.file_name,d.created_at,d.processing_status FROM public.healthsphere_documents d JOIN patients p ON p.id=d.patient_id WHERE d.owner_id=v_owner
 ), observations AS (
 SELECT o.metric_code,o.metric_name,o.review_status,o.category FROM public.healthsphere_medical_observations o JOIN documents d ON d.id=o.document_id AND d.patient_id=o.patient_id WHERE o.owner_id=v_owner AND o.review_status <> 'rejected'
 ), extractions AS (
 SELECT d.id,COALESCE(e.status,'not_started') AS status FROM documents d LEFT JOIN public.healthsphere_observation_extractions e ON e.document_id=d.id AND e.patient_id=d.patient_id AND e.owner_id=v_owner
 ), visits AS (
 SELECT n.id,n.patient_id,n.title,n.visit_date,n.created_at FROM public.healthsphere_visit_notes n JOIN patients p ON p.id=n.patient_id WHERE n.owner_id=v_owner
 ), months AS (
 SELECT gs::date AS month FROM generate_series(v_month-make_interval(months=>p_months-1),v_month::timestamp,interval '1 month') gs
 ), upload_counts AS (
 SELECT date_trunc('month',created_at AT TIME ZONE 'UTC')::date AS month,COUNT(*) AS total FROM documents GROUP BY 1
 ), patient_counts AS (
 SELECT date_trunc('month',created_at AT TIME ZONE 'UTC')::date AS month,COUNT(*) AS total FROM patients GROUP BY 1
 ), visit_counts AS (
 SELECT date_trunc('month',visit_date::timestamp)::date AS month,COUNT(*) AS total FROM visits GROUP BY 1
 ), monthly_activity AS (
 SELECT to_char(m.month,'YYYY-MM') AS month,COALESCE(u.total,0) AS reports,COALESCE(p.total,0) AS patients,COALESCE(v.total,0) AS visits FROM months m LEFT JOIN upload_counts u USING(month) LEFT JOIN patient_counts p USING(month) LEFT JOIN visit_counts v USING(month)
 ), metric_counts AS (
 SELECT metric_code,MIN(metric_name) AS metric_name,COUNT(*) AS total FROM observations GROUP BY metric_code
 ), extraction_counts AS (
 SELECT status,COUNT(*) AS total FROM extractions GROUP BY status
 ), indexing_counts AS (
 SELECT processing_status AS status,COUNT(*) AS total FROM documents GROUP BY processing_status
 ), activity_events AS (
 SELECT d.id AS event_id,d.patient_id,p.full_name AS patient_name,'document_uploaded'::text AS event_type,d.file_name AS title,d.created_at AS event_at FROM documents d JOIN patients p ON p.id=d.patient_id
 UNION ALL
 SELECT v.id,v.patient_id,p.full_name,'visit_note_created'::text,v.title::text,v.created_at FROM visits v JOIN patients p ON p.id=v.patient_id
 ), recent_activity AS (
 SELECT * FROM activity_events ORDER BY event_at DESC,event_type,event_id LIMIT 10
 )
 SELECT jsonb_build_object(
 'generated_at',now(),'timezone','UTC','months',p_months,
 'kpis',jsonb_build_object(
 'total_patients',(SELECT COUNT(*) FROM patients),
 'total_documents',(SELECT COUNT(*) FROM documents),
 'total_observations',(SELECT COUNT(*) FROM observations),
 'total_visit_notes',(SELECT COUNT(*) FROM visits),
 'unverified_observations',(SELECT COUNT(*) FROM observations WHERE review_status='ai_extracted'),
 'reports_requiring_review',(SELECT COUNT(*) FROM extractions WHERE status IN ('review_required','identity_conflict')),
 'completed_extractions',(SELECT COUNT(*) FROM extractions WHERE status='completed'),
 'not_started_extractions',(SELECT COUNT(*) FROM extractions WHERE status='not_started')),
 'monthly_activity',COALESCE((SELECT jsonb_agg(to_jsonb(a) ORDER BY a.month) FROM monthly_activity a),'[]'::jsonb),
 'measurement_types',COALESCE((SELECT jsonb_agg(to_jsonb(m) ORDER BY m.total DESC,m.metric_code) FROM metric_counts m),'[]'::jsonb),
 'extraction_statuses',COALESCE((SELECT jsonb_object_agg(status,total) FROM extraction_counts),'{}'::jsonb),
 'indexing_statuses',COALESCE((SELECT jsonb_object_agg(status,total) FROM indexing_counts),'{}'::jsonb),
 'recent_activity',COALESCE((SELECT jsonb_agg(to_jsonb(a) ORDER BY a.event_at DESC,a.event_type,a.event_id) FROM recent_activity a),'[]'::jsonb)
 ) INTO v_result;
 RETURN v_result;
END;
$$;
REVOKE ALL ON FUNCTION public.get_healthsphere_dashboard(integer) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.get_healthsphere_dashboard(integer) TO authenticated;
COMMIT;
