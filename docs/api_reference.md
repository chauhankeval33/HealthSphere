# API reference

The authoritative endpoint paths, request bodies and response schemas are exposed by FastAPI at `/docs` and `/openapi.json`. [Live Swagger](https://healthsphere-api-v23.onrender.com/docs).

## Confirmed routes

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/auth/signup` | Register |
| POST | `/api/auth/login` | Authenticate |
| GET | `/api/auth/me` | Current user |
| POST | `/api/patients/` | Create patient |
| GET | `/api/patients/` | List patients |
| GET | `/api/patients/{patient_id}` | Patient details |
| PATCH | `/api/patients/{patient_id}` | Update patient |
| DELETE | `/api/patients/{patient_id}` | Delete patient |
| POST | `/api/patients/{patient_id}/documents` | Upload and schedule indexing and extraction |
| GET | `/api/patients/{patient_id}/documents` | List and readiness |
| DELETE | `/api/patients/{patient_id}/documents/{document_id}` | Delete document |
| POST | `/api/patients/{patient_id}/documents/{document_id}/index` | Index or retry |
| POST | `/api/patients/{patient_id}/documents/search` | Retrieve relevant chunks |
| POST | `/api/patients/{patient_id}/chat` | Ask a patient-specific question |
| GET / POST | `/api/patients/{patient_id}/notes/` | List / create notes |
| PATCH / DELETE | `/api/patients/{patient_id}/notes/{note_id}` | Edit / delete note |

Other routes support signed downloads, extraction, analysis and history, indexing status, and chat history. Consult OpenAPI for exact paths; the supplied route listing truncated multiline decorators.

## Dashboard and analytics

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/dashboard/overview` | Owner-scoped dashboard; months defaults to 6, range 1–24 |
| POST | `/api/patients/{patient_id}/documents/{document_id}/extract-observations` | Claim and extract observations |
| GET | `/api/patients/{patient_id}/documents/{document_id}/extraction-status` | Extraction state |
| GET | `/api/patients/{patient_id}/analytics/observations` | Non-rejected observations; metric_code, offset, limit (1–500) |
| GET | `/api/patients/{patient_id}/analytics/summary` | Aggregated series without points |
| GET | `/api/patients/{patient_id}/analytics/trends` | Aggregated series with points |

Summary and trends accept optional start_date, end_date (ISO dates), metric_code and category. Reversed dates or more than 10,000 matching rows return 422. Missing analytics writer configuration returns 503 for extraction. Dashboard responses use private, no-store caching. See live OpenAPI for complete contracts. The API metadata version is still 1.0.0; repository release tags are separate.

## Authentication and errors

Use `Authorization: Bearer <access_token>` for protected endpoints. Uploads use multipart form data. Typical errors include 401 for missing/invalid authentication, 404 for unavailable resources, 409 for active indexing conflicts and 502 for upstream processing failures. Never publish tokens or real patient payloads.
