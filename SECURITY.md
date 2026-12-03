# Security policy

HealthSphere is an educational beta for fictional patient data only. It is not a clinically validated or compliance-certified service.

## Reporting

Use GitHub private vulnerability reporting if enabled on the repository. Otherwise contact the repository owner privately through their published contact details. Do not post credentials, patient records, exploit payloads or sensitive logs in public issues. No response-time guarantee is established.

## Controls and limitations

Supabase Auth, owner-scoped RLS, private Storage, backend authorization, restricted observation writes and attempt fencing provide defense in depth. Keep `.env`, tokens, Gemini keys and analytics server keys private. Rotate exposed credentials immediately. Historical chat may retain deleted-document information. In-process jobs may be interrupted; OCR and identity checks are imperfect. Dependencies are unpinned and no comprehensive security audit is claimed. Do not test destructive operations on shared production data.
