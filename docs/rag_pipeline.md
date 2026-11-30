# Retrieval-augmented generation

```mermaid
flowchart TD
    A[Upload PDF or image] --> B[Private Storage + pending metadata]
    B --> C[Background indexing claim]
    C --> D[Native PDF text or OCR]
    D --> E[Chunk text: 1200 characters / 200 overlap]
    E --> F[Gemini document embeddings: 768 dimensions]
    F --> G[Atomic chunk commit]
    G --> H[Ready for chat]
    Q[User question] --> I[Query embedding]
    I --> J[Patient-scoped ready-document search]
    H --> J
    J --> K[Keyword-aware ranking and source validation]
    N[Visit notes and recent conversation] --> L[Grounded prompt]
    K --> L
    L --> M[Gemini answer with citations]
    M --> P[Persist chat and render sources]
```

The indexing lifecycle tracks attempts, claim timestamps, completion and failures. The UI polls readiness and offers retry when eligible. The retrieval RPC excludes documents that are not ready before ranking. Chat additionally verifies source readiness and includes visit notes separately. Medical keyword scoring helps retain relevant lab terms. Recent conversation history supports follow-up questions.

Document analysis is a separate optional Gemini workflow; analysis alone does not make a document ready for RAG.

## Limitations and evaluation plan

OCR can misread values or units. Retrieval can omit relevant evidence, particularly for long longitudinal histories. Citation presence does not guarantee factual accuracy. Use fictional reports with known answers to measure retrieval recall@k, factual correctness, citation support, abstention, latency and cross-patient isolation. Report measured results separately from planned metrics. Do not treat generated answers as clinical advice.
