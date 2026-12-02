# HealthSphere | Medical Document AI Assistant

A deployed educational healthcare document workspace combining patient management, OCR, Google Gemini and retrieval-augmented generation (RAG).

[Live demo](https://healthsphere-frontend.vercel.app) | [Interactive API documentation](https://healthsphere-api-7l31.onrender.com/docs)

> Use fictional patient data only. This project is not a diagnostic system, clinically validated product, or substitute for professional medical advice.

## Features

- Supabase authentication and patient-specific access control.
- Patient profiles and visit notes with create, read, update and delete operations.
- Private PDF/image upload, preview, analysis and deletion (up to 10 MB).
- Native PDF extraction and Tesseract OCR fallback.
- Automatic background indexing, readiness indicators and retry support.
- Conversation-aware RAG with document/chunk citations and visit-note context.
- Persistent chat and analysis history.

## Architecture

```mermaid
flowchart TD
    U[Browser / Vercel] -->|HTTPS REST + JWT| A[FastAPI / Render]
    A --> S[Supabase Auth]
    A --> D[PostgreSQL + pgvector + RLS]
    A --> B[Private Storage]
    A --> O[PDF extraction / OCR]
    O --> E[Chunking / Gemini embeddings]
    E --> D
    A --> G[Gemini generation]
    D --> A
```

## Technology stack

| Layer | Technology |
|---|---|
| Frontend | HTML, CSS, JavaScript |
| API | Python, FastAPI, Uvicorn |
| Database | Supabase PostgreSQL, pgvector |
| Authentication / files | Supabase Auth, private Storage |
| AI | Google Gemini generation and 768-dimensional embeddings |
| Extraction | pypdf, pypdfium2, Pillow, Tesseract, pytesseract |
| Hosting | Vercel, Render, Docker |

## Local setup (Windows PowerShell)

```powershell
git clone https://github.com/chauhankeval33/HealthSphere.git
cd HealthSphere
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
```

Use a fresh Supabase project and follow [database setup](supabase/README.md). Never apply the baseline migrations to an existing populated deployment. Install Tesseract with English language data and make its executable available on PATH. Fill in `.env` privately; set `FRONTEND_ORIGIN=http://127.0.0.1:5501` for the following commands.

Backend terminal (activated environment):

```powershell
python -m uvicorn backend.main:app --reload
```

Frontend terminal (repository root):

```powershell
python -m http.server 5501 --bind 127.0.0.1 --directory frontend
```

Open http://127.0.0.1:5501/index.html. Local Swagger: http://127.0.0.1:8000/docs.

## Configuration

See `.env.example`. Required credentials are `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and `GEMINI_API_KEY`. Model settings are `GEMINI_MODEL`, `GEMINI_EMBEDDING_MODEL`, `GEMINI_EMBEDDING_DIMENSION`; keep the embedding dimension aligned with the database (768). `FRONTEND_ORIGIN` must match the browser origin. Never commit `.env`.

## Documentation

- [Architecture](docs/architecture.md)
- [API reference](docs/api_reference.md)
- [Database and security](docs/database.md)
- [RAG pipeline](docs/rag_pipeline.md)
- [Deployment](docs/deployment.md)
- [RAG evaluation](docs/evaluation.md)

## Validation and limitations

The deployed demo has been manually tested for authentication, patient management, upload, automatic indexing, chat and deletion. The November 30, 2026 database audit found zero orphan chunks, analyses or Storage metadata entries, zero missing Storage metadata entries and zero mismatched chunk ownership. Five of 26 documents lacked embeddings; this is not an accuracy metric. Fresh-database migration execution remains outstanding. Two 30-question synthetic RAG benchmarks and subsequent targeted identity-filter regression checks are documented in [RAG evaluation](docs/evaluation.md). The final identity-filter version has not been fully re-benchmarked. Background tasks are in-process, not a durable queue. Saved chat answers can retain deleted-document information. Dependencies are currently unpinned. Do not use real medical records.

## License

No license assigned; all rights reserved unless a license is added.
## V2.0.0-alpha.1 - Medical Analytics

### New features

- Structured medical observation extraction.
- Automatic background extraction after document upload.
- Patient-specific medical analytics and trend charts.
- Source document and page-level evidence.
- Independent RAG and extraction processing statuses.
- Automatic Analytics refresh.
- Extraction retry and interrupted-job recovery.
- Patient identity conflict detection.
- Server-only observation writes and attempt-based protection.

### Validation

- Database safeguard checks: 10/10.
- Release API checks: 16/16.
- Unit tests: 3/3.
- Cross-account and RAG identity checks: 11/11.
- Automatic extraction tested with six fictional thyroid reports.

### Deployment

Requires Supabase migrations 7, 8 and 9.

The backend requires HEALTHSPHERE_ANALYTICS_SERVER_KEY.
This credential must never be exposed to the frontend.

### Known limitations

- Background jobs are not durable across server restarts.
- OCR may run separately for RAG and Analytics.
- Extracted measurements require human verification.
- Demonstration project for fictional patient data only.
- Not a clinically validated healthcare system.
