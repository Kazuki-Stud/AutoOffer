https://github.com/users/Kazuki-Stud/projects/2

https://kazuki-stud.github.io/AutoOffer/

# AutoOffer

**AutoOffer** is a privacy-first job search automation platform consisting of a Chrome Extension, a Progressive Web App (PWA) dashboard, a Spring Boot REST API, and a polyglot persistence layer (PostgreSQL, ClickHouse, Redis, and IndexedDB).

The system automates vacancy collection, resume-to-vacancy matching, cover letter tailoring, and application form filling (tested on Indeed, ZipRecruiter, and We Work Remotely) while keeping all candidate personal data, resumes, and job-board credentials strictly on the user's device (GDPR Art. 25 Privacy by Design).

---

## Key Features

* **Local-First Privacy:** Resumes, personal contacts, AI API keys, and platform credentials stay in the browser (`IndexedDB` via Dexie.js) and are encrypted at rest with a non-extractable Web Crypto `AES-GCM-256` key.
* **Centralized Selector Registry:** Versioned CSS/XPath selectors with an admin review workflow (`pending` → `approved` / `rejected`) allow fixing broken job-board parsers without redeploying the extension.
* **Policy-Enforced Public Vacancy Storage:** Server-side PostgreSQL triggers and `CHECK` constraints enforce `url_only` vs `full` text storage based on platform whitelist permission status (EU Database Directive 96/9/EC) and support GDPR Art. 17 removal requests.
* **Incremental OLAP Market Analytics:** A scheduled Spring Boot ETL pipeline streams sanitized public vacancies from PostgreSQL into a 3-layer ClickHouse warehouse (`raw_vacancies` → `stg_vacancies` → `dm_skill_demand`) for skill demand and salary analytics.
* **Distributed Caching, Observability & CI/CD:** Redis 7.4 TTL caching (`CacheConfig`), structured JSON stdout logging with `X-Request-Id` correlation (`LogstashEncoder` + Promtail + Loki), Prometheus + Grafana metrics, and GitHub Actions quality/security gates (`Checkstyle`, `>= 80%` JaCoCo coverage, Testcontainers, Trivy).

---

## Architecture & Tech Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Browser Extension** | JavaScript (Vite), Chrome Extensions API, Dexie.js v10 | Scrapes permitted job boards via registry selectors, probes & fills multi-step forms, manages local encrypted state |
| **PWA Dashboard** | Vue 3, Pinia, Vue Router, Vite, Vitest, Playwright | 10-route offline-first SPA, local PDF/DOCX extraction & CV diffing, AutoApply batch manager, responsive UI |
| **Backend & ETL** | Java 26, Spring Boot 4.1.2, Spring Security, JPA, Liquibase, Gradle | Layered REST API, AI Task Orchestrator (Virtual Threads/SSE), pseudonymous device auth, admin JWT auth, ClickHouse ETL |
| **Cache** | Redis 7.4 (`spring-boot-starter-data-redis`) | TTL caching for whitelist, dictionaries, selectors, hotwords, AI responses & embeddings (`48MB` LRU) |
| **OLTP & RAG Database** | PostgreSQL 16 (`pgvector/pgvector:pg16`, `autooffer` schema) | 3NF registry, sanitized vacancies, RBAC (`app_read`, `app_write`, `app_admin`), `pgvector` RAG chunks, ETL metadata |
| **OLAP Database** | ClickHouse 24.8 (`autooffer_olap`) | Columnar 3-layer analytical store (`MergeTree`, `ReplacingMergeTree`, `SummingMergeTree`, MVs & window views) |
| **Observability** | Prometheus, Alertmanager, Loki, Promtail, Grafana | `/actuator/prometheus` scraping, structured JSON log aggregation, dashboards |
| **CI/CD** | GitHub Actions, Checkstyle, JaCoCo, Testcontainers, Trivy | Automated quality gate (`>= 80%` coverage), dependency/image vulnerability scans, GHCR push & SSH Compose deploy |
| **Client NoSQL** | IndexedDB via Dexie.js (v10, 33 active object stores) | Local profiles, resumes, cover letters, applications, match scores, AutoApply queues, form maps, AI history & encrypted secrets |

---

## Repository Structure

```text
AutoOffer/
├── .github/workflows/
│   └── ci-cd.yml                  # CI/CD: ./gradlew check, Trivy scans, GHCR push, SSH deploy
├── docs/
│   ├── 01-project-overview/       # Problem statement, goals, features, scope, stakeholders
│   ├── 02-technical/
│   │   ├── ai-assistant.md        # AI Assistant ADR, RAG/tools, model choices & criteria checklist
│   │   ├── api.md                 # API Documentation ADR, strategy & criteria checklist
│   │   ├── backend.md             # Back-End ADR, implementation details & criteria checklist
│   │   ├── containers.md          # Containerization ADR, architecture, metrics & criteria checklist
│   │   ├── frontend.md            # Front-End Architecture ADR (Vue 3 SPA, Pinia, Router, tests)
│   │   ├── adaptive-ui.md         # Adaptive UI ADR (240px–4K responsive layout, 44px touch targets, themes)
│   │   ├── database.md            # Databases Criterion ADR, implementation & checklist (OLTP, OLAP, NoSQL)
│   │   └── assets/
│   │       ├── db/
│   │       │   ├── database-dictionary.md         # Auto-generated data dictionary (PG, ClickHouse, Dexie)
│   │       │   └── database-live-verification.txt # Live PostgreSQL grant audit & ClickHouse table stats
│   │       ├── diagrams/db-diagrams.md    # Multi-DBMS DFD & Mermaid ER diagrams
│   │       └── screenshots/               # Auto-generated 3-device Playwright screenshots
│   ├── 03-user-guide/             # User guide & FAQ
│   └── api/                       # Structured API Documentation Hub
│       ├── README.md              # API docs entry point & navigation
│       ├── openapi.yaml           # Validated OpenAPI 3.1.0 specification
│       ├── redocly.yaml           # Redocly CLI lint configuration
│       ├── CHANGELOG.md           # API release notes & versioning policy
│       ├── guides/                # Getting Started, Integration Tutorials & Architecture Deep Dive
│       ├── reference/             # Complete endpoint reference
│       ├── examples/              # Runnable HTTP/curl request collection
│       └── schemas/               # Data model & validation reference
├── scripts/
│   └── generate_db_docs.py        # DDL/schema scraper regenerating dictionary & Mermaid diagrams
└── src/
    ├── client/
    │   ├── extension/             # Chrome extension + Dexie v10 schema, validation, crypto, seed
    │   └── pwa/                   # Offline-capable Vue 3 SPA/PWA dashboard (components, pages, stores, tests, e2e)
    └── server/AutoOffer/
        ├── Dockerfile.base        # Custom Alpine 3.21 + jlink Java 26 JRE base image
        ├── Dockerfile             # Multi-stage Alpine/jlink layered build (289 MB, non-root USER 1001)
        ├── .dockerignore          # Excludes .git, build/, test/, docker/, .env*, *.md, *.yml
        ├── README.md              # Container launch guide, image/container specs, ENV list & metrics
        ├── docker-compose.yml     # Full 9-service base stack (isolated networks, healthchecks, limits)
        ├── docker-compose.override.yml # Local dev overlay (ports 5432, 8123, 6379, 5005)
        ├── docker-compose.test.yml     # Isolated test environment overlay
        ├── docker-compose.prod.yml     # Full production overlay (Docker secrets, JSON logs)
        ├── docker-compose.prod-lite.yml # Lightweight 2-container prod stack (Postgres + API only)
        ├── secrets/               # Gitignored Docker secrets directory (/run/secrets/*)
        ├── .env.example           # Environment template (no real secrets in Git)
        ├── build.gradle           # Dependencies, Checkstyle (maxWarnings=0), JaCoCo (>= 0.80)
        ├── config/checkstyle/     # checkstyle.xml rules
        ├── docker/                # Postgres roles, ClickHouse OLAP DDL, Prometheus, Alertmanager, Loki, Promtail, Grafana
        ├── main/
        │   ├── java/AutoOffer/    # Controllers, services, ai/, repositories, entities, security, ETL, exception handler
        │   └── resources/
        │       ├── application.yaml
        │       ├── ai/kb/         # 100 Markdown RAG guides
        │       ├── logback/       # local.xml & production.xml (JSON stdout)
        │       └── db/            # Liquibase migrations (01__schema.sql .. V7__url_and_admin_platforms_hardening.sql) & seed/
        └── test/
            └── java/AutoOffer/    # 10 unit, security, AI benchmark & Testcontainers integration suites
```

---

## Quick Start (Backend & Databases)

### Prerequisites
* Docker & Docker Compose
* JDK 26 (only if running `./gradlew check` directly on the host)
* Node.js & npm (optional, for building the client extension and PWA)

### 1. Configure Environment Variables
Secrets and passwords are never committed to Git. Create a local `.env` file from the template:

```bash
cd src/server/AutoOffer
cp .env.example .env
```

Edit `src/server/AutoOffer/.env` and set strong values for:
* `DB_SUPERUSER_PASSWORD`, `DB_MIGRATOR_PASSWORD`, `DB_APP_PASSWORD`
* `JWT_SECRET`, `DEVICE_TOKEN_PEPPER` (at least 32 characters each)
* `CH_PASSWORD`, `GRAFANA_ADMIN_PASSWORD`

### 2. Start PostgreSQL, ClickHouse, Redis, Backend API & Monitoring
From `src/server/AutoOffer`:

```bash
docker compose up -d --build
```

Alternative environment modes (see [`src/server/AutoOffer/README.md`](src/server/AutoOffer/README.md)):
* **Test:** `docker compose -f docker-compose.yml -f docker-compose.test.yml up -d`
* **Production (Full 9-container stack with Docker Secrets):** `docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d`
* **Production Lightweight (PostgreSQL + API only, 2 containers):** `docker compose -f docker-compose.prod-lite.yml up -d`

What happens automatically on startup:
1. **PostgreSQL (`pgvector/pgvector:pg16`)** runs `docker/postgres/init/01-init-roles.sh`, enabling `vector`, creating `DB_MIGRATOR_USER` (schema owner) and non-superuser `DB_APP_USER`.
2. **ClickHouse (`clickhouse/clickhouse-server:24.8-alpine`)** runs `docker/clickhouse/init/01-olap-schema.sql`, initializing `raw_vacancies`, `stg_vacancies`, `dm_skill_demand`, `mv_stg_to_skill_demand`, and `v_top_skills_by_position`.
3. **Redis (`redis:7.4-alpine`)** starts with a `48mb` LRU cache limit for dictionary, whitelist, selector, hotword, and AI caches.
4. **Spring Boot (`app`)** runs **Liquibase** (`db.changelog-master.xml`) using `DB_MIGRATOR_USER` to apply `01__schema.sql` through `V7__url_and_admin_platforms_hardening.sql` and `db/seed/test_data.sql`, switches to `DB_APP_USER` at runtime, ingests Markdown KB files, and runs an initial incremental ETL sync to ClickHouse.
5. **Prometheus, Alertmanager, Loki, Promtail, and Grafana** start scraping `/actuator/prometheus` and JSON stdout logs.

### 3. Verify Tests, Code Quality & Coverage Gate
Run Checkstyle (`maxWarnings = 0`), unit tests, PostgreSQL Testcontainers integration tests (requires Docker running), and the `>= 80%` JaCoCo line-coverage verification:

```bash
cd src/server/AutoOffer
./gradlew check
```

Verified coverage (`./gradlew check`): **88.73% LINE** (`606/683`) and **72.07% BRANCH** (`129/179`). Coverage HTML report is generated at `src/server/AutoOffer/build/reports/jacoco/test/html/index.html`.

### 4. Verify Endpoints & Observability
Once `docker compose ps` shows all services healthy (replace `localhost:8080` with your deployed production URL if accessing externally):
* **API Health Check:** `GET http://localhost:8080/api/health`
* **Actuator Readiness / Prometheus:** `GET http://localhost:8080/actuator/health/readiness`, `GET http://localhost:8080/actuator/prometheus` *(restricted to `ROLE_ADMIN` or internal/loopback Docker networks)*
* **Swagger UI (local profile):** `http://localhost:8080/swagger-ui.html` (OpenAPI spec: [`docs/api/openapi.yaml`](docs/api/openapi.yaml))
* **Public Registry & Vacancies:** `GET http://localhost:8080/api/registry/whitelist`, `GET http://localhost:8080/api/vacancies`
* **OLAP Skill Demand (ClickHouse):** `GET http://localhost:8080/api/analytics/skills-demand`
* **OLAP Salary by Country (ClickHouse):** `GET http://localhost:8080/api/analytics/salary-by-country`
* **OLTP Skill Hotwords (PostgreSQL MV):** `GET http://localhost:8080/api/skills/hotwords`
* **Grafana Dashboards & Logs:** `http://localhost:3000`

### 5. Client Extension & PWA

#### PWA Dashboard (Vue 3 + Vite)
```bash
cd src/client/pwa
npm install
npm run dev        # http://localhost:5173/AutoOffer/
```

Run linter, unit/integration tests, production build, and Playwright E2E tests:
```bash
cd src/client/pwa
npm run lint
npm test
npm run build
npm run test:e2e
```

#### Browser Extension (Manifest V3)
```bash
cd src/client/extension
npm install
npm run build      # outputs unpacked build to src/client/extension/dist
```

---

## AI Assistant / Domain Copilot Documentation (Evaluation Artifacts)

* **AI Assistant Criterion (ADR, Architecture, Model Choice, Checklist, Benchmarks):** [`docs/02-technical/ai-assistant.md`](docs/02-technical/ai-assistant.md)
* **Prompt Engineering, User Guide & 12 Example Dialogs:** [`docs/ai/prompt-engineering-and-dialogs.md`](docs/ai/prompt-engineering-and-dialogs.md)
* **Markdown RAG Knowledge Base:** [`src/server/AutoOffer/main/resources/ai/kb/README.md`](src/server/AutoOffer/main/resources/ai/kb/README.md)

| Requirement | Where Implemented | How to Verify |
| :--- | :--- | :--- |
| **Multi-layer AI Architecture (`UI -> Backend -> LLM API`) + Server-Optional Bypass** | `AiTaskController.java`, `AiOrchestratorService.java`, `ModelRouter.java`, `LlmGateway.java`, `backendAiClient.js`, `aiClient.js` | `./gradlew check` (`AiCoreUnitTests`, `AiContextAndCoverageTests`) & toggle `use_backend_ai` in PWA Settings |
| **System Prompt + 5 Scenario Templates + Injection & Rate-Limit Guardrails** | `V6__ai_orchestrator_schema.sql`, `AiInputGuardrail.java`, `AiRateLimiter.java`, `docs/ai/prompt-engineering-and-dialogs.md` | `AiCoreUnitTests.guardrail_*`, `PostgresGrantsAndLiquibaseIntegrationTest` (`400 PROMPT_INJECTION_BLOCKED`, `429`) |
| **Multi-Model Routing, Fallback & Cost Tracking** | `ModelRouter.java` (`fastModel` vs `primaryModel` + `fallbackModel`), `AiProperties.java` | `AiCoreUnitTests.llmClientsAndRouter_routeFastAndPrimaryAndFallbackOnError` |
| **RAG (`pgvector` + Markdown `.md` Loader) & Precision/Recall Metrics** | `docker-compose.yml` (`pgvector/pgvector:pg16`), `MarkdownKbIngestionService.java`, `RagSearchService.java`, `main/resources/ai/kb/` | `AiBenchmarkAndConcurrencyTests.ragEvaluationBenchmark_*` & `PostgresGrantsAndLiquibaseIntegrationTest` |
| **5 Domain Tools (PG, ClickHouse, RAG)** | `AiToolRegistry.java` (`search_public_vacancies`, `get_skill_demand_analytics`, `get_salary_benchmarks`, `search_markdown_kb`, `lookup_registry_selectors`) | `AiContextAndCoverageTests` & `AiCoreUnitTests` |
| **Preprocessing, Postprocessing, Session Compression & AI History (`/ai-history`)** | `AiPreprocessingService.java`, `AiPostprocessingService.java`, `AiContextService.java`, `AiHistoryPage.vue` | `npx vitest run tests/phase5.spec.js` & `npm run test:e2e` |
| **CV Tailoring + Exact Diff/Drift, Selector Repair Diff & Local Document Rebuild** | `ReviewApplyPage.vue`, `textDiff.js`, `documentExtractor.js`, `documentTemplates.js`, `JobsPage.vue`, `popup.js` | `npx vitest run tests/phase4.spec.js tests/phase5.spec.js` |
| **Monitoring, Structured JSON Logs & Virtual Thread Concurrency (`>= 10` users)** | `AiMetricsService.java`, `logback/production.xml`, `alerts.yml`, `autooffer-overview.json`, `application.yaml` | `AiBenchmarkAndConcurrencyTests.concurrentVirtualThreads_*`, `/actuator/prometheus`, Grafana `:3000` |

## API Documentation (Evaluation Artifacts)

* **API Documentation Criterion (ADR, Strategy, Diagrams, Checklist):** [`docs/02-technical/api.md`](docs/02-technical/api.md)
* **API Documentation Hub:** [`docs/api/README.md`](docs/api/README.md)
* **Validated OpenAPI 3.1.0 Specification:** [`docs/api/openapi.yaml`](docs/api/openapi.yaml)
* **Getting Started & Tutorials:** [`docs/api/guides/getting-started.md`](docs/api/guides/getting-started.md), [`docs/api/guides/integration-tutorial.md`](docs/api/guides/integration-tutorial.md)
* **Architecture & Advanced Flows:** [`docs/api/guides/architecture-and-concepts.md`](docs/api/guides/architecture-and-concepts.md)
* **Endpoint Reference, Examples & Schemas:** [`docs/api/reference/endpoints.md`](docs/api/reference/endpoints.md), [`docs/api/examples/autooffer.http`](docs/api/examples/autooffer.http), [`docs/api/schemas/README.md`](docs/api/schemas/README.md)

## Back-End Documentation (Evaluation Artifacts)

* **Back-End Criterion Document (ADR, Diagrams, Checklist, Limitations):** [`docs/02-technical/backend.md`](docs/02-technical/backend.md)
* **OpenAPI 3.1.0 Specification:** [`docs/api/openapi.yaml`](docs/api/openapi.yaml)

| Requirement | Where Implemented |
| :--- | :--- |
| **Modern Framework & ORM** | `src/server/AutoOffer/build.gradle` (Spring Boot 4.1.2, Java 26, Spring Data JPA / Hibernate `ddl-auto: validate`), `entity/`, `repository/` |
| **Layered Architecture & SOLID** | `controller/` (+ `controller/admin/`) → `service/` + `service/impl/` (`VacancyService`, `RegistryService`, `DictionaryService`, `SelectorService`, `RemovalRequestService`, `AdminModerationService`, `DeviceAuthService`) → `repository/` & `JdbcTemplate` |
| **API Description** | `docs/api/openapi.yaml`, `configuration/OpenApiConfiguration.java`, `@Operation` / `@ApiResponse` annotations on controllers |
| **Global Error Handling** | `exception/GlobalExceptionHandler.java`, `exception/ErrorCode.java`, `exception/ErrorResponseBody.java`, `configuration/SecurityConfig.java` (JSON 401/403) |
| **Structured Logging & Correlation** | `main/resources/logback/production.xml` (`LogstashEncoder` JSON), `configuration/CorrelationIdFilter.java` (`X-Request-Id` / MDC), `etl/ClickHouseClient.java` |
| **Security & Input Validation** | `security/` (`DeviceTokenAuthFilter`, `AdminJwtFilter`, `JwtUtils`), `BCryptPasswordEncoder(12)`, `HMAC-SHA-256`, Bean Validation DTOs, `db/changelog/01__schema.sql` & `03__roles.sql` |
| **Redis Caching** | `configuration/CacheConfig.java`, `configuration/CacheNames.java`, `docker-compose.yml` (`redis:7.4-alpine`) |
| **Observability (Metrics & Logs)** | `docker/prometheus/`, `docker/loki/`, `docker/promtail/`, `docker/grafana/`, `docker/alertmanager/` |
| **Testing & Coverage (`>= 80%`)** | `src/server/AutoOffer/test/java/AutoOffer/` (9 unit/MockMvc/AI benchmark suites + `PostgresGrantsAndLiquibaseIntegrationTest` via Testcontainers), JaCoCo `0.80` check in `build.gradle` (**88.73% LINE**, **72.07% BRANCH**) |
| **CI/CD & Production Deployment** | `.github/workflows/ci-cd.yml` (Checkstyle + tests + JaCoCo + Trivy + GHCR + SSH Compose deploy), `src/server/AutoOffer/Dockerfile`, `src/server/AutoOffer/docker-compose.yml` |

---

## Containerization Documentation (Evaluation Artifacts)

* **Containerization Criterion Document (ADR, Diagrams, Metrics, Checklist, Limitations):** [`docs/02-technical/containers.md`](docs/02-technical/containers.md)
* **Container Launch Guide, Image/Container Reference & ENV Variables:** [`src/server/AutoOffer/README.md`](src/server/AutoOffer/README.md)

| Criterion Requirement | Where Implemented | How to Verify |
| :--- | :--- | :--- |
| **Multi-stage Dockerfile, custom `jlink` Alpine base, non-root `USER`, pinned versions** | `src/server/AutoOffer/Dockerfile.base`, `src/server/AutoOffer/Dockerfile` | `docker build -f Dockerfile.base -t autooffer-jre-base:26-alpine . && docker image ls autooffer-server:0.1.0` (**289 MB**, down from **668 MB**) |
| **Layer caching, `.dockerignore`, CI GHA cache & old image pruning** | `src/server/AutoOffer/.dockerignore`, `Dockerfile`, `.github/workflows/ci-cd.yml` | Re-run `docker compose build app` (~3–4 s warm rebuild) and inspect `build-scan-and-push` in `ci-cd.yml` |
| **Compose stack, 3 isolated networks, volumes, `.env.example` & Docker Secrets** | `docker-compose.yml`, `.env.example`, `docker-compose.prod.yml`, `docker-compose.prod-lite.yml`, `secrets/` | `docker compose up -d` (9 containers) or `docker compose -f docker-compose.prod-lite.yml up -d` (2 containers) |
| **Separate `dev`/`test`/`prod`/`prod-lite` configs** | `docker-compose.override.yml`, `test.yml`, `prod.yml`, `prod-lite.yml` | Launch any target mode and run `docker compose ps` |
| **Healthchecks (all containers), CPU/RAM limits, graceful shutdown, restart** | `src/server/AutoOffer/docker-compose.yml`, `main/resources/application.yaml` | `docker compose ps` (**9/9 healthy** full stack; **2/2 healthy** `prod-lite`) |
| **Observability (Prometheus, Loki JSON logs, Grafana) & debug mode** | `docker/prometheus/`, `docker/loki/`, `docker/promtail/`, `docker/grafana/`, `docker-compose.override.yml` | `GET /actuator/prometheus`, Grafana `:3000`, JDWP `:5005` |
| **Metrics (build time, sizes before/after, cold start, runtime CPU/RAM)** | `src/server/AutoOffer/README.md` (Section 7), `docs/02-technical/containers.md` | App size `668 MB -> 289 MB` (-56.7%); `prod-lite` cold start `27.67 s`, total RAM `344.63 MiB` (-54.0%) |

---

## Front-End & Adaptive UI Documentation (Evaluation Artifacts)

* **Front-End Architecture Criterion (ADR, Diagrams, Checklist):** [`docs/02-technical/frontend.md`](docs/02-technical/frontend.md)
    * SPA Entry & Router: `src/client/pwa/src/main.js`, `src/client/pwa/src/App.vue`, `src/client/pwa/src/router/index.js`
    * Pinia Store, Models & Services: `src/client/pwa/src/stores/appStore.js`, `src/client/pwa/src/models/types.js`, `src/client/pwa/src/services/`
    * Components & Pages: `src/client/pwa/src/components/`, `src/client/pwa/src/pages/`
    * Unit, Integration & E2E Tests: `src/client/pwa/tests/pwa.spec.js`, `src/client/pwa/tests/components.spec.js`, `src/client/pwa/tests/integration.spec.js`, `src/client/pwa/tests/phase4.spec.js`, `src/client/pwa/tests/phase5.spec.js`, `src/client/pwa/tests/batchA.spec.js`–`batchC.spec.js`, `src/client/pwa/e2e/pwa.spec.js`
* **Adaptive UI Criterion (ADR, Breakpoints, Touch & Contrast Checklist):** [`docs/02-technical/adaptive-ui.md`](docs/02-technical/adaptive-ui.md)
    * Responsive CSS, Dark/Light Tokens & `44px` Touch Targets: `src/client/pwa/src/styles/main.css`
    * Device Detection & Display Controls: `src/client/pwa/src/composables/useDeviceInfo.js`, `src/client/pwa/src/pages/SettingsPage.vue`
    * Generated 3-Device Screenshots & Mockup PDF Generator: `docs/02-technical/assets/screenshots/`, `scripts/generate-adaptive-pdf.mjs`

---

## Database Documentation (Evaluation Artifacts)

* **Primary Criterion Document (ADR, Checklist, Limitations):** [`docs/02-technical/database.md`](docs/02-technical/database.md)
* **Complete Data Dictionary (OLTP, OLAP, NoSQL):** [`docs/02-technical/assets/db/database-dictionary.md`](docs/02-technical/assets/db/database-dictionary.md)
* **Logical Schemas, ER Diagrams & OLAP Data Flow:** [`docs/02-technical/assets/diagrams/db-diagrams.md`](docs/02-technical/assets/diagrams/db-diagrams.md)
* **Live Verification Log (Grants Audit & ClickHouse Row Counts):** [`docs/02-technical/assets/db/database-live-verification.txt`](docs/02-technical/assets/db/database-live-verification.txt)
* **Problem Statement & Privacy Goals:** [`docs/01-project-overview/problem-and-goals.md`](docs/01-project-overview/problem-and-goals.md)

To regenerate the scraped data dictionary and Mermaid diagrams from the SQL/JS files on disk:

```bash
python scripts/generate_db_docs.py
```

---

## Security & Privacy Notes

* Real `.env` files containing passwords, JWT secrets, or HMAC peppers are excluded from version control; only `.env.example` with placeholder values is tracked.
* Admin passwords require Argon2id or BCrypt (`$2a$` / `$2b$` / `$2y$`) enforced by a PostgreSQL `CHECK` constraint; device bearer tokens are stored exclusively as `HMAC-SHA-256` hashes.
* Client secrets (platform credentials, AI API keys, and device tokens) are encrypted in IndexedDB via Web Crypto (`AES-GCM-256`) using a non-extractable `CryptoKey` and are excluded from JSON backups.
