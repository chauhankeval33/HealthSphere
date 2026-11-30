# RAG evaluation

Date: 30 November 2026. Synthetic data only; not clinical validation.

## Methodology

Two local API benchmark runs used the same 30 questions about six fictional monthly reports (June–November 2026), including duplicate uploads and two indexed reports with conflicting patient identity. Questions cover individual measurements, comparisons, trends and missing information. Each case used a fresh conversation, a search request with match_count=5, and a chat request. Search metrics measure returned search chunks, not the larger chat context. See [evaluation runner](../evaluation/README.md). Raw responses and credentials are not intended for publication.

## Results before identity filtering

| Metric | Baseline | Optimized |
|---|---:|---:|
| Successful cases | 30/30 | 30/30 |
| Exact UUID hit@5 | 82.76% | 65.52% |
| Exact UUID MRR@5 | 0.4270 | 0.6379 |
| Exact UUID recall@5 | 64.94% | 58.62% |
| Numeric presence proxy | 18/24 | 24/24 |
| Retrieval workspace scope | 30/30 | 30/30 |
| Mean search latency (s) | 1.618 | 1.696 |
| Mean chat latency (s) | 4.349 | 4.515 |
| P95 chat latency (s) | 6.529 | 5.704 |
| Correct requested comparison calculations | 0/6 | 6/6 |

Retrieval metrics exclude the December question with no relevant report (n=29). Numeric presence checks only whether expected numbers occur; dates, citations and irrelevant numbers can produce false positives. Workspace scope checks returned document membership, not comprehensive authorization or identity correctness. P95 uses nearest rank. Timings are two observed runs, not a load test.

## Duplicate-aware diagnostic

Offline, map search UUIDs to filenames using the union of saved chat source metadata within each run. All returned search UUIDs mapped successfully. For each filename, observed source text was identical after whitespace normalization within each run. Treat these observed equivalent reports as one relevant report; use first relevant rank for MRR and unique relevant reports for recall. This diagnostic is specific to this dataset and is not a replacement for exact UUID metrics.

| Metric | Baseline | Optimized |
|---|---:|---:|
| Hit@5 | 82.76% | 100% |
| MRR@5 | 0.6437 | 0.9655 |
| Recall@5 | 65.52% | 98.28% |

A six-report question cannot achieve full recall at five chunks. Duplicate UUIDs explain much of the apparent exact-ID regression. The optimized ranking uses medical keyword boosts, labelled visit/report dates, requested-month coverage and whitespace-normalized chunk deduplication. Chat uses a larger candidate/context budget.

## Answer review

The optimized run recovered all six requested comparison calculations and all six chronological glucose values. Four missing-data questions correctly avoided inventing values. These are task-specific observations, not overall accuracy. The HbA1c comparison (Q21) still contained a contradictory statement about November testing; Q22 included unrelated patient information. Q25 and Q26 also mentioned unrelated records. Both conflicting reports could enter chat context before identity filtering. Citation existence alone does not establish entailment. No independent human or clinical review was performed; no validated overall correctness score is claimed.

## Final identity-protected version

A deterministic backend gate checks labelled names and supported birth-date formats against the selected patient profile before final ranking. Conflicting or unverified names are excluded; matching names with unavailable DOB may be partially verified. No new LLM call or database migration is required.

User-reported frontend checks: November BP, glucose comparison, HbA1c comparison, six-month coverage, missing HbA1c, exclusion of conflicting sources, citation buttons (7/7). Supplied search response independently shows November ranked first (128/80 mmHg), all five returned chunks marked matched, and both known conflicting documents marked conflict/excluded (3/3 checks). These are ten checks across targeted scenarios, not ten independent benchmark questions. No full 30-question rerun after identity filtering; earlier benchmark metrics must not be attributed to this final version.

## Limitations and future work

- Small synthetic dataset, one principal patient, no clinical validation or representative OCR corpus.
- Exact name matching and supported DOB formats can reject legitimate reports; matching labels do not prove identity. No general-purpose identity assurance.
- Candidate pool limits and additional identity reads can affect recall and latency; final latency unmeasured.
- Visit notes, separate analysis endpoint and historical saved answers are outside the new document identity gate. Existing files remain stored.
- No independent citation-entailment or human accuracy assessment. Future work: diverse report layouts, independent review, explicit identity verification workflow, repeatable duplicate-aware relevance labels, cross-account search/chat tests and load testing.

HealthSphere is a portfolio demonstration. Do not upload real patient records or use it for clinical decisions.
