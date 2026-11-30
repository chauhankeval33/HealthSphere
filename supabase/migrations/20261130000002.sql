-- HealthSphere baseline: fresh Supabase projects only.
BEGIN;
SET LOCAL search_path = public, extensions, pg_catalog;
CREATE TABLE public.healthsphere_ai_analyses (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    owner_id uuid NOT NULL,
    patient_id uuid NOT NULL,
    document_id uuid NOT NULL,
    analysis_text text NOT NULL,
    model_name text NOT NULL,
    created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.healthsphere_chat_messages (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    owner_id uuid NOT NULL,
    patient_id uuid NOT NULL,
    conversation_id uuid DEFAULT gen_random_uuid() NOT NULL,
    role text NOT NULL,
    content text NOT NULL,
    sources jsonb DEFAULT '[]'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.healthsphere_document_chunks (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    owner_id uuid NOT NULL,
    patient_id uuid NOT NULL,
    document_id uuid NOT NULL,
    chunk_index integer NOT NULL,
    content text NOT NULL,
    embedding extensions.vector(768),
    metadata jsonb DEFAULT '{}'::jsonb,
    created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.healthsphere_documents (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    owner_id uuid NOT NULL,
    patient_id uuid NOT NULL,
    file_name text NOT NULL,
    storage_path text NOT NULL,
    mime_type text,
    file_size bigint,
    processing_status text DEFAULT 'pending'::text,
    created_at timestamp with time zone DEFAULT now(),
    indexing_started_at timestamp with time zone,
    indexed_at timestamp with time zone,
    indexing_error text,
    indexing_attempts integer DEFAULT 0 NOT NULL
);

CREATE TABLE public.healthsphere_patients (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    owner_id uuid NOT NULL,
    full_name text NOT NULL,
    date_of_birth date,
    gender text,
    phone text,
    email text,
    blood_group text,
    allergies text[] DEFAULT '{}'::text[],
    medical_conditions text[] DEFAULT '{}'::text[],
    notes text,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    address text,
    emergency_contact_name text,
    emergency_contact_phone text,
    primary_physician text,
    medications text[] DEFAULT '{}'::text[]
);

CREATE TABLE public.healthsphere_visit_notes (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    patient_id uuid NOT NULL,
    owner_id uuid NOT NULL,
    title character varying(200) NOT NULL,
    visit_date date DEFAULT CURRENT_DATE NOT NULL,
    doctor character varying(150),
    body text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE public.healthsphere_ai_analyses ADD CONSTRAINT healthsphere_ai_analyses_pkey PRIMARY KEY (id);

ALTER TABLE public.healthsphere_chat_messages ADD CONSTRAINT healthsphere_chat_messages_pkey PRIMARY KEY (id);

ALTER TABLE public.healthsphere_chat_messages ADD CONSTRAINT healthsphere_chat_messages_role_check CHECK ((role = ANY (ARRAY['user'::text, 'assistant'::text])));

ALTER TABLE public.healthsphere_document_chunks ADD CONSTRAINT healthsphere_document_chunks_pkey PRIMARY KEY (id);

ALTER TABLE public.healthsphere_document_chunks ADD CONSTRAINT unique_document_chunk UNIQUE (document_id, chunk_index);

ALTER TABLE public.healthsphere_documents ADD CONSTRAINT healthsphere_documents_pkey PRIMARY KEY (id);

ALTER TABLE public.healthsphere_documents ADD CONSTRAINT healthsphere_documents_storage_path_key UNIQUE (storage_path);

ALTER TABLE public.healthsphere_documents ADD CONSTRAINT valid_file_size CHECK (((file_size IS NULL) OR (file_size > 0)));

ALTER TABLE public.healthsphere_documents ADD CONSTRAINT valid_processing_status CHECK ((processing_status = ANY (ARRAY['pending'::text, 'processing'::text, 'completed'::text, 'failed'::text])));

ALTER TABLE public.healthsphere_patients ADD CONSTRAINT healthsphere_patients_pkey PRIMARY KEY (id);

ALTER TABLE public.healthsphere_patients ADD CONSTRAINT unique_patient_owner UNIQUE (id, owner_id);

ALTER TABLE public.healthsphere_visit_notes ADD CONSTRAINT healthsphere_visit_notes_pkey PRIMARY KEY (id);

ALTER TABLE public.healthsphere_ai_analyses ADD CONSTRAINT healthsphere_ai_analyses_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE public.healthsphere_ai_analyses ADD CONSTRAINT healthsphere_ai_analyses_document_id_fkey FOREIGN KEY (document_id) REFERENCES healthsphere_documents(id) ON DELETE CASCADE;

ALTER TABLE public.healthsphere_ai_analyses ADD CONSTRAINT healthsphere_ai_analyses_patient_id_fkey FOREIGN KEY (patient_id) REFERENCES healthsphere_patients(id) ON DELETE CASCADE;

ALTER TABLE public.healthsphere_chat_messages ADD CONSTRAINT healthsphere_chat_messages_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE public.healthsphere_chat_messages ADD CONSTRAINT fk_chat_patient_owner FOREIGN KEY (patient_id, owner_id) REFERENCES healthsphere_patients(id, owner_id) ON DELETE CASCADE;

ALTER TABLE public.healthsphere_document_chunks ADD CONSTRAINT healthsphere_document_chunks_document_id_fkey FOREIGN KEY (document_id) REFERENCES healthsphere_documents(id) ON DELETE CASCADE;

ALTER TABLE public.healthsphere_document_chunks ADD CONSTRAINT healthsphere_document_chunks_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE public.healthsphere_document_chunks ADD CONSTRAINT healthsphere_document_chunks_patient_id_fkey FOREIGN KEY (patient_id) REFERENCES healthsphere_patients(id) ON DELETE CASCADE;

ALTER TABLE public.healthsphere_documents ADD CONSTRAINT document_patient_owner_fk FOREIGN KEY (patient_id, owner_id) REFERENCES healthsphere_patients(id, owner_id) ON DELETE CASCADE;

ALTER TABLE public.healthsphere_documents ADD CONSTRAINT healthsphere_documents_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE public.healthsphere_patients ADD CONSTRAINT healthsphere_patients_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE public.healthsphere_visit_notes ADD CONSTRAINT healthsphere_visit_notes_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE public.healthsphere_visit_notes ADD CONSTRAINT healthsphere_visit_notes_patient_id_fkey FOREIGN KEY (patient_id) REFERENCES healthsphere_patients(id) ON DELETE CASCADE;
COMMIT;
