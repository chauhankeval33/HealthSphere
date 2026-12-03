# Medical analytics pipeline

Upload schedules indexing and observation extraction independently. PDF native text or OCR supplies evidence. The extraction endpoint verifies owner, patient and storage path, claims an attempt, checks identity, parses supported labelled measurements only when identity is matched, and saves through a restricted server-side writer. No Gemini generation is used by the deterministic parser.

```mermaid
flowchart TD
 A[Uploaded report] --> B[Claim extraction attempt]
 B --> C[Native text or OCR]
 C --> D{Identity matched?}
 D -->|Yes| E[Parse supported measurements]
 D -->|No| F[Conflict or review required]
 E --> G[Fenced server-side write]
 F --> G
 G --> H[Observations and extraction state]
 H --> I[Patient analytics and dashboard]
```

No supported rows results in review_required unless identity conflicts. Failed attempts can be recovered; background scheduling is not durable. The analytics API excludes rejected rows, filters dates/metric/category, reads batches of 500 up to 10,000 rows, groups by metric and unit, and computes last minus first only when endpoint dates are unambiguous. Latest is null when multiple readings share the latest date. Blood pressure pairs require exactly one systolic and one diastolic reading in mmHg on the same date, document and page. No clinical interpretation is performed.

The dashboard uses an authenticated RPC with validated counts and monthly activity. Indexing status and extraction status are separate. Duplicate reports may distort aggregates. Verify extracted values against original reports; no clinical validation or general-purpose report parser is claimed.
