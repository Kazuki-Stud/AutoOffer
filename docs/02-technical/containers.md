# Criterion: Containerization

## Architecture Decision Record

### Context

AutoOffer's central backend is a multi-service system consisting of a Spring Boot 4 / Java 26 REST API (with Liquibase migrations and incremental ETL), a PostgreSQL OLTP database with column-level RBAC, a ClickHouse OLAP analytics warehouse, a Redis response cache, and a full observability stack (Prometheus, Alertmanager, Loki, Promtail, Grafana).

Running and evaluating this stack manually across developer machines and production hosts creates three key engineering constraints:
1. **Reproducibility:** A clean machine must start the entire stack (or a minimal production subset) with deterministic database initialization, migrations, and pinned software versions.
2. **Resource Footprint:** Default JVM/Ubuntu JRE containers consumed **668 MB** on disk and **359.6 MiB / 384 MiB (93.66%)** RAM at idle—dangerously close to OOMKilled inside constrained containers.
3. **Security & Isolation:** Credentials must never be baked into images or committed to Git; runtime containers must run as non-root users with strict network segmentation between public endpoints, databases, and monitoring tools; and an optional lightweight production mode (`postgres` + `app` only) is needed for minimal-footprint deployments.

---

### Decision

We containerized the entire backend and observability stack using **multi-stage Dockerfiles** on **Alpine Linux 3.21 + a custom `jlink` Java 26 JRE base image (`Dockerfile.base`)**, **Spring Boot layered JAR extraction (`-Djarmode=tools`)**, **BuildKit cache mounts**, **three isolated Docker networks** (`db-internal`, `monitoring-internal`, `app-public`), **healthchecks and resource limits on every container**, **environment-specific Compose overlays** (`override`/`test`/`prod`/`prod-lite`), **Docker secrets (`/run/secrets/*`)**, and a **GitHub Actions CI/CD build, Trivy scan & prune pipeline** (`.github/workflows/ci-cd.yml`).

---

### Alternatives Considered

| Alternative | Pros | Cons | Why Not Chosen |
|---|---|---|---|
| **Single-stage `eclipse-temurin:26-jdk` image** | Simplest Dockerfile; zero layer/module tuning | ~800+ MB image with compiler/tools inside runtime; slow rebuilds; poor security surface | Violates image-size optimization and no-build-tools-in-runtime rules |
| **Standard `eclipse-temurin:26-jre` (Ubuntu) + fat JAR** | Works out of the box without `jlink` module curation | **668 MB** image size; `apt-get` overhead; **359.6 MiB (93.66%)** idle RAM near OOM | Baseline measurement proved unacceptable image bloat and OOM risk |
| **Google Distroless (`gcr.io/distroless/base-debian12`)** | Minimal OS attack surface (no shell/package manager) | Requires spawning a second JVM (~60 MiB RAM spike) for `HEALTHCHECK` or adding a separate static healthcheck binary | Alpine 3.21 + built-in BusyBox `wget` gives 0 MB extra healthcheck cost and negligible memory spike |
| **Strip Redis/ClickHouse/Prometheus/Logstash from code** | Slightly lower RAM & fewer containers | Breaks Prometheus metrics, structured JSON logs, Redis TTL caching, and ClickHouse OLAP endpoints | Directly violates `Containers.txt` monitoring/logging requirements; solved cleanly via `docker-compose.prod-lite.yml` runtime flags instead |

---

### Consequences

**Positive:**
- Backend image size dropped by **56.7%** (`668 MB` -> **`289 MB`**) using a reusable custom `jlink` Alpine JRE (`Dockerfile.base`).
- `autooffer-server` idle memory dropped from **359.6 MiB (93.66%)** to **330.8 MiB (86.15%)** in full dev mode and **310.4 MiB (80.83%)** in `prod-lite` (no OOM risk).
- Lightweight `prod-lite` mode (`postgres` + `app` only) boots in **27.67 s** (-37.7%) using **344.63 MiB** total RAM (-54.0% vs baseline **748.74 MiB**).
- All **9/9** full-stack containers and **2/2** `prod-lite` containers have verified healthchecks, CPU/RAM limits, non-root execution (app UID `1001`), and isolated internal networks.

**Negative:**
- Custom `jlink` JRE requires maintaining an explicit `--add-modules` list when adding new JDK-module-dependent libraries (e.g., `jdk.net` for Netty/Lettuce, `java.compiler` for Spring AOT).
- Adding healthchecks and sequential `depends_on: condition: service_healthy` across all 9 services increased full-stack cold-start measurement from `44.39 s` (when only 4/9 containers were checked) to `61.08 s` (waiting for Loki ring warmup + Prometheus + Grafana provisioning).

**Neutral:**
- Production secret files (`secrets/*.txt`) must be created on the host before launching `docker-compose.prod.yml` or `docker-compose.prod-lite.yml`, while local dev continues using `.env` seamlessly.

---

### Implementation Details

#### Project Structure

    AutoOffer/
    ├── .github/workflows/
    │   └── ci-cd.yml                     # CI/CD: Gradle tests, Trivy scan, GHA Buildx cache, GHCR push & prune
    ├── docs/
    │   ├── api/openapi.yaml              # API specification
    │   └── 02-technical/
    │       └── containers.md             # This ADR & containerization rubric evidence
    └── src/server/AutoOffer/
        ├── Dockerfile.base               # Custom Alpine 3.21 + jlink Java 26 JRE base image
        ├── Dockerfile                    # Multi-stage app build (BuildKit cache + layered JAR + secrets)
        ├── .dockerignore                 # Excludes .git, build/, test/, docker/, .env*, *.md, *.yml
        ├── .env.example                  # Sample environment variables template
        ├── README.md                     # Launch guide, ENV reference, image/container specs & metrics
        ├── docker-compose.yml            # Full 9-service base stack (networks, volumes, healthchecks, limits)
        ├── docker-compose.override.yml   # Local dev overlay (DB/CH/Redis ports + JDWP debug :5005)
        ├── docker-compose.test.yml       # Isolated test environment overlay
        ├── docker-compose.prod.yml       # Full 9-service prod overlay (Docker secrets, JSON logs)
        ├── docker-compose.prod-lite.yml  # Lightweight 2-service prod stack (PostgreSQL + API only)
        ├── secrets/                      # Gitignored Docker secret mount directory + README
        └── docker/
            ├── postgres/init/            # Least-privilege DB role initialization (supports *_FILE secrets)
            ├── clickhouse/               # OLAP schema & listen config
            ├── prometheus/               # Scrape config & alert rules
            ├── alertmanager/             # Alert routing config
            ├── loki/                     # Log storage config
            ├── promtail/                 # Docker JSON log scraper
            └── grafana/provisioning/     # Auto-provisioned datasources & overview dashboard

#### Key Implementation Decisions

| Decision | Rationale |
|---|---|
| **`Dockerfile.base` + `ARG RUNTIME_BASE_IMAGE=jre-base`** | Prebuilding `autooffer-jre-base:26-alpine` avoids rebuilding the `jlink` JRE on app builds, while the internal `jre-base` fallback stage guarantees `docker compose up` still works out of the box on a fresh clone. |
| **Spring Boot `-Djarmode=tools` layer extraction** | Splits `dependencies/`, `spring-boot-loader/`, `snapshot-dependencies/`, and `application/` so code edits only rebuild the ~1–2 MB `application/` layer. |
| **Alpine `wget` healthcheck instead of `curl` or a 2nd JVM** | BusyBox `wget` is built into `alpine:3.21` at 0 MB image cost and avoids spawning a second ~60 MiB JVM every 30s inside a `384 MiB` container. |
| **`*_FILE` secret loading in `Dockerfile` entrypoint & `01-init-roles.sh`** | Enables standard Docker secrets (`/run/secrets/*`) across `postgres`, `clickhouse`, `grafana`, and Spring Boot without baking credentials into images or env vars. |
| **`prod-lite` via runtime flags (`SPRING_CACHE_TYPE=simple`, `APP_ETL_ENABLED=false`)** | Runs only 2 containers (`postgres` + `app`) in lightweight production without maintaining a separate codebase or removing Redis/ClickHouse/Prometheus features from full mode. |

#### Code Examples

Multi-stage `Dockerfile` layer separation and secret-aware `exec` entrypoint (PID 1 for `SIGTERM` graceful shutdown):

    # Stage 1: Gradle BuildKit cache + Spring Boot layer extraction
    RUN --mount=type=cache,target=/root/.gradle \
        ./gradlew bootJar --no-daemon --no-configuration-cache -x test \
        && java -Djarmode=tools -jar build/libs/*.jar extract --layers --launcher --destination extracted

    # Stage 2: Non-root Alpine + jlink runtime
    USER 1001:1001
    ENV JAVA_OPTS="-XX:MaxRAMPercentage=40.0 -XX:MaxMetaspaceSize=160m -XX:ReservedCodeCacheSize=32m -XX:MaxDirectMemorySize=32m -XX:+UseSerialGC -Xss256k -XX:+ExitOnOutOfMemoryError -Djava.security.egd=file:/dev/urandom"
    HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
        CMD wget -q -O /dev/null http://localhost:8080/actuator/health/readiness || exit 1
    ENTRYPOINT ["sh", "-c", "for v in DB_APP_PASSWORD DB_MIGRATOR_PASSWORD JWT_SECRET DEVICE_TOKEN_PEPPER CH_PASSWORD LLM_API_KEY LLM_FAST_API_KEY LLM_FALLBACK_API_KEY; do eval fp=\\${${v}_FILE:-}; if [ -n \"$fp\" ] && [ -f \"$fp\" ]; then export \"$v=$(tr -d '\\r\\n' < \"$fp\")\"; fi; done; exec java $JAVA_OPTS org.springframework.boot.loader.launch.JarLauncher"]

#### Diagrams

Network segmentation and container service-interaction flow (`autooffer-server` bridges `app-public`, `db-internal`, and `monitoring-internal`):

                        +-----------------------------+
                        |      app-public (bridge)    |
                        |  :8080 -> app               |
                        |  :3000 -> grafana           |
                        +------+---------------+------+
                               |               |
                               v               v
    +----------------------------------+   +-----------------------------------------+
    |        autooffer-server          |   |           monitoring-internal           |
    |  Alpine jlink JRE 26 (289 MB)    |   |             (internal: true)            |
    |  Connected to all 3 networks     |   |                                         |
    +---+--------------+-----------+---+   |  prometheus --(scrapes /actuator)--> app|
        |              |           |       |  prometheus --(alerts.yml)--> alertmgr  |
        | SQL/JDBC     | HTTP/8123 | RESP  |  promtail   --(docker.sock)-> loki      |
        v              v           v       |  grafana    --(queries)-----> prom+loki |
    +----------------------------------+   +-----------------------------------------+
    |    db-internal (internal: true)  |
    |  - autooffer-postgres (pgvector) |
    |  - autooffer-clickhouse (24.8)   |
    |  - autooffer-redis (7.4)         |
    +----------------------------------+

Full build pipeline, caching flow, and measured metrics are documented in `src/server/AutoOffer/README.md` (Sections 3 & 7).

---

### Requirements Checklist

| # | Requirement | Status | Evidence / Notes |
|---:|---|---:|---|
| 1 | Separate Dockerfile per service & multi-stage build | ✅ | `src/server/AutoOffer/Dockerfile` (`builder` -> `runtime`), `Dockerfile.base` |
| 2 | Correct layer ordering & `.dockerignore` | ✅ | `Dockerfile` copies `gradlew`/`build.gradle` before `main/` + 4 Spring Boot layers; `.dockerignore` excludes `.git`, `test/`, `build/`, `.env*`, `docker/` |
| 3 | ENV configuration, `.env.example`, persistent volumes, `EXPOSE` | ✅ | `.env.example`, `EXPOSE 8080`, named volumes `pg_data`, `ch_data`, `prom_data`, `loki_data`, `grafana_data` |
| 4 | Size optimization (`<1 GB`), non-root `USER`, pinned versions | ✅ | **289 MB** backend image (down from 668 MB), `USER 1001:1001`, pinned tags across all 9 services |
| 5 | `docker-compose.yml` starts full stack with `depends_on` & networks | ✅ | `docker-compose.yml` (`condition: service_healthy`, `db-internal`, `monitoring-internal`, `app-public`) |
| 6 | Documentation (launch guide, image/container specs, ENV list, diagram, min CPU/RAM) | ✅ | `src/server/AutoOffer/README.md` (Sections 1–8) |
| 7 | Custom base image, Alpine base, layer caching documented | ✅ | `Dockerfile.base` (`alpine:3.21` + `jlink`), documented in `README.md` Section 3 |
| 8 | Conditional caching & build pipeline with old image cleanup | ✅ | `.github/workflows/ci-cd.yml` (GHA Buildx cache + `docker image prune -f` + `docker builder prune -f`) |
| 9 | Healthcheck, CPU/RAM limits, restart policy, graceful shutdown, JSON logs | ✅ | All 9/9 containers `(healthy)`, `deploy.resources.limits`, `restart: unless-stopped`, `exec java` + `stop_grace_period: 25s`, `LogstashEncoder` |
| 10 | Separate `dev`/`test`/`prod` compose files, overrides, secrets, network isolation | ✅ | `docker-compose.override.yml`, `test.yml`, `prod.yml`, `prod-lite.yml`, `/run/secrets/*`, 2 `internal: true` networks |
| 11 | Prometheus metrics, centralized logging (Loki), debug mode, container metrics | ✅ | `/actuator/prometheus`, Promtail -> Loki -> Grafana, JDWP `:5005` in `override.yml`, measured `docker stats` metrics in `README.md` |
| 12 | Metrics: build time, image size before/after, cold start, runtime CPU/RAM | ✅ | `README.md` Section 7 (`668 MB -> 289 MB`, `prod-lite` cold start `27.67 s`, RAM `748.74 MiB -> 344.63 MiB`) |

Legend: ✅ Fully implemented | ⚠️ Partially implemented | ❌ Not implemented

---

### Known Limitations

| Limitation | Impact | Potential Solution |
|---|---|---|
| **Static `jlink` module list in `Dockerfile.base`** | Adding a future library that depends on an unlisted JDK module (e.g., `java.rmi`) would fail at runtime until added to `--add-modules`. | Run `jdeps` during CI review when updating `build.gradle` dependencies, or fall back to full `eclipse-temurin:26-jre-alpine`. |
| **Host cgroup metrics in Prometheus** | Prometheus scrapes JVM/HTTP/Hikari metrics from Spring Boot, while OS-level container CPU/RAM metrics are captured via `docker stats` rather than a live Prometheus exporter. | Optionally add `cAdvisor` as a monitoring profile service on Linux hosts. |
| **Promtail mounts `/var/run/docker.sock`** | Requires read-only Docker socket access to discover `autooffer-*` container logs on the host. | Run Promtail behind a restricted Docker socket proxy (`tecnativa/docker-socket-proxy`) in multi-tenant environments. |
| **Client PWA & browser extension are not containerized** | `src/client/pwa` is deployed as static assets to GitHub Pages (`.github/workflows/static.yml`) and `src/client/extension` runs directly in the browser—no server runtime container is needed. | If self-hosting the PWA outside GitHub Pages is ever required, serve `dist/` with a minimal `nginx:alpine` container. |

---

### References

- [AutoOffer Containerization README](../../src/server/AutoOffer/README.md)
- [AutoOffer Base & App Dockerfiles](../../src/server/AutoOffer/Dockerfile) | [Custom JRE Base](../../src/server/AutoOffer/Dockerfile.base)
- [Compose Stack](../../src/server/AutoOffer/docker-compose.yml) | [Prod-Lite Stack](../../src/server/AutoOffer/docker-compose.prod-lite.yml)
- [CI/CD Build, Scan & Prune Workflow](../../.github/workflows/ci-cd.yml)
- [Spring Boot Container Images & Layered JARs](https://docs.spring.io/spring-boot/reference/packaging/container-images/dockerfiles.html)
- [Docker Compose Secrets Specification](https://docs.docker.com/compose/how-tos/use-secrets/)
