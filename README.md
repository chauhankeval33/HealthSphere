# HealthSphere | Medical Document Intelligence & Patient Analytics

A full-stack educational healthcare intelligence workspace combining patient management, OCR, retrieval-augmented generation (RAG), structured medical observation extraction and interactive analytics.

**Current release:** V2.3 beta series · Python / FastAPI / Supabase / Gemini / ECharts

[Live demo](https://healthsphere-frontend.vercel.app) | [Interactive API documentation](https://healthsphere-api-v23.onrender.com/docs)

> Use fictional patient data only. This project is not a diagnostic system, clinically validated product, or substitute for professional medical advice.

## Features

- Supabase authentication and patient-specific access control.
- Patient profiles and visit notes with create, read, update and delete operations.
- Private PDF/image upload, preview, analysis and deletion (up to 10 MB).
- Native PDF extraction and Tesseract OCR fallback.
- Automatic background indexing, readiness indicators and retry support.
- Conversation-aware RAG with document/chunk citations and visit-note context.
- Persistent chat and analysis history.

- Automatic structured observation extraction with independent processing status and retry safeguards.
- Owner-scoped dashboard with activity, document status and measurement summaries.
- Patient analytics with date and measurement filters, unit-separated trends and source evidence.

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
    O --> X[Identity gate and deterministic observation parser]
    X --> W[Server-only observation writer]
    W --> D
    D --> K[Dashboard and patient analytics]
    K --> A
```

## Technology stack

| Layer | Technology |
|---|---|
| Frontend | HTML, CSS, JavaScript, Apache ECharts 5.6.0 |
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

See `.env.example`. Required credentials are `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and `GEMINI_API_KEY` and backend-only `HEALTHSPHERE_ANALYTICS_SERVER_KEY` for extraction. Model settings are `GEMINI_MODEL`, `GEMINI_EMBEDDING_MODEL`, `GEMINI_EMBEDDING_DIMENSION`; keep the embedding dimension aligned with the database (768). `FRONTEND_ORIGIN` must match the browser origin. Never commit `.env`.

## Documentation

- [Installation guide](INSTALLATION.md)
- [Changelog](CHANGELOG.md)
- [Security policy](SECURITY.md)
- [Analytics pipeline](docs/analytics_pipeline.md)
- [Architecture](docs/architecture.md)
- [API reference](docs/api_reference.md)
- [Database and security](docs/database.md)
- [RAG pipeline](docs/rag_pipeline.md)
- [Deployment](docs/deployment.md)
- [RAG evaluation](docs/evaluation.md)

## Validation and limitations

The deployed demo has been manually tested for authentication, patient management, upload, automatic indexing, chat and deletion. The November 30, 2026 database audit found zero orphan chunks, analyses or Storage metadata entries, zero missing Storage metadata entries and zero mismatched chunk ownership. Five of 26 documents lacked embeddings; this is not an accuracy metric. Fresh-database migration execution remains outstanding. Two 30-question synthetic RAG benchmarks and subsequent targeted identity-filter regression checks are documented in [RAG evaluation](docs/evaluation.md). The final identity-filter version has not been fully re-benchmarked. Background tasks are in-process, not a durable queue. Saved chat answers can retain deleted-document information. Dependencies are currently unpinned. Do not use real medical records.

## Current validation

On December 3, 2026, all 17 local unit tests passed (7 dashboard, 3 observation parser, 7 patient analytics). Fresh upload on the Oregon backend completed indexing and extraction on the first attempt, producing one embedding and two observations. The developer reported successful live frontend regression testing. These checks are not clinical validation, a load test or a comprehensive security audit.

Run `python -m unittest discover -s tests -v` locally. The repository includes a proposed GitHub Actions workflow; check the Actions tab for actual run results.

## Roadmap

Completed: patient workspace, RAG, structured extraction, dashboard and advanced patient analytics. Planned: medical timeline, global document management, extraction monitoring, UI refinement and further security/testing.

## License

No license assigned; all rights reserved unless a license is added.
