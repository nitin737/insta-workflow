<!-- Verified 2026-12-31 against c842293. -->

# insta-workflow

Monorepo for Instagram carousel/reel generation, resume PDF generation, and centralized auth. Java 21 Spring Boot services (`auth-service`, `insta-api`, `resume-api`), TypeScript/Node/React services (`carousel-maker-ui`, `renderer`, `video-renderer`), Gotenberg (`gotenberg:8`), PostgreSQL/Supabase, Docker Compose. Specs and planning live in `docs/specs/`, `docs/plan/`, and `_bmad-output/`; BMad configuration lives in `_bmad/config.toml`.

## Policy

- Compulsory on every prompt: select and load a matching BMad agent or workflow skill in `.agents/skills/` (read its `SKILL.md` before acting; see `## BMad agent routing` below). Never handle a prompt with a generic/generalist approach.
- Always validate the relevant spec file (such as `docs/specs/automation_spec.md`) against the current code and check that it is in sync before proceeding with related tasks.
- For any new integration, create a setup doc at `docs/<integration-name>-setup.md` (following `docs/cloudinary-setup.md` and `docs/auth-service-setup.md`) detailing the high-level changes made.
- Never commit `.env` or real credentials — document variables in `.env.example` (or `carousel-maker-ui/.env.example` for Vite client vars).

## BMad agent routing

- Business analysis, competitive/market research, or updating `AGENTS.md`: `bmad-agent-analyst` (Mary) or `bmad-project-context`.
- Product strategy, PRDs, requirements, pitches, or launch plans: `bmad-agent-pm` (John).
- Backlog slicing, epics/stories, ticket creation/refinement, or board status: `bmad-agent-po` (Sofia).
- UX flows, brand identity, `carousel-maker-ui/DESIGN.md`, UI audits, or Figma/Stitch comps: `bmad-agent-ux-designer` (Sally).
- System/epic architecture, RFCs, API design, ADRs, tech evaluation, or security/production-readiness reviews: `bmad-agent-architect` (Winston).
- Implementing stories/features, bug fixes, refactoring, diff simplification, PR feedback, or E2E/API tests: `bmad-agent-dev` (Amelia) — never use deprecated `bmad-build` or `bmad-build-auto`.
- Test strategy (`bmad-tea-test-design`), test framework/CI (`bmad-tea-framework`), ATDD/test expansion (`bmad-tea-automate`), test review (`bmad-tea-test-review`), traceability (`bmad-tea-trace`), NFR audits (`bmad-tea-nfr`), or agent evals (`bmad-tea-evaluate`): `bmad-tea` (Murat).
- Creative direction, narrative scripts, talks, or explainer visuals: `bmad-creative-agent-director` (Clio).
- Creating/editing BMad skills, templates, or overrides: `bmad-toolsmith` (Smithy), `bmad-customize`, `bmad-eval`.
- Code/PR/diff reviews: `bmad-code-review` or `bmad-review`; guided walkthroughs: `bmad-walkthrough`; deep codebase/git recon: `bmad-deep-recon`; summarizing docs/transcripts: `bmad-distill`; retrospectives: `bmad-retrospective`; ideation/stress-testing/roundtable: `bmad-brainstorming`, `bmad-forge-idea`, `bmad-party-mode`; BMad help/setup or any prompt without a specialized match above: `bmad`.

## Where things are

- Configuring root/Docker environment variables: `.env.example` and `docker-compose.yml`.
- BMad workspace settings (`repo_topology = "monorepo"`, `output_folder`, `design_system`): `_bmad/config.toml` and `_bmad-output/`.
- Project-local domain skills (in addition to BMad): `.agents/skills/` (`java-pro`, `Dr-jSkill`, `rest-api-naming`, `awesome-cv`, `create-implementation-plan`).
- Changing `resume-api` deployment: `.github/workflows/deploy-render.yml`.
- Working in `auth-service/`: `auth-service/AGENTS.md`.
- Working in `insta-api/`: `insta-api/AGENTS.md`.
- Working in `resume-api/`: `resume-api/AGENTS.md`.
- Working in `carousel-maker-ui/`: `carousel-maker-ui/AGENTS.md` and `carousel-maker-ui/DESIGN.md`.
- Working in `renderer/`: `renderer/AGENTS.md`.
- Working in `video-renderer/`: `video-renderer/AGENTS.md` and `docs/reels-video-setup.md`.
- Reviewing PRs/diffs: `REVIEW.md`.
- Specs, plans, and known tech debt: `docs/specs/`, `docs/plan/`, and `docs/tech-debt/`.

## Running and verifying

- Root `package.json` only holds the `supabase` devDependency — run builds, linters, and tests inside each service directory.
- Full local stack: `docker compose up --build` (requires a root `.env` copied from `.env.example`).
- Host port mapping via `docker-compose.yml`: `carousel-maker-ui` `3000:80`, `renderer` `3001:3001`, `insta-api` `8081:8081`, `resume-api` `8082:8080`, `auth-service` `8083:8083`, `postgres` `5432:5432`, `video-renderer` `127.0.0.1:3002:3002`; `gotenberg` runs on internal Docker port `3000` for `resume-api` PDF rendering.
- All Java services require JDK 21 (`JavaLanguageVersion.of(21)`). On Windows PowerShell use `.\gradlew.bat`; on Unix use `./gradlew`.

## Conventions that differ from defaults

- Spring Boot versions differ by service: `auth-service` and `resume-api` use `3.3.0`; `insta-api` uses `4.1.0`. Do not copy starter names or configs blindly across services.
- React versions differ by service: `carousel-maker-ui` uses React `19` + Vite `8` + `oxlint`; `renderer` uses React `18` + Tailwind `3` + `tsx`.

## Known pitfalls

- `.github/workflows/deploy-render.yml` only triggers for `resume-api/**` and runs `./gradlew build -x test` — CI does not run tests, so run service tests locally before pushing.
- `resume-api` listens on container port `8080` but is mapped to host `8082` in `docker-compose.yml`.
- `video-renderer` binds to `127.0.0.1:3002` and checks `X-Renderer-Token` against `VIDEO_RENDERER_TOKEN` in healthchecks when set.
