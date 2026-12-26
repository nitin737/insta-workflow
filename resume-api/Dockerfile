# syntax=docker/dockerfile:1

# Stage 1: Build and extract layered JAR
FROM eclipse-temurin:21-jdk-jammy@sha256:22f88be5b263ffcbe2e2d70eeea13478a6010736146194f0bfb7f68d91d5bbf1 AS builder
WORKDIR /app

# Copy Gradle wrapper and build config first for better layer caching
COPY gradle gradle
COPY --chmod=755 gradlew .
COPY build.gradle settings.gradle ./

# Copy source code and build the executable JAR using a BuildKit Gradle cache
# Note: CI must run tests on the same commit before building/pushing this image
COPY src src
RUN --mount=type=cache,target=/root/.gradle \
    ./gradlew bootJar --no-daemon -x test && \
    find build/libs -maxdepth 1 -name "*.jar" ! -name "*plain.jar" -exec cp {} /app/application.jar \; && \
    java -Djarmode=layertools -jar /app/application.jar extract --destination /app/extracted

# Stage 2: Hardened runtime image
FROM eclipse-temurin:21-jre-jammy@sha256:c49679030e6d840bd2ec87f6f0fe4bef44f788db4b80128c2b09f71563aa1a7f

ARG VCS_REF="unknown"
ARG BUILD_VERSION="0.0.1-SNAPSHOT"
ARG SOURCE_URL=""

LABEL org.opencontainers.image.title="resume-api" \
      org.opencontainers.image.version="${BUILD_VERSION}" \
      org.opencontainers.image.revision="${VCS_REF}" \
      org.opencontainers.image.source="${SOURCE_URL}"

WORKDIR /app

# Create a non-root user with an explicit numeric UID/GID for K8s runAsNonRoot compatibility
RUN groupadd -r -g 10001 spring && \
    useradd -r -u 10001 -g 10001 -s /usr/sbin/nologin --no-create-home spring

# Install tini (PID 1 zombie reaper for pdflatex/typst child processes), required LaTeX packages,
# and pinned Typst static binary with SHA-256 verification
ARG TYPST_VERSION="0.15.1"
ARG TYPST_SHA256="a6d077d0a95eed5a2eba715b2dae06be954f624ccbf85758a03f389ded33118c"
RUN apt-get update && \
    apt-get install -y --no-install-recommends \
        ca-certificates \
        curl \
        tini \
        xz-utils \
        texlive-latex-base \
        texlive-latex-extra \
        texlive-fonts-recommended && \
    curl -fsSL "https://github.com/typst/typst/releases/download/v${TYPST_VERSION}/typst-x86_64-unknown-linux-musl.tar.xz" -o /tmp/typst.tar.xz && \
    echo "${TYPST_SHA256}  /tmp/typst.tar.xz" | sha256sum -c - && \
    tar -xJf /tmp/typst.tar.xz -C /tmp && \
    mv /tmp/typst-x86_64-unknown-linux-musl/typst /usr/local/bin/typst && \
    chmod 0755 /usr/local/bin/typst && \
    apt-get purge -y --auto-remove curl xz-utils && \
    rm -rf /var/lib/apt/lists/* /var/cache/apt/archives/* /usr/share/doc/* /usr/share/man/* /tmp/*

# Copy extracted Spring Boot layers (least-changing first).
# Keep owned by root:root (read-only to UID 10001) so the runtime user cannot modify its own bytecode.
COPY --from=builder --chown=0:0 /app/extracted/dependencies/ ./
COPY --from=builder --chown=0:0 /app/extracted/spring-boot-loader/ ./
COPY --from=builder --chown=0:0 /app/extracted/snapshot-dependencies/ ./
COPY --from=builder --chown=0:0 /app/extracted/application/ ./

# Explicit numeric UID:GID satisfies Kubernetes runAsNonRoot admission checks
USER 10001:10001

EXPOSE 8080

# Writable scratch paths for read-only rootfs deployments (mount /tmp as a size-capped tmpfs)
# JAVA_TOOL_OPTIONS avoids needing a shell wrapper to expand flags
ENV HOME=/tmp \
    TEXMFVAR=/tmp/texmf-var \
    JAVA_TOOL_OPTIONS="-XX:+UseZGC -XX:+ZGenerational -Xmx512m -XX:+ExitOnOutOfMemoryError"

# Use tini as PID 1 to reap orphaned pdflatex grandchildren and forward SIGTERM cleanly
ENTRYPOINT ["/usr/bin/tini", "--", "java", "org.springframework.boot.loader.launch.JarLauncher"]
