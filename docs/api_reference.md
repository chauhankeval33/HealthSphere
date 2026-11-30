# API reference

The authoritative endpoint paths, request bodies and response schemas are exposed by FastAPI at `/docs` and `/openapi.json`. [Live Swagger](https://healthsphere-api-7l31.onrender.com/docs).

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
| POST | `/api/patients/{patient_id}/documents` | Upload and schedule indexing |
| GET | `/api/patients/{patient_id}/documents` | List and readiness |
| DELETE | `/api/patients/{patient_id}/documents/{document_id}` | Delete document |
| POST | `/api/patients/{patient_id}/documents/{document_id}/index` | Index or retry |
| POST | `/api/patients/{patient_id}/documents/search` | Retrieve relevant chunks |
| POST | `/api/patients/{patient_id}/chat` | Ask a patient-specific question |
| GET / POST | `/api/patients/{patient_id}/notes/` | List / create notes |
| PATCH / DELETE | `/api/patients/{patient_id}/notes/{note_id}` | Edit / delete note |

Other routes support signed downloads, extraction, analysis and history, indexing status, and chat history. Consult OpenAPI for exact paths; the supplied route listing truncated multiline decorators.

## Authentication and errors

Use `Authorization: Bearer <access_token>` for protected endpoints. Uploads use multipart form data. Typical errors include 401 for missing/invalid authentication, 404 for unavailable resources, 409 for active indexing conflicts and 502 for upstream processing failures. Never publish tokens or real patient payloads.
