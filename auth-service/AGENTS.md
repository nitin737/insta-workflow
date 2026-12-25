<!-- Verified 2026-12-25 against c9977aa. -->

# auth-service

Centralized JWT, JWKS, API-key authentication, and RBAC service. Java 21, Spring Boot 3.3.0, Spring Security OAuth2 Resource Server, PostgreSQL (H2 in tests).

## Running and verifying

- Test: `.\gradlew.bat test` (Windows) or `./gradlew test` (Unix).
- Build: `.\gradlew.bat build` or `./gradlew build`.
- Default port: `8083` (`AUTH_SERVICE_PORT`).

## Conventions that differ from defaults

- Uses Spring Boot `3.3.0` (`spring-boot-starter-web`), unlike `insta-api` (`4.1.0`).
- Integration tests (`src/test/resources/application.yml`) run against H2, not PostgreSQL.
