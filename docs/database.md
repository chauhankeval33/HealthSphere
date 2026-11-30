# Database and security

Six application tables store patients, documents, document chunks, visit notes, AI analyses and chat messages. The database uses UUID identifiers and owner-scoped row-level security.

```mermaid
erDiagram
    HEALTHSPHERE_PATIENTS ||--o{ HEALTHSPHERE_DOCUMENTS : contains
    HEALTHSPHERE_PATIENTS ||--o{ HEALTHSPHERE_VISIT_NOTES : records
    HEALTHSPHERE_PATIENTS ||--o{ HEALTHSPHERE_CHAT_MESSAGES : owns
    HEALTHSPHERE_DOCUMENTS ||--o{ HEALTHSPHERE_DOCUMENT_CHUNKS : indexed_as
    HEALTHSPHERE_DOCUMENTS ||--o{ HEALTHSPHERE_AI_ANALYSES : analyzed_as
```

This is a logical relationship diagram; the SQL migrations are authoritative for exact constraints and grants.

- `healthsphere_document_chunks.embedding` uses pgvector with 768 dimensions and a cosine HNSW index.
- `commit_healthsphere_document_index` atomically replaces chunks and completes indexing, with attempt fencing.
- `get_healthsphere_document_readiness` derives readiness from status and chunk integrity.
- `match_healthsphere_chunks` retrieves ready-document chunks within the authenticated patient scope.
- Private `healthsphere-reports` Storage uses owner/patient path isolation and short-lived signed downloads.

The baseline migrations reproduce the exported configuration, not historical migration steps. Apply only to a fresh Supabase environment. Execution testing remains outstanding. Saved chat content may survive document deletion; the metadata audit does not verify physical file contents or comprehensive authorization behavior.
