# Installation guide

Use fictional data only. Python 3.12 matches the production Docker image. Install Git, Python and Tesseract with English language data on PATH.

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

For a fresh database apply all ten migrations in filename order as described in [database setup](supabase/README.md). Do not replay migrations on a populated database. Configure the private bucket and authentication before testing. The analytics server key must remain backend-only.

## Verify

```powershell
python -m unittest discover -s tests -v
python -m compileall -q backend tests
```

Check `/health`, login, upload a fictional report, wait for indexing and extraction, inspect analytics and ask a source-grounded question. Fresh database setup has not been independently verified end to end. Dependencies are unpinned.
