# AutoOffer Backend — Containerization & Deployment Guide

Production-ready multi-container deployment for the **AutoOffer** Spring Boot 4 backend, PostgreSQL OLTP database, ClickHouse OLAP analytics warehouse, Redis cache, and Prometheus/Alertmanager/Loki/Promtail/Grafana observability stack — plus a lightweight 2-container production mode (`postgres` + `app`).

---

## 1. Quick Start & Launch Modes

### Prerequisites
- Docker Engine 24+ / Docker Desktop with Compose v2 (`docker compose version`)
- Minimum host resources:
  - **Lightweight Prod (`prod-lite`):** 2 vCPU, 1 GB RAM, 2 GB disk
  - **Full Stack (`dev` / `test` / `prod`):** 4 vCPU, 2.5 GB RAM, 5 GB disk

### Step 1: Configure Environment & Secrets
Copy the sample environment file and set strong credentials:

    cp .env.example .env

For production modes (`prod` / `prod-lite`), create gitignored Docker secret files under `secrets/` (see `secrets/README.md`):

    # Linux / macOS / Git Bash
    for f in db_superuser_password db_migrator_password db_app_password jwt_secret device_token_pepper ch_password grafana_admin_password; do
      openssl rand -hex 24 | tr -d '\n' > "secrets/${f}.txt"
    done

### Step 2: Launch an Environment

| Mode | Command | Containers | Notes |
|---|---|---:|---|
| **Local Dev** | `docker compose up -d` | 9 | Auto-loads `docker-compose.override.yml`; exposes DB/Redis/CH ports + JVM debug port `5005` (`SPRING_PROFILES_ACTIVE=local`) |
| **Test** | `docker compose -f docker-compose.yml -f docker-compose.test.yml up -d` | 9 | Isolated `autooffer_test_db`, `test-container` profile, no debug port |
| **Prod (Full)** | `docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d` | 9 | `prod` profile, Swagger UI disabled, Docker secrets (`/run/secrets/*`), JSON stdout logs |
| **Prod (Lightweight)** | `docker compose -f docker-compose.prod-lite.yml up -d` | 2 | **Only PostgreSQL + Spring Boot API**; uses in-memory `simple` cache (`APP_ETL_ENABLED=false`) and Docker secrets |

### Step 3: Build Custom Base Image & Clean Up Old Images
Optionally prebuild the reusable custom `jlink` JRE base image and pass it via `RUNTIME_BASE_IMAGE` (or let `docker compose up --build` use the internal `jre-base` stage automatically):

    # 1. Prebuild reusable custom JRE base image
    DOCKER_BUILDKIT=1 docker build -f Dockerfile.base -t autooffer-jre-base:26-alpine .

    # 2. Build app image reusing the custom base image
    DOCKER_BUILDKIT=1 docker build -f Dockerfile -t autooffer-server:0.1.0 --build-arg RUNTIME_BASE_IMAGE=autooffer-jre-base:26-alpine .

    # 3. Clean up dangling images and old build cache
    docker image prune -f
    docker builder prune -f --keep-storage 2GB

---

## 2. Container Architecture & Network Isolation

                        +-----------------------------+
                        |      app-public (bridge)    |
                        |  :8080 -> app               |
                        |  :3000 -> grafana           |
                        +--------------+--------------+
                                       |
               +-----------------------+-----------------------+
               |                                               |
    +----------v-----------+                       +-----------v-----------+
    | db-internal          |                       | monitoring-internal   |
    | (internal: true)     |                       | (internal: true)      |
    |                      |                       |                       |
    | - autooffer-postgres |                       | - autooffer-prometheus|
    | - autooffer-clickhouse                       | - autooffer-alertmgr  |
    | - autooffer-redis    |                       | - autooffer-loki      |
    | - autooffer-server   |                       | - autooffer-promtail  |
    +----------------------+                       | - autooffer-grafana   |
                                                   | - autooffer-server    |
                                                   +-----------------------+

- `db-internal` (`internal: true`): Isolates PostgreSQL, ClickHouse, and Redis from external access and from monitoring tools.
- `monitoring-internal` (`internal: true`): Isolates Prometheus, Alertmanager, Loki, Promtail, and Grafana traffic from database containers.
- `app-public`: Exposes only the API (`8080`) and Grafana (`3000`) to the host.

---

## 3. Build Pipeline & Layer Caching Strategy

    Dockerfile.base (rebuilt only when Dockerfile.base changes)
      |-- Stage jre-builder (eclipse-temurin:26-jdk-alpine) -> jlink minimal Java 26 JRE
      +-- Stage runtime     (alpine:3.21)                   -> autooffer-jre-base:26-alpine

    Dockerfile (multi-stage, BuildKit cache mounts)
      |-- Stage builder (eclipse-temurin:26-jdk-alpine)
      |     1. COPY gradlew, gradle/, build.gradle, settings.gradle (rarely changes)
      |     2. RUN --mount=type=cache,target=/root/.gradle ./gradlew dependencies
      |     3. COPY main/ (changes frequently)
      |     4. RUN --mount=type=cache,target=/root/.gradle ./gradlew bootJar -x test
      |     5. Extract Spring Boot layers (-Djarmode=tools extract --layers --launcher)
      +-- Stage runtime (FROM ${RUNTIME_BASE_IMAGE:-jre-base}, USER 1001:1001)
            6. COPY dependencies/             (third-party JARs, cached across code edits)
            7. COPY spring-boot-loader/       (Spring launcher, cached)
            8. COPY snapshot-dependencies/    (snapshot JARs, cached)
            9. COPY application/              (~1-2 MB compiled classes, rebuilt on edits)

Why this is fast and secure:
- Changing application Java code invalidates **only** step 3–9, reusing the BuildKit `/root/.gradle` cache and the `dependencies/` Docker layer.
- When source files are unchanged, Docker BuildKit caches all stages and skips rebuilds automatically (`~3s` cache verification).
- Prebuilding `Dockerfile.base` as `autooffer-jre-base:26-alpine` lets `Dockerfile` skip JRE construction completely via `RUNTIME_BASE_IMAGE`.
- No build tools (`javac`, Gradle, `apt`, `curl`, tests, `.env`, `secrets/`) enter the final runtime image.

---

## 4. Image Descriptions

| Image | Purpose & Functionality | Base Image & Rationale | Final Size | Main Optimizations |
|---|---|---|---:|---|
| `autooffer-jre-base:26-alpine` | Reusable minimal Java 26 runtime base with non-root user & TLS certs | `alpine:3.21` + `eclipse-temurin:26-jdk-alpine` (`jlink`) — tiny musl Linux footprint | Base for `289 MB` app | Custom `jlink` JRE (`--strip-debug --no-man-pages --no-header-files --compress=zip-6`), non-root `appuser` (1001) |
| `autooffer-server:0.1.0` | Runs AutoOffer REST API, Liquibase migrations & ClickHouse ETL | `autooffer-jre-base:26-alpine` (or internal `jre-base` stage) | **289 MB** *(was 668 MB)* | Multi-stage build, `jlink` JRE, Spring Boot layered extraction (`-Djarmode=tools`), BuildKit Gradle cache mount, trimmed `.dockerignore`, built-in `wget` healthcheck, tuned JVM flags |
| `pgvector/pgvector:pg16` | OLTP public vacancy/selector registry, least-privilege RBAC & HNSW RAG vector store | Official `pgvector/pgvector:pg16` — PostgreSQL 16 with `vector` extension & secret support | 428 MB | `pgvector` HNSW support, tuned `shared_buffers=48MB`, `work_mem=2MB` |
| `clickhouse/clickhouse-server:24.8-alpine` | OLAP warehouse for salary medians & skill-demand data marts | Official `clickhouse-server:24.8-alpine` — Alpine columnar engine | 677 MB | Alpine variant, schema & materialized views initialized on boot |
| `redis:7.4-alpine` | Distributed TTL cache (`whitelist`, `selectors`, `dictionaries`, `hotwords`) | Official `redis:7.4-alpine` — minimal memory footprint | 58 MB | Ephemeral LRU cache (`--maxmemory 48mb --save "" --appendonly no`) |
| `prom/prometheus:v2.54.1` | Scrapes `/actuator/prometheus` and evaluates alert rules | Official `prom/prometheus:v2.54.1` — pinned release with BusyBox `wget` | 386 MB | 3-day TSDB retention |
| `prom/alertmanager:v0.27.0` | Deduplicates, groups, and routes Prometheus alerts | Official `prom/alertmanager:v0.27.0` — pinned lightweight router | 106 MB | Minimal config & memory cap (`48M`) |
| `grafana/loki:3.1.0` | Centralized structured log aggregation store | Official `grafana/loki:3.1.0` — pinned Alpine release | 113 MB | Local filesystem TSDB chunks |
| `grafana/promtail:3.1.0` | Tails Docker stdout JSON logs and ships them to Loki | Official `grafana/promtail:3.1.0` — pinned release | 260 MB | Filtered via `docker_sd_configs` to `autooffer-*` containers only |
| `grafana/grafana:11.2.0` | Unified dashboards over Prometheus metrics & Loki logs | Official `grafana/grafana:11.2.0` — pinned Alpine release | 635 MB | Auto-provisioned datasources & `autooffer-overview.json` dashboard |

---

## 5. Container Descriptions

| Container | Role | Ports (Ext:Int) | Volumes | Healthcheck Strategy | Limits (CPU / RAM) |
|---|---|---|---|---|---|
| `autooffer-server` | Spring Boot REST API, Liquibase migrations, ClickHouse ETL | `8080:8080` (`5005:5005` dev) | None (stateless) | `wget` `/actuator/health/liveness` (30s) | `1.0` / `384M` |
| `autooffer-postgres` | OLTP PostgreSQL registry & RBAC roles | `5432:5432` (dev) | `pg_data`, `./docker/postgres/init` | `pg_isready` (10s) | `0.75` / `256M` |
| `autooffer-clickhouse` | OLAP analytical warehouse | `8123:8123` (dev) | `ch_data`, `./docker/clickhouse/init` | `wget` `/ping` (10s) | `0.75` / `640M` |
| `autooffer-redis` | Distributed API response cache | `6379:6379` (dev) | None (LRU ephemeral) | `redis-cli ping` (10s) | `0.25` / `64M` |
| `autooffer-prometheus` | Metrics scraping & alert rules | Internal `9090` | `prom_data`, `./docker/prometheus/*` | `wget` `/-/healthy` (15s) | `0.25` / `160M` |
| `autooffer-alertmanager` | Alert grouping & webhook dispatch | Internal `9093` | `./docker/alertmanager/*` | `wget` `/-/healthy` (15s) | `0.15` / `48M` |
| `autooffer-loki` | Centralized log aggregation | Internal `3100` | `loki_data`, `./docker/loki/*` | `/ready` probe (15s) | `0.25` / `160M` |
| `autooffer-promtail` | Docker JSON log collector | Internal `9080` | `promtail-config.yml`, `docker.sock` | `/ready` probe (15s) | `0.15` / `64M` |
| `autooffer-grafana` | Metrics & log dashboards | `3000:3000` | `grafana_data`, provisioning | `wget` `/api/health` (15s) | `0.25` / `160M` |

---

## 6. Environment Variables Reference

| Variable | Required In | Description |
|---|---|---|
| `APP_IMAGE` | All | Backend image name & tag (default `autooffer-server:0.1.0`) |
| `RUNTIME_BASE_IMAGE` | Build | Set to `autooffer-jre-base:26-alpine` to reuse prebuilt custom JRE base |
| `SERVER_PORT` | All | Host HTTP port mapped to container `8080` (default `8080`) |
| `SPRING_PROFILES_ACTIVE` | All | `local` (dev SQL/plain logs + Swagger) or `prod` (JSON logs, Swagger disabled) |
| `SPRING_CACHE_TYPE` | `prod-lite` | `redis` (default) or `simple` (in-memory cache without Redis) |
| `APP_ETL_ENABLED` | `prod-lite` | `true` (default) or `false` to disable ClickHouse ETL |
| `MANAGEMENT_HEALTH_REDIS_ENABLED` | `prod-lite` | `false` disables Redis health indicator when Redis is omitted |
| `DB_HOST`, `DB_PORT`, `DB_NAME` | All | PostgreSQL connection target (`postgres`, `5432`, `autooffer_db`) |
| `DB_SUPERUSER`, `DB_SUPERUSER_PASSWORD` | All | Init-only PostgreSQL superuser (or `POSTGRES_PASSWORD_FILE` in prod) |
| `DB_MIGRATOR_USER`, `DB_MIGRATOR_PASSWORD` | All | Liquibase DDL migrator role (or `DB_MIGRATOR_PASSWORD_FILE` in prod) |
| `DB_APP_USER`, `DB_APP_PASSWORD` | All | Least-privilege runtime DB user (or `DB_APP_PASSWORD_FILE` in prod) |
| `REDIS_HOST`, `REDIS_PORT` | Full | Redis cache host/port (`redis`, `6379`) |
| `JWT_SECRET`, `JWT_EXPIRATION_MS` | All | Admin HS256 JWT signing key (>= 32 chars) & TTL (`86400000` ms) |
| `DEVICE_TOKEN_PEPPER` | All | HMAC-SHA-256 pepper for pseudonymous device bearer tokens |
| `CH_URL`, `CH_DB`, `CH_USER`, `CH_PASSWORD` | Full | ClickHouse HTTP endpoint (`http://clickhouse:8123`) & ETL credentials |
| `SERVER_BIND_IP` | `prod-lite` | Host bind IP for exposed API port (default `127.0.0.1` in `prod-lite`) |
| `TEST_DB_NAME` | `test` | Isolated test database name (`autooffer_test_db`) |
| `JAVA_OPTS` | All | JVM heap/GC/metaspace flags (`-XX:+UseSerialGC`, JDWP `:5005` in dev override) |
| `APP_CORS_ALLOWED_ORIGINS` | All | Comma-separated CORS origin patterns (`localhost`, `127.0.0.1`, GitHub Pages, `chrome-extension://*`) |
| `AI_ENABLED` | All | Enables or disables backend AI task orchestration (`true`/`false`) |
| `LLM_PRIMARY_PROVIDER`, `LLM_PRIMARY_MODEL`, `LLM_PRIMARY_URL`, `LLM_API_KEY` | AI | Primary reasoning LLM endpoint and server-owned API key |
| `LLM_FAST_PROVIDER`, `LLM_FAST_MODEL`, `LLM_FAST_URL`, `LLM_FAST_API_KEY` | AI | Fast/cost-efficient LLM for context compression and routine selector triage |
| `LLM_FALLBACK_PROVIDER`, `LLM_FALLBACK_MODEL`, `LLM_FALLBACK_URL`, `LLM_FALLBACK_API_KEY` | AI | Automatic failover provider (e.g., local Ollama `llama3.2` or secondary HTTPS LLM) |
| `LLM_EMBEDDING_MODEL`, `LLM_EMBEDDING_URL` | AI / RAG | Embedding model & endpoint for `pgvector(1536)` Markdown KB search |
| `AI_RATE_LIMIT_PER_MIN`, `AI_TIMEOUT_MS`, `AI_KB_EXTERNAL_DIR` | AI / RAG | Per-device request rate limit (`20`), LLM HTTP timeout (`25000` ms), optional external `.md` KB folder |
| `POSTGRES_PASSWORD_FILE`, `DB_MIGRATOR_PASSWORD_FILE`, `DB_APP_PASSWORD_FILE` | `prod`, `prod-lite` | Docker Secret paths (`/run/secrets/*`) injected safely instead of plaintext env vars |
| `JWT_SECRET_FILE`, `DEVICE_TOKEN_PEPPER_FILE`, `CH_PASSWORD_FILE`, `GF_SECURITY_ADMIN_PASSWORD__FILE`, `LLM_API_KEY_FILE` | `prod`, `prod-lite` | Docker Secret paths (`/run/secrets/*`) for JWT, device HMAC pepper, ClickHouse, Grafana & LLM key |
| `GRAFANA_PORT`, `GRAFANA_ADMIN_USER`, `GRAFANA_ADMIN_PASSWORD` | Full | Grafana host port (`3000`) & admin credentials (required in Compose without default password) |

---

## 7. Measured Benchmark Metrics (Before vs After Optimization)

Measured on Windows Docker Desktop (`docker compose build --no-cache`, `docker compose down -v && docker compose up -d`, `docker stats --no-stream`):

### Build, Size & Startup Summary

| Metric | Before (Ubuntu JRE + Fat JAR) | After: Full Stack (9 containers) | After: Prod-Lite (2 containers) | Delta |
|---|---:|---:|---:|---|
| **App Image Size (`autooffer-server:0.1.0`)** | 668 MB | **289 MB** | **289 MB** | **-56.7%** |
| **Cold Build Time (`--no-cache`)** | 73.34 s | 74.45 s | 73.45 s | ~Same (now layered + Alpine `jlink`) |
| **Warm Build Time (cached)** | 1.56 s | 4.27 s | 3.07 s | Layer cache hit when unchanged |
| **Stack Cold Start Time (fresh DB)** | 44.39 s *(4/9 healthchecks)* | 61.08 s *(all 9/9 healthy)* | **27.67 s** *(2/2 healthy)* | **-37.7%** (`prod-lite`) |
| **Container Healthchecks** | 4 / 9 | **9 / 9** | **2 / 2** | 100% coverage |
| **App Runtime RAM (`autooffer-server`)** | 359.6 MiB (93.66%) | 330.8 MiB (86.15%) | **310.4 MiB (80.83%)** | **-49.2 MiB** (`prod-lite`) |
| **Total Stack Runtime RAM** | 748.74 MiB | 722.99 MiB | **344.63 MiB** | **-54.0%** (`prod-lite`) |

### Per-Container Runtime Resource Breakdown (`docker stats --no-stream`)

| Container | Before (RAM / Limit) | After Full (RAM / Limit) | After Prod-Lite (RAM / Limit) |
|---|---:|---:|---:|
| `autooffer-server` | 359.6 MiB / 384 MiB (93.66%) | 330.8 MiB / 384 MiB (86.15%) | 310.4 MiB / 384 MiB (80.83%) |
| `autooffer-postgres` | 40.37 MiB / 256 MiB (15.77%) | 37.26 MiB / 256 MiB (14.56%) | 34.23 MiB / 256 MiB (13.37%) |
| `autooffer-clickhouse` | 171.2 MiB / 384 MiB (44.59%) | 147.5 MiB / 384 MiB (38.41%) | — |
| `autooffer-redis` | 5.45 MiB / 64 MiB (8.52%) | 4.60 MiB / 64 MiB (7.19%) | — |
| `autooffer-grafana` | 64.49 MiB / 160 MiB (40.31%) | 92.00 MiB / 160 MiB (57.50%) | — |
| `autooffer-loki` | 35.05 MiB / 160 MiB (21.91%) | 37.99 MiB / 160 MiB (23.75%) | — |
| `autooffer-promtail` | 33.27 MiB / 64 MiB (51.98%) | 32.75 MiB / 64 MiB (51.18%) | — |
| `autooffer-prometheus` | 24.88 MiB / 160 MiB (15.55%) | 24.62 MiB / 160 MiB (15.39%) | — |
| `autooffer-alertmanager` | 14.43 MiB / 48 MiB (30.05%) | 15.47 MiB / 48 MiB (32.23%) | — |

---

## 8. Criteria Traceability Matrix (ADR: `../../docs/02-technical/containers.md`)

| Criterion Requirement | Implementation (File / Directory) | How to Verify |
|---|---|---|
| Separate `Dockerfile`, custom base image, multi-stage build, non-root `USER`, `EXPOSE`, pinned tags | `src/server/AutoOffer/Dockerfile`, `src/server/AutoOffer/Dockerfile.base` | `docker build -f Dockerfile.base -t autooffer-jre-base:26-alpine . && docker build -f Dockerfile -t autooffer-server:0.1.0 .` |
| Exclude unnecessary files & caches (`.dockerignore` + BuildKit cache mount) | `src/server/AutoOffer/.dockerignore`, `src/server/AutoOffer/Dockerfile` | `docker image ls autooffer-server:0.1.0` (`289 MB` vs `668 MB` before optimization) |
| Layer caching, CI conditional caching & old image cleanup | `src/server/AutoOffer/Dockerfile`, `.github/workflows/ci-cd.yml` | Re-run `docker compose build app` (~3–4 s) and inspect `build-scan-and-push` in `ci-cd.yml` |
| Local Compose stack, isolated networks, persistent volumes, `.env` / `.env.example` | `src/server/AutoOffer/docker-compose.yml`, `src/server/AutoOffer/.env.example` | `cp .env.example .env && docker compose up -d && docker compose ps` |
| Separate `dev`/`test`/`prod`/`prod-lite` Compose configs & Docker Secrets | `docker-compose.override.yml`, `docker-compose.test.yml`, `docker-compose.prod.yml`, `docker-compose.prod-lite.yml`, `secrets/` | `docker compose -f docker-compose.prod-lite.yml up -d` |
| Healthchecks for every container, CPU/RAM limits, graceful shutdown, restart policies | `src/server/AutoOffer/docker-compose.yml`, `main/resources/application.yaml` | `docker compose ps` (9/9 healthy in full mode, 2/2 healthy in `prod-lite`) |
| Structured JSON logging, Prometheus metrics, centralized log aggregation & debug port | `logback/production.xml`, `docker/prometheus/`, `docker/loki/`, `docker/promtail/`, `docker-compose.override.yml` | `curl http://localhost:8080/actuator/prometheus`, Grafana `:3000`, JDWP `:5005` |
| Documentation, architecture diagram, ENV table & before/after benchmark metrics | `src/server/AutoOffer/README.md`, `docs/02-technical/containers.md` | Review `src/server/AutoOffer/README.md` and `docs/02-technical/containers.md` |
