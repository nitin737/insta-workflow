# Insta-Workflow Automation TODO List

Based on the roadmap defined in `docs/specs/automation_spec.md`, here is the current progress of the project.

## Phase 1: The "Glue" Layer
**Goal**: Go from manual to semi-automated (Generate + Screenshot).

- [x] Create a `/insta-api` folder and initialize a Spring Boot project.
- [x] Write a `GenerationService.java` that handles the Gemini API call logic (currently simulated with a placeholder).
- [x] Implement the renderer. *(Note: Using Playwright + Thymeleaf directly in Java instead of a separate Node.js Puppeteer script)*.
- [x] *Success Metric*: Able to trigger the generation and get 7 PNGs saved to disk locally.

## Phase 2: The API & Database
**Goal**: Go from local to a web service.

- [x] Wrap the Java logic in a **Spring Boot** REST Controller (`GenerationController.java`).
- [x] Implement the actual Gemini API call inside `GenerationService.java` using Spring AI or standard REST client.
- [x] Replace placeholder `carousel-template.html` with the real MVP design and CSS.
- [x] Add a database (PostgreSQL via Docker Compose is already configured) with Spring Data JPA to track the `state` of each job.
- [x] Upload generated PNGs to **Cloudinary** instead of saving them locally.
- [x] *Success Metric*: `POST /api/v1/carousels` returns a JSON with `{"status": "rendered", "image_urls": [...]}` containing real Cloudinary URLs.

## Phase 3: The Publisher
**Goal**: Full automation.

- [x] Implement the Instagram Graph API steps in Java (`publishCarousel` method).
- [x] Set up a simple scheduler (using Spring `@Scheduled`) to check for pending posts.
- [x] Add an alert/retry system: if the API returns a rate-limit error, automatically back off.
- [x] *Success Metric*: A post goes live on Instagram completely unattended at the scheduled time. *(Verified 2026-12-25: job `1db4f826-fab2-4e48-a444-06c5e02467bc`, `instagramContainerId=18041499731887674`, `instagramMediaId=18121090598023973`, `status=PUBLISHED`.)*

## Phase 4: The Brain
**Goal**: Self-improving system.

- [x] Hook up the Instagram Analytics endpoint (`AnalyticsService` + `AnalyticsController`).
- [x] Build a simple dashboard/studio (`renderer/src/studio.html`) for reviewing & approving jobs.
- [x] Feed the winning topics/pillars back into Content Generation (`AnalyticsService.recommendNextPillar` + `GitHubDiscoveryService`).
