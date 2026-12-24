# Build stage
FROM eclipse-temurin:21-jdk-jammy AS build
WORKDIR /build

# Copy gradle wrapper and config
COPY gradlew gradlew
COPY gradle gradle
COPY build.gradle build.gradle
COPY settings.gradle settings.gradle

# Make gradlew executable
RUN chmod +x gradlew
# Download dependencies
RUN --mount=type=cache,target=/root/.gradle ./gradlew dependencies

# Copy source code
COPY src src/
# Build the application
RUN --mount=type=cache,target=/root/.gradle \
    --mount=type=cache,target=/build/.gradle \
    ./gradlew bootJar -x test --no-daemon && \
    find build/libs -name "*.jar" ! -name "*plain.jar" -exec cp {} /build/application.jar \;

# Runtime stage
# We use the official Playwright Java image to ensure all browser OS dependencies are present.
# Distroless or Alpine would crash when trying to launch Chromium.
FROM mcr.microsoft.com/playwright/java:v1.44.0-jammy
WORKDIR /app

# Copy the built jar and grant ownership to pwuser
COPY --chown=pwuser:pwuser --from=build /build/application.jar app.jar
RUN chown -R pwuser:pwuser /app

# Run as a non-root user for security (Playwright image has a 'pwuser')
USER pwuser

ENV SPRING_BOOT_PORT=8081
EXPOSE 8081

HEALTHCHECK --interval=30s --timeout=5s --start-period=45s --retries=3 \
  CMD curl -fsS http://localhost:8081/actuator/health || exit 1

ENTRYPOINT ["java", "-jar", "app.jar"]
