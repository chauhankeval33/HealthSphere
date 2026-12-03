# Deployment

## Backend — Render

Deploy the repository using its Dockerfile. The container uses Python 3.12 slim, installs native Tesseract and Python dependencies, and starts Uvicorn on `0.0.0.0` using `PORT` (default 10000). Configure Supabase and Gemini credentials, including backend-only `HEALTHSPHERE_ANALYTICS_SERVER_KEY`, in Render environment variables, and set `FRONTEND_ORIGIN=https://healthsphere-frontend.vercel.app` for the existing demo. Verify `/docs` and authenticated API requests after deployment.

## Frontend — Vercel

Deploy the static `frontend/` directory. Configure `frontend/config.js` for the correct backend URL; the existing implementation selects the local API on localhost/127.0.0.1 and Render otherwise. Update asset query versions when changing JavaScript or CSS. Verify login and document readiness after release.

## Supabase

For a fresh project, follow `supabase/README.md` and apply migrations in order. Configure authentication and the private Storage bucket. Do not apply baseline migrations to the existing live database. Keep credentials out of Git and use fictional data only.

## Release checks

Check `git diff --check`, backend imports, deployment status, authentication, document upload/indexing, citations and deletion. Avoid destructive tests against shared production data. Free hosting may introduce cold starts; in-process indexing can be interrupted. The proposed CI workflow runs local-style unit tests; verify its actual GitHub Actions result. Fresh-environment migration execution remains unverified.

## Current production

- Frontend: https://healthsphere-frontend.vercel.app
- Backend (Oregon): https://healthsphere-api-v23.onrender.com
- Database: existing Supabase project; migrations through 10.

The December 3 migration followed a Gemini regional API error on the previous Singapore service. Fresh indexing and extraction succeeded on the new service. This does not guarantee future provider availability. Keep model dimensions unchanged. Verify frontend network requests, login, dashboard, analytics, fresh upload, readiness, extraction and citations after deployment.
