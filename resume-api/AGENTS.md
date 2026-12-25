<!-- Verified 2026-12-25 against c9977aa. -->

# resume-api

Resume generation and PDF export API. Java 21, Spring Boot 3.3.0, Flying Saucer (`flying-saucer-pdf:10.3.0`), Everit JSON Schema, SpringDoc OpenAPI, PostgreSQL.

## Where things are

- CI/CD deployment: `.github/workflows/deploy-render.yml` and `docs/render-setup.md`.
- MVP & v2 plans: `docs/specs/resume_api_mvp_plan.md`, `docs/resume-api-v2-features.md`.

## Running and verifying

- Test: `.\gradlew.bat test` (Windows) or `./gradlew test` (Unix).
- Build: `.\gradlew.bat build` or `./gradlew build`.
- Container port is `8080`; `docker-compose.yml` maps it to host `8082`.

## Known pitfalls

- `.github/workflows/deploy-render.yml` runs `./gradlew build -x test` — CI skips all tests, so run tests locally before pushing to `main`/`master`.
