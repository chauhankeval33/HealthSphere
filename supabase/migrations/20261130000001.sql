-- HealthSphere baseline: fresh Supabase projects only.
BEGIN;
SET LOCAL search_path = public, extensions, pg_catalog;
CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;
COMMIT;
