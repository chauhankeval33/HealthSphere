# System architecture

HealthSphere uses a static browser client, a modular FastAPI backend and managed Supabase services. The browser sends authenticated REST requests; the backend validates the token and uses user-scoped database and Storage access. Gemini provides generation and embeddings.

```mermaid
flowchart LR
    UI[Patient workspace] --> API[FastAPI routers]
    API --> Auth[Auth / dependencies]
    Auth --> SA[Supabase Auth]
    API --> PS[Patient and visit services]
    API --> DS[Document services]
    API --> CS[Chat / RAG services]
    PS --> DB[(PostgreSQL)]
    DS --> ST[Private Storage]
    DS --> OCR[Extraction / OCR]
    OCR --> CH[Chunking]
    CH --> EM[Gemini embeddings]
    EM --> DB
    CS --> DB
    CS --> GM[Gemini generation]
```

## Code organization

- `backend/api/`: auth, patients, documents, rag, visit_notes routers.
- `backend/schemas/`: request validation models.
- `backend/database/`: Supabase client creation.
- `backend/services/`: document processing, background indexing, readiness, chunking, embeddings, retrieval and chat.
- `backend/config.py`, `dependencies.py`, `main.py`: configuration, authentication dependency and application assembly.
- `frontend/`: static workspace and API configuration.
- `supabase/migrations/`: fresh-environment database baseline.

## Design tradeoffs

A modular monolith reduces deployment complexity. In-process background tasks simplify indexing but can be interrupted by restarts; retry and claim recovery are not durable scheduling. Database indexing commits are atomic; Storage and database operations are not a single transaction. RLS and application checks provide defense in depth, not a comprehensive security certification.
