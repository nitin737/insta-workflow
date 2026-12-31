<!-- Verified 2026-12-27 against 335d5be. -->

# insta-api

Instagram carousel generation and publishing API. Java 21, Spring Boot 4.1.0, Spring AI (`1.1.0-SNAPSHOT` Google GenAI), Playwright `1.44.0`, Cloudinary, Lombok, PostgreSQL (H2 in tests).

## Where things are

- Carousel auto-generator setup doc: `docs/carousel-auto-generator-setup.md`.
- Cloudinary setup doc: `docs/cloudinary-setup.md`.
- Multi-account & Flyway setup doc: `docs/multi-account-setup.md` (`INSTAGRAM_TOKEN_ENCRYPTION_KEY`, `INSTAGRAM_TOKEN_ENCRYPTION_KEY_VERSION`).
- Reels video pipeline setup doc: `docs/reels-video-setup.md` (`VIDEO_RENDERER_URL`, `VIDEO_RENDERER_TOKEN`, `MAX_VIDEO_UPLOAD_SIZE`).
- Automation spec: `docs/specs/automation_spec.md` (validate against code before related tasks).

## Running and verifying

- Test (full): `.\gradlew.bat test --offline` (Windows) or `./gradlew test --offline` (Unix); drop `--offline` after changing dependencies.
- Test (fast inner loop, skips `@Tag("browser")` and `@Tag("e2e")`): `.\gradlew.bat fastTest --offline` (or `./gradlew fastTest --offline`).
- Test (single class/method): `.\gradlew.bat test --offline --tests "*YourTest"` (from repo root: `.\insta-api\gradlew.bat -p insta-api test --offline --tests "*YourTest"`).
- Build: `.\gradlew.bat build` or `./gradlew build`.
- Default port: `8081` (`SPRING_BOOT_PORT`); depends on `renderer` (`RENDERER_URL`, default `http://renderer:3001`) and `auth-service` (`AUTH_JWKS_URI`).

## Conventions that differ from defaults

- Uses Spring Boot `4.1.0` with `spring-boot-starter-webmvc` / `spring-boot-starter-webmvc-test`, unlike `auth-service` and `resume-api` (`3.3.0`).
- Resolves Spring AI `1.1.0-SNAPSHOT` from `repo.spring.io/milestone` and `repo.spring.io/snapshot` — do not remove those repositories from `build.gradle`.
- Uses Flyway (`spring-boot-starter-flyway` + `flyway-database-postgresql`) with `ddl-auto=validate` and H2 `;MODE=PostgreSQL` in tests. Use `TIMESTAMP WITH TIME ZONE` in migrations (not `TIMESTAMPTZ`, which H2 rejects with `HY004`).
- Spring Boot `4.1.0` defaults MVC converters to Jackson 3 (`tools.jackson.*`), while several controllers/services parse JSON manually via Jackson 2 (`com.fasterxml.jackson.databind.ObjectMapper`).
- Spring Framework 7 removed `SimpleClientHttpRequestFactory.setBufferRequestBody(boolean)` — use `JdkClientHttpRequestFactory` (`HTTP_1_1`) for non-buffered streaming multipart uploads.
- `src/test/resources/application.properties` replaces `src/main/resources/application.properties` in `@SpringBootTest`; read `src/main/resources/application.properties` directly when asserting default placeholder bindings (matching `GenerationUploadEndpointTests`).
- StringTemplate 4 (`.st` prompts) emits platform `\r\n` on Windows; normalize `\r\n` to `\n` in tests asserting prompt character budgets.
