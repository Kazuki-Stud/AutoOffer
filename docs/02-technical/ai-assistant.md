# Criterion: AI Assistant / Domain Copilot

## Architecture Decision Record


### Context
Job seekers using AutoOffer need automated help with four concrete, high-friction workflows:
1. **Vacancy-Resume Matching:** Scoring semantic overlap and weighting missing skills against real market demand.
2. **CV / Resume Tailoring:** Enhancing resumes for a target posting according to an explicit strategy while measuring exact changes and drift from the original resume.
3. **Cover Letter Tailoring:** Generating and iteratively refining role-specific cover letters from selectable templates and custom instructions.
4. **Selector Help:** Repairing broken job-board scraping selectors or mapping unmapped AutoApply form fields, validating proposals live, and reviewing diffs before saving.

At the same time, AutoOffer operates under strict **GDPR Art. 25 Privacy by Design** constraints:
- Personal data, resumes, and user-provided API keys must never be persisted on the central server.
- Binary documents (PDF/DOCX) must be parsed client-side and rebuilt locally using selectable templates without uploading binaries.
- Users must be able to **avoid the AutoOffer backend server** completely (`use_backend_ai = false` or `private_use_only = true`) via Client-Direct BYOK or offline cosine similarity, while images (screenshots) are supported strictly on client-brought Vision models.
- The backend orchestration path must still satisfy all production engineering requirements: multi-layer `UI -> Backend -> LLM API` separation, server-owned env-var keys, prompt-injection defense, rate limiting, RAG (`pgvector` over Markdown `.md`), domain tools (PostgreSQL & ClickHouse), multi-model routing/fallback, streaming, observability, and high concurrency (`>= 10` simultaneous users under `10s`).

### Decision
I implemented a **Task-Oriented AI Orchestration Architecture** (rather than a generic off-topic chatbot) powered by **Prompt Templates + User Additional Prompting**, **Dual Execution Paths**, **Client-Side Document Extraction & Rebuilding**, and a **Dedicated AI Call History Audit Log (`/ai-history`)**:
- **Backend Orchestrator (`AutoOffer.ai.*`):** Spring Boot 4.1.2 on Java 26 Virtual Threads exposing `/api/ai/match`, `/api/ai/tailor-cv`, `/api/ai/tailor-letter`, `/api/ai/selector-help`, SSE `/stream` endpoints, `/api/ai/history`, and `/api/admin/ai/**`.
- **Separation of Concerns:** Business orchestration (`AiOrchestratorService`) is strictly decoupled from model transport (`LlmGateway` -> `OpenAiCompatibleLlmClient`, `GeminiLlmClient`) via `ModelRouter`.
- **Multi-Model Routing & Fallback:** `ModelRouter` routes lightweight/compression/triage requests to `fastModel` (`gpt-4o-mini` / flash) and complex CV/letter tailoring to `primaryModel`, with automatic exponential-backoff retry and fallback to `fallbackProvider` (e.g., local Ollama `llama3.2` or secondary HTTPS LLM).
- **RAG (`pgvector/pg16` + Markdown `.md`):** `MarkdownKbIngestionService` chunks 100 built-in domain `.md` files under `main/resources/ai/kb/*.md` (plus `AI_KB_EXTERNAL_DIR`) into `autooffer.ai_kb_documents` and `autooffer.ai_kb_chunks`, computing `public.vector(1536)` embeddings when configured and falling back to PostgreSQL `tsvector` lexical ranking, with Redis embedding caching (`CacheNames.AI_EMBEDDINGS`).
- **5 Domain Tools (`AiToolRegistry`):** `search_public_vacancies`, `get_skill_demand_analytics` (ClickHouse + PostgreSQL MV fallback), `get_salary_benchmarks` (ClickHouse), `search_markdown_kb` (`pgvector` RAG), and `lookup_registry_selectors` (PostgreSQL `v_registry_selectors`).
- **Client-Side Multimodal & Diff Layer:** `pdfjs-dist` and `mammoth` extract text locally in the browser; `textDiff.js` computes line-by-line diffs and similarity/drift %; `documentTemplates.js` rebuilds PDF/`.doc`/`.md` locally; `aiClient.js` restricts image vision inputs strictly to client-side Vision models.

### Alternatives Considered

| Alternative | Pros | Cons | Why Not Chosen |
|---|---|---|---|
| Generic Free-Form Chatbot (`/chat`) | Familiar messaging UI | Encourages off-topic prompts, weak integration with CV diffs, selector validation, and AutoApply | Does not fit AutoOffer's workflow-first UX; task workspaces + `/ai-history` provide higher precision |
| Client-Only Direct LLM Calls | Zero backend cost | No server-managed key option, no RAG (`pgvector`), no ClickHouse tool access, no rate limiting or Prometheus telemetry | Fails multi-layer `UI -> Backend -> LLM API` and observability criteria |
| Server-Side Binary Document Upload | Centralized parsing | Violates AutoOffer's privacy boundary by transmitting raw CVs and images to the backend | Client-side `pdfjs-dist`/`mammoth` extraction + local template rebuild keeps documents strictly on-device |

### Consequences
- **Positive:**
  - Full compliance with both GDPR privacy minimization and multi-layer backend AI orchestration.
  - Users can opt out of the backend AI server at any time without losing matching, CV diffing, cover letters, or local AI history.
  - Selector repairs are validated live against the DOM and shown as diffs before saving.
- **Negative:**
  - Dual execution paths (Backend Orchestrator vs. Client-Direct) require maintaining parallel request adapters in `ReviewApplyPage.vue`, `JobsPage.vue`, and `background.js`.
  - Switching Docker PostgreSQL to `pgvector/pgvector:pg16` requires recreating older Alpine `pg_data` volumes once (`docker compose down -v`).
- **Neutral:**
  - Server-side `LLM_API_KEY` stays strictly in environment variables / Docker Secrets; users never send or override backend keys.

---

## Implementation Details

### Project Structure

    src/server/AutoOffer/main/java/AutoOffer/ai/
    ├── config/AiProperties.java               # Env-bound AI & rate-limit settings
    ├── controller/AiTaskController.java       # /api/ai/* REST + SSE endpoints
    ├── controller/AdminAiController.java      # /api/admin/ai/* KB reindex & analytics
    ├── dto/                                   # Bean-validated request/response DTOs
    ├── exception/                             # 400 guardrail, 429 rate-limit, 503 provider
    ├── gateway/                               # LlmGateway, OpenAiCompatible, Gemini, ModelRouter
    ├── metrics/AiMetricsService.java          # Prometheus counters, latency, tokens, cost, feedback
    ├── pipeline/                              # Preprocessing, Context/Compression, Postprocessing
    ├── rag/                                   # MarkdownKbIngestionService, RagSearchService
    ├── security/                              # AiInputGuardrail, AiRateLimiter
    ├── service/AiOrchestratorService.java     # Core pipeline coordinator
    └── tools/AiToolRegistry.java              # 4 PG/ClickHouse/RAG domain tools

    src/client/pwa/src/
    ├── pages/AiHistoryPage.vue                # Dedicated /ai-history audit & feedback view
    ├── pages/ReviewApplyPage.vue              # Match, CV Tailor + Diff, Cover Letter, Client Vision
    ├── pages/JobsPage.vue                     # AutoApply unmapped field AI selector diff
    └── services/
        ├── backendAiClient.js                 # Device-auth + SSE client for /api/ai/*
        ├── documentExtractor.js               # Client-side pdfjs-dist & mammoth text extraction
        ├── documentTemplates.js               # Multi-template local CV & letter HTML/MD rebuilder
        └── textDiff.js                        # LCS line diff & similarity/drift percentage

### Diagrams

Component Interaction Flow:

    [PWA / Extension UI]
       │  1. Local PDF/DOCX extraction + PII scrub
       ├──(Avoid Server)──────────────────────────► [aiClient.js -> User BYOK / Ollama / Vision]
       │
       ▼  2. Sanitized text + template + prompt (X-Device-Id + Bearer)
    [AiTaskController (Virtual Threads / SSE)]
       ├──► [AiRateLimiter (Redis / In-Memory)] -> 429 if exceeded
       ├──► [AiInputGuardrail]                  -> 400 if injection / toxic / oversized
       ├──► [AiPreprocessingService]            -> Language (EN/RU/LT), Intent, Typo Fix
       ├──► [AiContextService]                  -> Session turns + auto-compression
       ├──► [AiToolRegistry + RagSearchService] -> PG vacancies, ClickHouse OLAP, pgvector .md KB
       ├──► [ModelRouter -> LlmGateway]         -> Fast/Primary LLM + Retry + Fallback
       ├──► [AiPostprocessingService]           -> JSON/Markdown format + Citation grounding
       └──► [AiMetricsService + ai_call_history]-> Prometheus + PostgreSQL + PWA /ai-history

---

## Requirements Checklist

### Minimum Requirements (5 points)

| # | Requirement | Status | Evidence / Notes |
|---|---|---|---|
| 1 | Purpose, architecture, prompt engineering, API docs, limitations, user guide | ✅ | `docs/02-technical/ai-assistant.md`, `docs/ai/prompt-engineering-and-dialogs.md`, `docs/api/openapi.yaml` |
| 2 | Modern LLM via API; multi-layer `UI -> Backend -> LLM API`; business logic separated from model integration | ✅ | `AiOrchestratorService` -> `ModelRouter` -> `LlmGateway` (`OpenAiCompatibleLlmClient`, `GeminiLlmClient`) |
| 3 | System prompt + `>= 3` scenario prompt templates + edge-case handling | ✅ | `V6__ai_orchestrator_schema.sql` seeds `system_core` + 5 task templates (`match_analysis`, `cv_tailor`, `cover_letter_tailor`, `selector_repair`, `context_compress`) |
| 4 | Intuitive UI, status indicators (`preprocessing`, `tools_and_rag`, `generating`, `error`), New Draft/Session reset | ✅ | `ReviewApplyPage.vue` (SSE stages + reset), `JobsPage.vue`, `popup.js`, `AiHistoryPage.vue` |
| 5 | Input validation, error handling (`429`/`503`/timeout), structured logging (`requestId`, zero PII/keys) | ✅ | `AiInputGuardrail`, `GlobalExceptionHandler`, `CorrelationIdFilter`, `AiOrchestratorService` |
| 6 | API keys in environment variables, prompt injection protection, rate limiting | ✅ | `application.yaml` (`LLM_API_KEY`), `Dockerfile` secrets loader, `AiInputGuardrail`, `AiRateLimiter` |
| 7 | `>= 10` example dialogs/scenarios including error handling | ✅ | `docs/ai/prompt-engineering-and-dialogs.md` (12 scenarios) + `AiBenchmarkAndConcurrencyTests` |
| 8 | `< 10s` response time, `>= 10` concurrent users, Cyrillic UTF-8 support, session history | ✅ | Java 26 Virtual Threads + SSE; `concurrentVirtualThreads_handleTwelveSimultaneousUsersWellUnderSla` |

### Maximum Requirements (10 points)

| # | Requirement | Status | Evidence / Notes |
|---|---|---|---|
| 9 | Multiple models (`2+`), smart selection, automatic fallback, cost optimization | ✅ | `ModelRouter` (`fastModel` vs `primaryModel` + `fallbackModel` + `PRICING` USD tracking) |
| 10 | RAG with vector DB, document upload/indexing, semantic search, Precision/Recall metrics, `100+` docs | ✅ | `pgvector/pgvector:pg16`, `MarkdownKbIngestionService` (100 built-in `.md` docs + `pgvector` embedding persistence), `RagSearchService.evaluateRetrieval` |
| 11 | Tool Use / MCP (`3+` tools) | ✅ | `AiToolRegistry` (5 tools dynamically selected by intent/task: `search_public_vacancies`, `get_skill_demand_analytics`, `get_salary_benchmarks`, `search_markdown_kb`, `lookup_registry_selectors`) |
| 12 | Preprocessing (language/intent, toxicity, typos) & Postprocessing (Markdown/JSON, citations, fact-check/grounding) | ✅ | `AiPreprocessingService` & `AiPostprocessingService` (CV ungrounded-skill warnings, selector script filtering, match clamping) |
| 13 | Persistent context, auto-compression, user preferences & personalization | ✅ | `AiContextService` (`ai_task_sessions`, `ai_call_history`, rolling `context_compress`, `AiUserPreferences` in Settings & PWA calls) + `/ai-history` |
| 14 | Multimodality (PDF/DOCX/TXT/MD + structured JSON + client-side Vision images) | ✅ | `documentExtractor.js` (`pdfjs-dist` + `mammoth`), `documentTemplates.js`, `aiClient.js` (`analyzeImageWithClientModel`) |
| 15 | Metrics, structured JSON logs, tracing, cost monitoring, feedback & alerts | ✅ | `AiMetricsService`, `alerts.yml`, `autooffer-overview.json`, `feedback_rating` |
| 16 | Performance & Cost optimization (Redis response & embedding caches, SSE streaming, Virtual Threads) | ✅ | `CacheNames.AI_RESPONSES`, `CacheNames.AI_EMBEDDINGS`, `SseEmitter` on virtual threads |

---

### Model Choice & Reasoning

| Role in Pipeline | Default / Supported Models | Reasoning |
|---|---|---|
| **Fast / Triage Model** (`fastModel`) | `gpt-4o-mini` (default) / `gemini-2.5-flash-lite` | Sub-second latency and low token cost (`$0.15 / 1M` input) for session history compression (`COMPRESS`) and routine selector triage (`SELECTOR_HELP` without custom prompt). |
| **Primary Reasoning Model** (`primaryModel`) | `gpt-4o` (default) / `gemini-2.5-pro` | Stronger instruction following and JSON schema adherence for multi-constraint CV tailoring (`cv_tailor`), nuanced gap analysis (`match_analysis`), and grounded cover letters (`cover_letter_tailor`). |
| **Automatic Fallback** (`fallbackModel`) | Local Ollama (`llama3.2`) or secondary HTTPS provider | Ensures availability when the primary provider returns `429`/`503` or times out, recording `fallbackUsed = true` in `ai_call_history`. |
| **Embeddings** (`embeddingModel`) | `text-embedding-3-small` / `text-embedding-004` + Redis `24h` cache | 1536-dimensional vectors matching `public.vector(1536)` HNSW index in PostgreSQL, with `tsvector` lexical fallback when offline or unconfigured. |
| **Client-Side Offline / Vision** | `local-cosine` (deterministic) & user BYOK Vision (`gpt-4o`, `gemini-2.5-flash`, `llava`) | Guarantees zero server dependency when opted out and keeps screenshots strictly off the AutoOffer server. |

### Evidence & Verification Artifacts

- **Automated Backend Tests:** `AiCoreUnitTests`, `AiContextAndCoverageTests`, `AiBenchmarkAndConcurrencyTests` (12 concurrent virtual threads `< 10s`, RAG Precision/Recall `>= 0.80`), and `PostgresGrantsAndLiquibaseIntegrationTest` (real `pgvector/pg16` Testcontainer + Liquibase `V6` + RBAC audit).
- **Automated Frontend Tests:** `src/client/pwa/tests/phase4.spec.js`, `src/client/pwa/tests/phase5.spec.js`, and `src/client/pwa/e2e/pwa.spec.js` (9 responsive viewports `240px–4K` including `/ai-history`).
- **Logs & Metrics:** Structured JSON stdout via `main/resources/logback/production.xml` (`X-Request-Id` correlation, zero PII/keys), Prometheus `/actuator/prometheus` (`autooffer_ai_*`), Alertmanager rules (`docker/prometheus/alerts.yml`), and Grafana panels (`docker/grafana/provisioning/dashboards/autooffer-overview.json`).

## Known Limitations

| Limitation | Impact | Potential Solution |
|---|---|---|
| Embedding API key optional | When `LLM_API_KEY` is blank or offline, `pgvector` chunk embeddings remain `NULL` and retrieval uses PostgreSQL `tsvector` full-text ranking | Configure `LLM_API_KEY` and call `POST /api/admin/ai/kb/reindex` to populate all 100+ `pgvector` embeddings |
| Scanned image-only PDFs produce empty text in client-side `pdfjs-dist` | Users with scanned PDFs must paste text or use their client-side Vision model | Pair optional client-side OCR / Vision extraction for image-only PDFs |
| Live server IP/domain pending final VPS deployment | GitHub Pages HTTPS PWA defaults to `http://localhost:8080` until deployed behind TLS | Deploy via `.github/workflows/ci-cd.yml` with `DEPLOY_HOST` + HTTPS reverse proxy |

---

## References
- Prompt Engineering, User Guide & 12 Example Dialogs: `docs/ai/prompt-engineering-and-dialogs.md`
- OpenAPI 3.1.0 Specification: `docs/api/openapi.yaml`
- Database ADR & Schema: `docs/02-technical/database.md`
- Backend ADR: `docs/02-technical/backend.md`
