# Stage 1: Build the application
FROM eclipse-temurin:21-jdk AS builder
WORKDIR /app

COPY gradle gradle
COPY gradlew .
COPY build.gradle .
COPY settings.gradle .

RUN chmod +x ./gradlew
RUN ./gradlew dependencies --no-daemon

COPY src src
RUN ./gradlew bootJar --no-daemon && \
    find build/libs -name "*.jar" ! -name "*plain.jar" -exec cp {} /app/application.jar \;

# Stage 2: Minimal runtime image
FROM eclipse-temurin:21-jre
WORKDIR /app

RUN groupadd -r spring && useradd -r -g spring spring

COPY --from=builder /app/application.jar app.jar
RUN chown spring:spring app.jar

USER spring:spring

EXPOSE 8083

ENV JAVA_OPTS="-XX:+UseZGC -XX:+ZGenerational -Xmx384m"

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD curl -fsS http://localhost:8083/actuator/health || exit 1

ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar app.jar"]
