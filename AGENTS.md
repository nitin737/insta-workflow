<!-- Verified 2026-12-27 against 335d5be. -->

# insta-workflow

Monorepo for Instagram carousel generation, resume PDF generation, and centralized auth. Java 21 Spring Boot services (`auth-service`, `insta-api`, `resume-api`), TypeScript/React services (`carousel-maker-ui`, `renderer`), PostgreSQL/Supabase, Docker Compose. Specs and planning live in `docs/specs/`, `docs/plan/`, and `_bmad-output/`.

## Policy

- Always validate the relevant spec file (such as `docs/specs/automation_spec.md`) against the current code and check that it is in sync before proceeding with related tasks.
- For any new integration, create a setup doc at `docs/<integration-name>-setup.md` (following existing docs like `docs/cloudinary-setup.md` and `docs/auth-service-setup.md`) detailing the high-level changes made.
- Never commit `.env` or real credentials — document variables in `.env.example` (or `carousel-maker-ui/.env.example` for Vite client vars).

## Where things are

- Configuring root/Docker environment variables: see `.env.example` and `docker-compose.yml`.
- Changing `resume-api` deployment: `.github/workflows/deploy-render.yml`.
- Working in `auth-service/`: `auth-service/AGENTS.md`.
- Working in `insta-api/`: `insta-api/AGENTS.md`.
- Working in `resume-api/`: `resume-api/AGENTS.md`.
- Working in `carousel-maker-ui/`: `carousel-maker-ui/AGENTS.md` and `carousel-maker-ui/DESIGN.md`.
- Working in `renderer/`: `renderer/AGENTS.md`.
- Working in `video-renderer/`: `video-renderer/AGENTS.md` and `docs/reels-video-setup.md`.
- Reviewing PRs/diffs: `REVIEW.md`.

## Running and verifying

- Root `package.json` only holds the `supabase` devDependency — run builds, linters, and tests inside each service directory.
- Full local stack: `docker compose up --build` (requires a root `.env` copied from `.env.example`).
- Host port mapping via `docker-compose.yml`: `carousel-maker-ui` `3000:80`, `insta-api` `8081:8081`, `resume-api` `8082:8080`, `auth-service` `8083:8083`, `postgres` `5432:5432`, `video-renderer` `127.0.0.1:3002:3002` (`renderer` `3001:3001` is currently commented out; run `renderer` separately when testing variable-length `slides[]` decks or live Reels HTML rendering).
- All Java services require JDK 21 (`JavaLanguageVersion.of(21)`). On Windows PowerShell use `.\gradlew.bat`; on Unix use `./gradlew`.

## Conventions that differ from defaults

- Spring Boot versions differ by service: `auth-service` and `resume-api` use `3.3.0`; `insta-api` uses `4.1.0`. Do not copy starter names or configs blindly across services.
- React versions differ by service: `carousel-maker-ui` uses React `19` + Vite `8` + `oxlint`; `renderer` uses React `18` + Tailwind `3` + `tsx`.

## Known pitfalls

- `.github/workflows/deploy-render.yml` only triggers for `resume-api/**` and runs `./gradlew build -x test` — CI does not run tests, so run service tests locally before pushing.
- `resume-api` listens on container port `8080` but is mapped to host `8082` in `docker-compose.yml`.
