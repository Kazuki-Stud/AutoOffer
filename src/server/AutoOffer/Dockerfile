# syntax=docker/dockerfile:1
# Pass --build-arg RUNTIME_BASE_IMAGE=autooffer-jre-base:26-alpine to reuse the prebuilt custom base image
ARG RUNTIME_BASE_IMAGE=jre-base

# --- Stage 1: Build JAR & extract Spring Boot layers ---
FROM eclipse-temurin:26-jdk-alpine AS builder
WORKDIR /workspace

COPY gradlew settings.gradle build.gradle gradle.properties* ./
COPY gradle ./gradle
RUN chmod +x gradlew
RUN --mount=type=cache,target=/root/.gradle \
    ./gradlew dependencies --no-daemon --no-configuration-cache

COPY main ./main
RUN --mount=type=cache,target=/root/.gradle \
    ./gradlew bootJar --no-daemon --no-configuration-cache -x test \
    && java -Djarmode=tools -jar build/libs/*.jar extract --layers --launcher --destination extracted \
    && mkdir -p extracted/snapshot-dependencies

# --- Fallback jlink base stage (used automatically if RUNTIME_BASE_IMAGE is not prebuilt) ---
FROM eclipse-temurin:26-jdk-alpine AS jre-builder
RUN jlink \
    --add-modules java.base,java.logging,java.xml,java.sql,java.naming,java.desktop,java.management,jdk.management,java.security.jgss,java.security.sasl,java.instrument,java.net.http,java.compiler,java.scripting,jdk.net,jdk.naming.dns,jdk.unsupported,jdk.crypto.ec,jdk.jdwp.agent \
    --strip-debug \
    --no-man-pages \
    --no-header-files \
    --compress=zip-6 \
    --output /opt/jre-minimal

FROM alpine:3.21 AS jre-base
RUN apk upgrade --no-cache \
    && apk add --no-cache ca-certificates tzdata \
    && addgroup -g 1001 -S appgroup \
    && adduser -u 1001 -S -G appgroup -H -s /sbin/nologin appuser
ENV JAVA_HOME=/opt/jre-minimal
ENV PATH="${JAVA_HOME}/bin:${PATH}"
COPY --from=jre-builder /opt/jre-minimal /opt/jre-minimal
WORKDIR /app

# --- Stage 2: Minimal Alpine Runtime ---
FROM ${RUNTIME_BASE_IMAGE} AS runtime

WORKDIR /app
COPY --from=builder --chown=1001:1001 /workspace/extracted/dependencies/ ./
COPY --from=builder --chown=1001:1001 /workspace/extracted/spring-boot-loader/ ./
COPY --from=builder --chown=1001:1001 /workspace/extracted/snapshot-dependencies/ ./
COPY --from=builder --chown=1001:1001 /workspace/extracted/application/ ./

USER 1001:1001
EXPOSE 8080

ENV JAVA_OPTS="-XX:MaxRAMPercentage=40.0 -XX:MaxMetaspaceSize=160m -XX:ReservedCodeCacheSize=32m -XX:MaxDirectMemorySize=32m -XX:+UseSerialGC -Xss256k -XX:+ExitOnOutOfMemoryError -Djava.security.egd=file:/dev/urandom"

HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
    CMD wget -q -O /dev/null http://localhost:8080/actuator/health/readiness || exit 1

ENTRYPOINT ["sh", "-c", "for v in DB_APP_PASSWORD DB_MIGRATOR_PASSWORD JWT_SECRET DEVICE_TOKEN_PEPPER CH_PASSWORD LLM_API_KEY LLM_FAST_API_KEY LLM_FALLBACK_API_KEY; do eval fp=\\${${v}_FILE:-}; if [ -n \"$fp\" ] && [ -f \"$fp\" ]; then export \"$v=$(tr -d '\\r\\n' < \"$fp\")\"; fi; done; exec java $JAVA_OPTS org.springframework.boot.loader.launch.JarLauncher"]