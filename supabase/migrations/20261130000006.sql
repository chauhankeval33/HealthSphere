-- HealthSphere baseline: fresh Supabase projects only.
BEGIN;
SET LOCAL search_path = public, extensions, pg_catalog;
CREATE OR REPLACE FUNCTION public.commit_healthsphere_document_index(p_patient_id uuid, p_document_id uuid, p_attempt integer, p_chunks jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
    v_owner_id UUID;
    v_document public.healthsphere_documents%ROWTYPE;
    v_expected_chunks INTEGER;
    v_inserted_chunks INTEGER;
    v_completed_at TIMESTAMPTZ;
BEGIN
    -- 1. Verify authenticated user.
    v_owner_id := auth.uid();

    IF v_owner_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required'
            USING ERRCODE = '42501';
    END IF;

    -- 2. Verify ownership and lock the document row.
    SELECT *
    INTO v_document
    FROM public.healthsphere_documents
    WHERE id = p_document_id
      AND patient_id = p_patient_id
      AND owner_id = v_owner_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Document not found'
            USING ERRCODE = 'P0002';
    END IF;

    -- 3. Reject outdated or inactive indexing attempts.
    IF p_attempt IS NULL
       OR p_attempt < 1
       OR v_document.indexing_attempts
          IS DISTINCT FROM p_attempt
       OR v_document.indexing_started_at IS NULL
       OR v_document.processing_status
          IS DISTINCT FROM 'processing'
    THEN
        RAISE EXCEPTION
            'Invalid or outdated indexing attempt'
            USING ERRCODE = '55000';
    END IF;

    -- 4. Validate the incoming chunk collection.
    IF p_chunks IS NULL
       OR jsonb_typeof(p_chunks) <> 'array'
    THEN
        RAISE EXCEPTION
            'Chunks must be a JSON array'
            USING ERRCODE = '22023';
    END IF;

    v_expected_chunks := jsonb_array_length(p_chunks);

    IF v_expected_chunks = 0 THEN
        RAISE EXCEPTION
            'At least one chunk is required'
            USING ERRCODE = '22023';
    END IF;

    -- 5. Validate individual chunk fields.
    IF EXISTS (
        SELECT 1
        FROM jsonb_array_elements(p_chunks) AS c(item)
        WHERE jsonb_typeof(c.item)
                  IS DISTINCT FROM 'object'
           OR jsonb_typeof(c.item -> 'chunk_index')
                  IS DISTINCT FROM 'number'
           OR (c.item ->> 'chunk_index')
                  !~ '^[0-9]+$'
           OR jsonb_typeof(c.item -> 'content')
                  IS DISTINCT FROM 'string'
           OR btrim(c.item ->> 'content') = ''
           OR jsonb_typeof(c.item -> 'embedding')
                  IS DISTINCT FROM 'array'
           OR CASE
                WHEN jsonb_typeof(c.item -> 'embedding')
                     = 'array'
                THEN jsonb_array_length(
                    c.item -> 'embedding'
                ) <> 768
                ELSE TRUE
              END
           OR (
                c.item ? 'metadata'
                AND jsonb_typeof(c.item -> 'metadata')
                    IS DISTINCT FROM 'object'
              )
    ) THEN
        RAISE EXCEPTION
            'Invalid chunk content or embedding'
            USING ERRCODE = '22023';
    END IF;

    -- 6. Validate unique and continuous chunk indexes.
    IF EXISTS (
        SELECT 1
        FROM jsonb_array_elements(p_chunks) AS c(item)
        GROUP BY (c.item ->> 'chunk_index')::INTEGER
        HAVING COUNT(*) > 1
    ) OR EXISTS (
        SELECT 1
        FROM jsonb_array_elements(p_chunks) AS c(item)
        WHERE (c.item ->> 'chunk_index')::INTEGER
              >= v_expected_chunks
    ) THEN
        RAISE EXCEPTION
            'Invalid or duplicate chunk indexes'
            USING ERRCODE = '22023';
    END IF;

    -- 7. Remove previous document chunks.
    DELETE FROM public.healthsphere_document_chunks
    WHERE document_id = p_document_id
      AND patient_id = p_patient_id
      AND owner_id = v_owner_id;

    -- 8. Insert replacement chunks and embeddings.
    INSERT INTO public.healthsphere_document_chunks (
        owner_id,
        patient_id,
        document_id,
        chunk_index,
        content,
        embedding,
        metadata
    )
    SELECT
        v_owner_id,
        p_patient_id,
        p_document_id,
        (c.item ->> 'chunk_index')::INTEGER,
        c.item ->> 'content',
        (c.item ->> 'embedding')::extensions.vector(768),
        COALESCE(
            c.item -> 'metadata',
            '{}'::JSONB
        )
    FROM jsonb_array_elements(p_chunks) AS c(item);

    GET DIAGNOSTICS
        v_inserted_chunks = ROW_COUNT;

    IF v_inserted_chunks <> v_expected_chunks THEN
        RAISE EXCEPTION
            'Incomplete document chunk insertion';
    END IF;

    -- 9. Mark indexing as completed.
    v_completed_at := clock_timestamp();

    UPDATE public.healthsphere_documents
    SET
        processing_status = 'completed',
        indexed_at = v_completed_at,
        indexing_started_at = NULL,
        indexing_error = NULL
    WHERE id = p_document_id
      AND patient_id = p_patient_id
      AND owner_id = v_owner_id
      AND indexing_attempts = p_attempt;

    IF NOT FOUND THEN
        RAISE EXCEPTION
            'Unable to complete document indexing';
    END IF;

    -- 10. Return successful indexing information.
    RETURN jsonb_build_object(
        'message', 'Document indexed successfully',
        'document_id', p_document_id,
        'patient_id', p_patient_id,
        'file_name', v_document.file_name,
        'total_chunks', v_inserted_chunks,
        'embedding_dimensions', 768,
        'indexing_attempt', p_attempt,
        'indexed_at', v_completed_at,
        'status', 'indexed'
    );
END;
$function$;

REVOKE ALL ON FUNCTION public.commit_healthsphere_document_index(uuid, uuid, integer, jsonb) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.commit_healthsphere_document_index(uuid, uuid, integer, jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_healthsphere_document_readiness(p_patient_id uuid, p_document_id uuid DEFAULT NULL::uuid, p_timeout_seconds integer DEFAULT 900)
 RETURNS TABLE(id uuid, patient_id uuid, file_name text, mime_type text, file_size bigint, processing_status text, created_at timestamp with time zone, indexing_status text, indexed boolean, ready_for_chat boolean, can_retry boolean, total_chunks bigint, total_embeddings bigint, indexing_attempts integer, indexing_started_at timestamp with time zone, indexed_at timestamp with time zone, indexing_error text)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$

DECLARE
    v_owner_id UUID := auth.uid();

BEGIN

    IF v_owner_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required'
            USING ERRCODE = '42501';
    END IF;

    IF p_timeout_seconds IS NULL
       OR p_timeout_seconds <= 0 THEN

        RAISE EXCEPTION 'Invalid indexing timeout'
            USING ERRCODE = '22023';

    END IF;

    RETURN QUERY

    WITH document_stats AS (

        SELECT
            d.id,
            d.patient_id,
            d.file_name::TEXT,
            d.mime_type::TEXT,
            d.file_size::BIGINT,
            d.processing_status::TEXT,
            d.created_at,
            d.indexing_attempts,
            d.indexing_started_at,
            d.indexed_at,
            d.indexing_error,

            COUNT(c.id) AS chunk_count,

            COUNT(c.embedding) AS embedding_count,

            COUNT(DISTINCT c.chunk_index)
                AS unique_indexes,

            MIN(c.chunk_index) AS first_index,

            MAX(c.chunk_index) AS last_index,

            MIN(
                extensions.vector_dims(c.embedding)
            ) AS min_dimensions,

            MAX(
                extensions.vector_dims(c.embedding)
            ) AS max_dimensions,

            COUNT(c.id) FILTER (
                WHERE btrim(c.content) = ''
            ) AS empty_chunks

        FROM public.healthsphere_documents d

        LEFT JOIN public.healthsphere_document_chunks c
            ON c.document_id = d.id
            AND c.patient_id = d.patient_id
            AND c.owner_id = d.owner_id

        WHERE d.patient_id = p_patient_id
          AND d.owner_id = v_owner_id
          AND (
              p_document_id IS NULL
              OR d.id = p_document_id
          )

        GROUP BY d.id

    ),

    classified AS (

        SELECT
            s.*,

            CASE

                WHEN s.indexing_started_at IS NOT NULL
                     AND EXTRACT(
                         EPOCH FROM (
                             statement_timestamp()
                             - s.indexing_started_at
                         )
                     ) >= p_timeout_seconds

                    THEN 'recovery_required'

                WHEN s.indexing_started_at IS NOT NULL

                    THEN 'indexing'

                WHEN s.processing_status = 'failed'

                    THEN 'failed'

                WHEN s.processing_status = 'completed'
                     AND s.indexing_error IS NULL
                     AND s.chunk_count > 0
                     AND s.chunk_count = s.embedding_count
                     AND s.chunk_count = s.unique_indexes
                     AND s.first_index = 0
                     AND s.last_index = s.chunk_count - 1
                     AND s.min_dimensions = 768
                     AND s.max_dimensions = 768
                     AND s.empty_chunks = 0

                    THEN 'indexed'

                WHEN s.processing_status = 'pending'

                    THEN 'pending'

                WHEN s.processing_status = 'processing'

                    THEN 'recovery_required'

                ELSE 'not_indexed'

            END AS calculated_status

        FROM document_stats s

    )

    SELECT
        r.id,
        r.patient_id,
        r.file_name,
        r.mime_type,
        r.file_size,
        r.processing_status,
        r.created_at,

        r.calculated_status,

        r.calculated_status = 'indexed',

        r.calculated_status = 'indexed',

        r.calculated_status IN (
            'pending',
            'failed',
            'recovery_required',
            'not_indexed'
        ),

        r.chunk_count,
        r.embedding_count,
        r.indexing_attempts,
        r.indexing_started_at,
        r.indexed_at,

        CASE
            WHEN r.indexing_error IS NOT NULL
                THEN 'Document indexing failed. Please retry.'
            ELSE NULL
        END

    FROM classified r

    ORDER BY r.created_at DESC, r.id;

END;

$function$;

REVOKE ALL ON FUNCTION public.get_healthsphere_document_readiness(uuid, uuid, integer) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.get_healthsphere_document_readiness(uuid, uuid, integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.match_healthsphere_chunks(query_embedding vector, match_patient_id uuid, match_count integer DEFAULT 5)
 RETURNS TABLE(id uuid, document_id uuid, content text, similarity double precision)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$

    WITH ready_documents AS MATERIALIZED (
        SELECT readiness.id
        FROM public.get_healthsphere_document_readiness(
            match_patient_id,
            NULL::uuid,
            900
        ) AS readiness
        WHERE readiness.ready_for_chat = TRUE
    )

    SELECT
        chunks.id,
        chunks.document_id,
        chunks.content,

        1 - (
            chunks.embedding OPERATOR(extensions.<=>)
            query_embedding
        ) AS similarity

    FROM public.healthsphere_document_chunks AS chunks

    INNER JOIN ready_documents AS ready
        ON ready.id = chunks.document_id

    WHERE
        chunks.owner_id = auth.uid()
        AND chunks.patient_id = match_patient_id
        AND chunks.embedding IS NOT NULL

    ORDER BY
        chunks.embedding OPERATOR(extensions.<=>)
        query_embedding

    LIMIT LEAST(GREATEST(match_count, 1), 20);

$function$;

REVOKE ALL ON FUNCTION public.match_healthsphere_chunks(extensions.vector, uuid, integer) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.match_healthsphere_chunks(extensions.vector, uuid, integer) TO authenticated;
COMMIT;
