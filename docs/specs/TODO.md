# Insta-Workflow Automation TODO List

Based on the roadmap defined in `docs/specs/automation_spec.md`, here is the current progress of the project.

## Phase 1: The "Glue" Layer
**Goal**: Go from manual to semi-automated (Generate + Screenshot).

- [x] Create a `/insta-api` folder and initialize a Spring Boot project.
- [x] Write a `GenerationService.java` that handles the Gemini API call logic (implemented with Spring AI `ChatModel`).
- [x] Implement the renderer. *(Note: Live React SSR sidecar in `renderer/` + warm Java Playwright instance, with Thymeleaf fallback templates)*.
- [x] *Success Metric*: Able to trigger the generation and get 5 PNGs saved to disk locally.

## Phase 2: The API & Database
**Goal**: Go from local to a web service.

- [x] Wrap the Java logic in a **Spring Boot** REST Controller (`GenerationController.java`).
- [x] Implement the actual Gemini API call inside `GenerationService.java` using Spring AI `ChatModel`.
- [x] Replace placeholder `carousel-template.html` with the real MVP design and CSS.
- [x] Add a database (PostgreSQL via Docker Compose is already configured) with Spring Data JPA to track the `state` of each job.
- [x] Upload generated PNGs to **Cloudinary** instead of saving them locally *(enabled via `app.render.use-cloudinary=true`)*.
- [x] *Success Metric*: `POST /api/v1/carousels` queues an async job (`202 Accepted`) and `GET /api/v1/carousels/{jobId}` returns `status: "COMPLETED"` with `imageUrls`.

## Phase 3: The Publisher
**Goal**: Full automation.

- [x] Implement the Instagram Graph API steps in Java (`publishCarousel` method).
- [x] Set up a simple scheduler (using Spring `@Scheduled`) to check for pending posts *(disabled by default via `app.scheduling.enabled=false`)*.
- [~] Add an alert/retry system: Resilience4j `@Retry` is configured for HTTP 429 (10s exponential backoff), though Meta error-code classification and idempotent step retries remain open.
- [ ] *Success Metric*: A post goes live on Instagram completely unattended at the scheduled time.

## Phase 4: The Brain
**Goal**: Self-improving system.

- [x] Hook up the Instagram Analytics endpoint (`AnalyticsService` + `AnalyticsController`).
- [x] Build a simple dashboard/studio (`renderer/src/studio.html`) for reviewing & approving jobs.
- [ ] Feed the winning topics/pillars back into Content Generation *(`AnalyticsService.recommendNextPillar` exists, but `GitHubDiscoveryService.scheduledDiscovery` still hardcodes `"Go Bites"`)*.
