# HealthSphere database baseline

For a fresh Supabase project only. Do not run against the existing live database. Run all ten SQL files in filename order in SQL Editor, stopping on errors. No patient records or credentials are included. Supabase Auth and Storage must already exist. Configure authentication separately.

Reconstructed from the 2026-11-30 metadata export. The vector dimension (768) is supplied from the established application contract because information_schema does not preserve vector typmod. Only pgvector is explicitly installed; other exported platform extensions are not recreated. Three legacy medical-reports policies are excluded. Constraint-backed indexes are created by constraints, not duplicated. Table grants for anon/authenticated/service_role are reconstructed from the export; postgres ownership is assumed. Existing policies and grants are preserved rather than hardened; review before real-world use.

The reconstructed baseline has not been executed end to end against a fresh Supabase instance. Later migrations have been applied to the existing demo. Verify schema, RLS, RPCs, upload/index/chat/delete in a disposable project before claiming reproducibility. Metadata export is not a full pg_dump; external dependencies and platform settings may be missing.

## Migration sequence

- 1–6: reconstructed baseline.
- 7: medical observations and extraction state.
- 8: restricted observation writes.
- 9: extraction attempt fencing and recovery.
- 10: dashboard RPC.

For existing deployments, inspect applied migration history and apply only missing incremental migrations after backup and staging validation. Never replay the baseline.
