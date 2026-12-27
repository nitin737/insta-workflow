# High-Level Design (HLD) and Low-Level Design (LLD) for Instagram Workflow Automation

## 1. Current Project Analysis (`insta-carousel-maker`)

Your project is an excellent MVP. Here’s what you’ve already solved:

| Component | What it does | Automation Readiness |
| :--- | :--- | :--- |
| `DESIGN.md` | Defines the Go-AI Tech Neon design tokens (colors, fonts, spacing). | **High** – Fully programmatic. |
| `GEMINI_PROMPT.md` | A structured prompt that forces Gemini to output a strict 5-slide JSON schema (with optional polymorphic `slides` blocks). | **Critical** – This is your core API contract. |
| `carousel-builder.html` | A visual rendering engine that takes the JSON and draws 1080x1080 slides in the browser. | **Core Asset** – Replaced by the `renderer` React SSR sidecar + Playwright; interactive editing/preview UI now lives in `carousel-maker-ui/` (port `3000` in Docker Compose). |

**The Gap**: You manually copy JSON from Gemini, paste it into the HTML, and take screenshots.  
**The Goal**: Automate `JSON Generation → Rendering → Publishing → Analytics`.

---

## 2. High-Level Design (HLD) – The End-to-End System

The system is divided into **4 Core Services**, a centralized **Auth Service**, and **1 Orchestrator**.

```text
                        ┌────────────────────────────────────┐
                        │  auth-service (JWT / JWKS / RBAC)  │
                        │  - Tenants, API keys, roles/scopes │
                        │  - /.well-known/jwks.json          │
                        │  (Resource-server wiring pending   │
                        │   in insta-api / resume-api)       │
                        └─────────────────┬──────────────────┘
                                          │ Planned: Bearer JWT (RS256)
┌─────────────────────────────────────────▼────────────────────────────────────────┐
│              SCHEDULERS & JOB STATE MACHINE (in insta-api)                       │
│   (SCHEDULING_ENABLED=false by default: Publisher 60s | Discovery M/W/F 8AM      │
│    | Analytics hourly | Startup recovery via JobRecoveryService)                 │
└───────────────┬──────────────────┬──────────────────┬──────────────────────────┘
                │                  │                  │
                ▼                  ▼                  ▼
┌───────────────────────┐ ┌─────────────────┐ ┌─────────────────────────────────┐
│   1. Content Gen      │ │  2. Rendering   │ │  3. Publishing & Analytics      │
│  (Gemini + GitHub     │──▶ (React SSR     │──▶ (Instagram Graph API v25.0 +   │
│   Grounding + Valid.) │    Sidecar +      │    PostgreSQL post_insights +     │
│  Input: Topic/Pillar  │    Playwright)    │    80/20 Pillar Recommender)      │
│  Output: 5-Slide JSON │  Output: PNGs+PDF │  Output: Live Post + Insights     │
└───────────────────────┘ └─────────────────┘ └─────────────────────────────────┘
```

### Authentication & Authorization (`auth-service`)
- Dedicated Spring Boot service (`auth-service/`, port `8083`) owns tenants, hashed API keys (`api_keys`), roles, and scopes.
- Issues short-lived **RS256 JWTs** at `POST /api/v1/auth/token` and exposes public keys at `GET /.well-known/jwks.json`.
- **Current integration status:** Neither `insta-api` nor `resume-api` currently includes Spring Security / OAuth2 Resource Server dependencies or a `SecurityConfig` class. `insta-api` accepts unauthenticated requests (`@CrossOrigin(origins = "*")` on `GenerationController`, `AnalyticsController`, and `DiscoveryController`) and hardcodes `DEFAULT_TENANT_ID = 1L`, though `Job.tenantId` and tenant-scoped repository/service overloads are already present for future wiring.
- See `docs/auth-service-setup.md` for full `auth-service` setup, claims contract, and planned resource-server migration details.

### The Orchestrator (State Machine)
`JobStatus` tracks each job through:
1. **PENDING** – Job persisted and queued asynchronously on a Java 21 virtual thread (or run synchronously when `?sync=true`).
2. **GENERATING** – GitHub grounding (legacy repo decks only) + Gemini JSON generation + `CodeValidationService` sanitization.
3. **RENDERING** – HTML SSR (or Thymeleaf `v1` fallback) + Playwright screenshots (+ PDF export & optional `VisionQaService` check) + parallel storage upload.
4. **COMPLETED** – Artifacts saved; optional webhook notification sent (`NotificationService`).
5. **APPROVED** – Human approval gate passed (`POST /api/v1/carousels/{jobId}/approve`), optionally with `scheduledAt`.
6. **PUBLISHING → PUBLISHED** – Published to Instagram Graph API v25.0 by `PublisherScheduler` (when `SCHEDULING_ENABLED=true` and `INSTAGRAM_DRY_RUN=false`; in dry-run mode jobs remain `APPROVED` and `media_publish` is never called).
7. **FAILED / PUBLISH_FAILED** – Terminal error states (also assigned by `JobRecoveryService` to in-flight jobs interrupted by a server restart).

---

## 3. Low-Level Design (LLD) – Deep Dive into Modules

### A. Content Generation Module (Java/Spring Boot)

Implemented in `insta-api` (Spring Boot 4.1.0, Java 21, port `8081`) using Spring AI (`ChatModel` with `gemini-3.5-flash`), `GitHubMetadataService`, `CodeValidationService`, and `JobEventService`. Auth/JWT resource-server wiring (`SecurityConfig`) is **not yet implemented** in `insta-api`; requests currently run under `DEFAULT_TENANT_ID = 1L` (`GenerationController`).

- **Carousel Endpoints** (`GenerationController`, `/api/v1`):
  - `GET /api/v1/carousels` (lists top 20 recent jobs by default; accepts optional `instagramAccountId=<uuid>` filter combinable with `from`/`to` ISO date `YYYY-MM-DD`, local datetime `YYYY-MM-DDTHH:mm:ss`, or offset datetime query parameters to filter `[from, to)` on `scheduledAt` when set OR `createdAt` when unscheduled, lifting the top-20 cap and ordering by `COALESCE(scheduledAt, createdAt) DESC`; returns `400 Bad Request` on malformed UUID or single, invalid, or inverted date bounds)
  - `POST /api/v1/carousels` (`202 Accepted` async by default, or `200 OK` with `?sync=true`; accepts optional `deckFormat`, `slideCount` (`3`–`10`, default `6` for non-repo decks), `brandKitId`, `instagramAccountId`, `mediaFormat` (`CAROUSEL` default, `SINGLE_IMAGE`, or `STORY`; rejects `REEL` or unknown values with `400`), and `aspectRatio` (`1:1`/`4:5` default `4:5` for `SINGLE_IMAGE`; `9:16` default `9:16` for `STORY`; rejects non-blank `aspectRatio` for `CAROUSEL` and invalid combinations with `400`); validates nonexistent IDs and linked-kit/account mismatches with `400`, snapshots `job.instagramAccountId` and `tenant_id = 1L`, and rejects invalid `deckFormat`/out-of-range `slideCount` before calling the LLM or persisting a job)
  - `POST /api/v1/carousels/upload` (`201 Created`, multipart upload: 1–10 validated PNGs for `CAROUSEL`, or exactly 1 validated sRGB JPEG (`image/jpeg`/`image/jpg`, `0xFF 0xD8 0xFF`, `<= 8 MB`) for `SINGLE_IMAGE`/`STORY` + `topic`, optional `caption`, `hashtags`, `scheduledAt`, `approveImmediately`, `brandKitId`, `instagramAccountId`, `mediaFormat`, `aspectRatio`; validates routing, `mediaFormat`, and `aspectRatio` before uploading assets to prevent orphaned storage files on `400`; stores via `StorageService` — `LocalStorageService` writes `.jpg` on JPEG magic bytes and `.png` otherwise — and persists `COMPLETED` or `APPROVED`; limits configurable via `MAX_UPLOAD_FILE_SIZE=15MB` / `MAX_UPLOAD_REQUEST_SIZE=60MB`)
  - `POST /api/v1/carousels/{jobId}/repurpose` (`201 Created`; accepts `{ targetFormat, aspectRatio?, slideIndex?, instagramAccountId?, brandKitId?, scheduledAt? }` where `targetFormat` is `SINGLE_IMAGE` or `STORY` and `slideIndex` defaults to `1` (`1`-based); enforces tenant scoping (`404` on missing or cross-tenant source job), extracts the selected slide from either legacy 5-slide or polymorphic `slides[]` `carouselJson`, clears `caption`/`hashtags` on `STORY` per `OQ-3`, validates account/kit routing (explicit `instagramAccountId` override without `brandKitId` does not inherit a conflicting `source.brandKitId`), renders a single JPEG via `RenderingService.renderSingleFrameWithArtifacts`, persists the new `COMPLETED` job with `sourceJobId = jobId` and `tenantId`, and returns `404`/`400 {"error": "..."}` without inserting rows on failure)
  - `GET /api/v1/carousels/{jobId}` (job status, `imageUrls`, `pdfUrl`, `tenantId`, `brandKitId`, `instagramAccountId`, `mediaFormat`, `sourceJobId`, `aspectRatio`, `topic`, `caption`, `hashtags`, `carouselJson`, `qaScore`, `qaNotes`, `scheduledAt`, redacted `errorMessage`, `instagramContainerId`, `instagramMediaId`, `dryRun`, `createdAt`)
  - `POST /api/v1/carousels/{jobId}/approve` (approval gate + optional `scheduledAt`)
  - `POST /api/v1/carousels/{jobId}/publish-now` (immediate publish trigger for `APPROVED` jobs; atomically claims `APPROVED -> PUBLISHING`, returns `409 Conflict` otherwise)
  - `POST /api/v1/carousels/{jobId}/retry?resetContainer=false` (resets `PUBLISH_FAILED -> APPROVED`, clears `errorMessage`, optionally clears `instagramContainerId`, returns `409 Conflict` otherwise)
  - `GET /api/v1/carousels/{jobId}/events` (SSE real-time status stream with `SecretRedactor`-scrubbed event messages)
  - `GET /api/v1/carousels/json` (preview generated `CarouselData` JSON without rendering/persisting; accepts optional `deckFormat` and `slideCount` (`3`–`10`, default `6` for non-repo decks); returns `400 Bad Request` `{"error": "..."}` on invalid `deckFormat` or out-of-range/non-numeric `slideCount` without calling the LLM)
- **Instagram Account Registry Endpoints** (`InstagramAccountController`, `/api/v1/instagram-accounts`, `@CrossOrigin(origins = "*")`, `DEFAULT_TENANT_ID = 1L`):
  - `GET /api/v1/instagram-accounts` (returns `InstagramAccountResponse[]` sorted by `handle` with derived read-time health status: `ACTIVE`, `EXPIRING_SOON` when `now <= tokenExpiresAt <= now + 7d`, `EXPIRED` when `tokenExpiresAt < now`, or `DISCONNECTED`; zero raw tokens or `tokenHint`)
  - `GET /api/v1/instagram-accounts/{id}` (`200 OK`, `400` bad UUID, `404` missing)
  - `POST /api/v1/instagram-accounts` (`201 Created`; encrypts `accessToken` using JDK `AES/GCM/NoPadding` with Base64 32-byte key from `INSTAGRAM_TOKEN_ENCRYPTION_KEY`, `INSTAGRAM_TOKEN_ENCRYPTION_KEY_VERSION` default `"1"`, 12-byte random IV, 128-bit tag, and AAD `{tenantId}:{accountId}`; returns `409 Conflict` on duplicate `(tenant_id, ig_user_id)` and `503 Service Unavailable` when key is missing/invalid; app still boots normally without a key)
  - `PATCH /api/v1/instagram-accounts/{id}` (`200 OK`; parsed via Jackson 2 `JsonNode` so omitted keys remain unchanged and explicit `null` clears `displayName`/`tokenExpiresAt`; supports token rotation, `disconnected: true` clearing ciphertext, and rejects invalid combinations with `400` before `503`)
  - `DELETE /api/v1/instagram-accounts/{id}` (`204 No Content`, or `409 Conflict` when referenced by any `BrandKit` or `Job` matching `ON DELETE RESTRICT`)
  - See `docs/multi-account-setup.md` for full env-var configuration, AES-GCM envelope format, and Flyway baseline notes.
- **Discovery Endpoints** (`DiscoveryController`, `/api/v1/discovery`, `@CrossOrigin(origins = "*")`):
  - `GET /api/v1/discovery/preview?pillar=Go%20Bites&tone=educational&limit=5` (`200 OK`; read-only bare array of `{ fullName, sourceUrl, language, alreadyCovered }` via dedicated failing GitHub Search lookup with `stars:>500`, 14-day recency, blank `pillar` defaulting to `"Go Bites"`, zero `Job` rows created, and already-covered repos included; returns `400 Bad Request` `{"error": "'limit' must be between 1 and 10."}` when `limit` is outside `1..10`, `502 Bad Gateway` `{"error": "GitHub discovery search failed: ..."}` on upstream HTTP/403/429/timeout/network/malformed-payload errors, and `503 Service Unavailable` `{"error": "GitHub discovery is disabled."}` when `app.github.grounding-enabled=false`)
  - `POST /api/v1/discovery/trigger?pillar=Go%20Bites&tone=educational&limit=2` (`202 Accepted`; searches trending GitHub repos with existing silent `List.of()` fallback and queues uncovered ones)
- **Analytics Endpoints** (`AnalyticsController`, `/api/v1/analytics`, `@CrossOrigin(origins = "*")`):
  - `GET /api/v1/analytics/summary` (accepts optional `?instagramAccountId=<uuid>` to scope `totalSamples`, `avgEngagementByPillar`, `avgEngagementByTone` — both excluding `null`/blank keys, preserving verbatim casing, rounded to 2 decimals — and `recommendedPillar`)
  - `GET /api/v1/analytics/recommended-pillar?candidates=...` (preserves unscoped 1-arg `recommendNextPillar(candidates)` 80/20 epsilon-greedy recommendation)
  - `POST /api/v1/analytics/insights` (accepts `CreatePostInsightRequest` DTO with `jobId`, `instagramAccountId`, `instagramMediaId`, `pillar`, `tone`, and non-negative metrics; copies `job.instagramAccountId` when omitted and rejects mismatches with `400`)
- **Workspace Sync Endpoints** (`DraftController` `/api/v1/drafts`, `BrandKitController` `/api/v1/brand-kits`, `@CrossOrigin(origins = "*")`, single-tenant `DEFAULT_TENANT_ID = 1L`):
  - `GET /api/v1/drafts`, `GET /api/v1/drafts/{id}`, `PUT /api/v1/drafts/{id}` (idempotent upsert preserving full `data` JSON object), `DELETE /api/v1/drafts/{id}`
  - `GET /api/v1/brand-kits`, `GET /api/v1/brand-kits/{id}`, `PUT /api/v1/brand-kits/{id}` (validates `#RRGGBB` colors, `bgStyle`, `fontPair`, <=512 KB raster-only `logoDataUrl`, and `instagramAccountId` parsed via `JsonNode` where omitted preserves, explicit `null` clears, and nonexistent UUID returns `400`), `DELETE /api/v1/brand-kits/{id}` (rejects deleting `builtin-go-ai-tech-neon`)
  - `carousel-maker-ui` keeps IndexedDB as the offline-first local store (`INV-5`), never persists Instagram access tokens/secrets in browser storage (`INV-3`), and performs best-effort write-through + last-write-wins merge sync on mount via `src/utils/workspaceSync.ts`.
- **Database Migrations (Flyway):** `insta-api` runs Flyway (`spring-boot-starter-flyway` + `flyway-database-postgresql`, `baseline-on-migrate=true`, `baseline-version=1`, `ddl-auto=validate`, H2 `MODE=PostgreSQL` in tests) with `V1__baseline_existing_schema.sql`, additive `V2__multi_account_publishing.sql` (`instagram_accounts` with `tenant_id`, `brand_kits.instagram_account_id`, `jobs.brand_kit_id`/`instagram_account_id`/`media_format` default `'CAROUSEL'`, and `post_insights.instagram_account_id`), and additive `V3__single_image_and_story_formats.sql` (`jobs.source_job_id UUID NULL REFERENCES jobs(id) ON DELETE SET NULL` indexed via `idx_jobs_source_job_id`, and `jobs.aspect_ratio VARCHAR(8) NULL`).
- **Request Body** (`GenerationRequest` — `topic`, `pillar`, and `tone` are `@NotBlank`; `targetDate`, `templateName`, `deckFormat`, and `slideCount` are optional; `deckFormat` supports `REPO_CARD_LEGACY` (default), `TUTORIAL`, `COMPARISON`, `DIAGRAM_EXPLAINER`, and `LISTICLE`, and is request-only with no `jobs` DB column):
  ```json
  {
    "topic": "spf13/cobra",
    "pillar": "Go Bites",
    "tone": "educational",
    "targetDate": "2026-07-01T09:00:00Z",
    "templateName": "v1",
    "deckFormat": "REPO_CARD_LEGACY",
    "slideCount": 6
  }
  ```
- **Internal Logic**:
  1. Validate optional `deckFormat` (defaults to `REPO_CARD_LEGACY`) and `slideCount` (`3`–`10`, defaulting to `6` for non-repo decks; ignored for legacy decks) via `DeckFormat` before creating any `Job` or calling the LLM. Malformed parameter types on `GenerationController` return `400 Bad Request` `{"error": "..."}` via `GenerationControllerAdvice`.
  2. **Legacy path (`REPO_CARD_LEGACY`):** Ground `owner/repo` topics against the GitHub REST API (`GitHubMetadataService`, `app.github.grounding-enabled=true`), inject into `prompts/carousel-generation-prompt.st`, call Gemini via Spring AI `ChatModel` into `CarouselData` (5-slide schema + optional `slides` + `caption`/`hashtags`), and overwrite `slide1` metadata fields with verified GitHub stats when available.
  3. **Non-repo dynamic path (`TUTORIAL`, `COMPARISON`, `DIAGRAM_EXPLAINER`, `LISTICLE`):** Skip `GitHubMetadataService` unconditionally (even when `topic` contains `/`), select the matching prompt (`prompts/deck-{tutorial,comparison,diagram-explainer,listicle}-prompt.st`), call Gemini via `BeanOutputConverter<DynamicDeckPayload>`, and map into `CarouselData.slides[]` without populating `slide1`–`slide5`.
  4. Run `CodeValidationService` to strip markdown fences (`slide3`/`slide5` and `slides[]` `CODE_DIFF`/`QUICKSTART_CTA` blocks), warn (without failing) on unbalanced delimiters, format valid Go snippets via `gofmt` if installed, allow legacy `slides == null`, and reject non-repo outputs missing/empty/unsupported or outside `3`–`10` slides (naming the format and invalid count).
  5. Persist the job (`tenant_id = 1L`, no `deckFormat` column) and enriched JSON to PostgreSQL (`Job` entity), trigger rendering passing the configured `app.render.export-pdf` flag (`exportPdfEnabled`), and send an optional webhook via `NotificationService` (`app.notifications.webhook-url`) when `COMPLETED`.

---

### B. Carousel Rendering Module (`renderer` SSR Sidecar + Playwright)

**Current Approach: Live React SSR Sidecar + Warm Playwright Pool**
- `renderer` runs as a Node.js SSR HTTP service (`POST /render` on port `3001`) using `ReactDOMServer.renderToStaticMarkup` with live Prism syntax highlighting (`Slide3`, `Slide5`), pillar/tone CSS theme tokens, SVG architecture diagrams (`DiagramSlide`), and inlined base64 background assets. It supports optional single-frame `format: 'single'` (`1:1` `1080×1080`, `4:5` `1080×1350`, default `4:5`) and `format: 'story'` (`9:16` `1080×1920`, `260px` top/bottom safe-zone padding and footer offset, zero visible guide chrome), forwarding `slideNumber`/`totalSlides` (`1 / 1`) on `Slide1`–`Slide5` and `DiagramSlide`, overriding single-frame `"Swipe →"` CTAs, and rejecting invalid `format`/`aspectRatio` combos (including non-empty `aspectRatio` on `carousel`/`pdf`/`reel`) with `400`. Legacy `carousel`/`pdf`/`reel` output stays unchanged.
- `RenderingService` in `insta-api` requests the single-pass multi-slide HTML from `renderer`. For legacy 5-slide `CAROUSEL` payloads it falls back to Thymeleaf templates in `src/main/resources/templates/v1` if the sidecar is unreachable; for variable-length `slides[]` decks and static `SINGLE_IMAGE`/`STORY` frames it fails fast with an `IllegalStateException` naming the unreachable/invalid SSR renderer instead of falling back to empty legacy templates. In `renderer/src/renderer/renderTemplate.tsx`, `buildQrDataUri` omits automatic GitHub QR codes for non-repo `slides[]` decks containing no `REPO_HERO` slide even when `topic` contains `/`.
- A warm, persistent headless Chromium `Browser` instance (Java Playwright) loads the HTML, runs a DOM overflow QA check (`scrollHeight > clientHeight + 4`) that auto-scales `--code-font-size` / `--body-font-scale` if needed, and either screenshots each `#slide-i` locator as PNG at `1080x1080` (`CAROUSEL`), optionally generates a `1080x1080` PDF via the sidecar (`format: "pdf"`), and optionally scores slide 1 with `VisionQaService` (`app.qa.vision-enabled=false` by default), OR — for `SINGLE_IMAGE`/`STORY` — sets the viewport to the job's `aspectRatio` dimensions (`1080×1080`, `1080×1350`, or `1080×1920`) and captures a single sRGB JPEG directly from Playwright stepping quality down (`90, 80, 70, 60, 50, 40, 30`) to stay `<= 8 MB` (throwing `IllegalStateException` if still `> 8 MB` at minimum quality). Artifacts upload in parallel on Java 21 virtual threads via `StorageService`.
- **Storage default:** `app.render.use-cloudinary` defaults to `false` (`LocalStorageService` writes `.jpg` for `0xFF 0xD8 0xFF` JPEG bytes and `.png` otherwise to `./output/`). Set `app.render.use-cloudinary=true` for `CloudinaryStorageService` public HTTPS URLs (required for live Instagram Graph API publishing).

---

### C. Publishing Pipeline Module (Instagram Graph API)

Instagram does not allow direct binary uploads; it requires **public URLs**. `InstagramPublisherService.publish(Job)` dispatches by `Job.mediaFormat` (keeping `publishCarousel(Job)` as a delegating method; `PublisherScheduler` invokes `publish(Job)`):

- **`CAROUSEL` (null/blank/`CAROUSEL`, unchanged):**
  - **Step 1: Create Item Containers** (For each slide): `POST /<ig-user-id>/media` with `image_url` and `is_carousel_item=true`, polling each child container to `FINISHED`/`PUBLISHED`.
  - **Step 2: Create Carousel Container**: `POST /<ig-user-id>/media` with `media_type=CAROUSEL`, `children=[...]`, and `caption`, persisting `instagramContainerId` before polling and calling `media_publish`.
- **`SINGLE_IMAGE` (`1:1` / `4:5` sRGB JPEG `<= 8 MB`):**
  - `POST /<ig-user-id>/media` with `image_url` and `caption` (no `is_carousel_item` or `media_type`), persists `instagramContainerId`, polls readiness, and calls `media_publish`.
- **`STORY` (`9:16` sRGB JPEG `<= 8 MB`, per `OQ-3`):**
  - `POST /<ig-user-id>/media` with `media_type=STORIES` and `image_url` (**omits `caption` and all interactive sticker parameters**), persists `instagramContainerId`, polls readiness, and calls `media_publish`.

- **Pre-flight & Dry-Run Safety**: Before calling Meta, `InstagramPublisherService` validates every `imageUrls` entry is a valid public `https://` URI (`USE_CLOUDINARY=true` required for live publishing). For `SINGLE_IMAGE` and `STORY`, it additionally requires **exactly `1` HTTPS URL** and rejects explicit non-JPEG path extensions (e.g., `.png`, `.webp`, `.gif`). When `instagram.dry-run=true` (`INSTAGRAM_DRY_RUN=true`, the default), it validates URLs, logs account/format/aspectRatio/URL/caption summary (`omitted (OQ-3)` for `STORY`), and skips all Meta API calls (`media_publish` never runs) while `PublisherScheduler` keeps the job in `APPROVED`.
- **Container Creation, Strict Polling & Idempotent Retry**:
  - If `job.instagramContainerId` is empty, it creates each item container, polls **every child item container's** `status_code` until `FINISHED` or `PUBLISHED`, creates the parent `CAROUSEL` container, and persists `instagramContainerId` immediately via `JobRepository.save` before polling/publishing.
  - On retry when `instagramContainerId` is already persisted, it skips container creation and resumes from the stored container ID.
  - Polling fails loudly on `ERROR`, `EXPIRED`, missing status timeout, or HTTP/network exceptions (never swallowing errors or proceeding to `media_publish`).
- **Account-Routed Credential Resolution & Redaction**:
  - `InstagramCredentialResolver` resolves `job.instagramAccountId` first, then `job.brandKitId`, falling back to global `InstagramProperties` solely when both are null.
  - Linked jobs whose account/kit is missing, unlinked, `DISCONNECTED`, `EXPIRED`, lacks an encrypted token, or fails decryption throw `AccountCredentialException` (subclass of `RuntimeException`, not `IllegalStateException`) even under `dryRun=true`. `PublisherScheduler` catches `AccountCredentialException` before the `IllegalStateException` conflict branch, persists the redacted `job.errorMessage`, transitions the job to `PUBLISH_FAILED`, and emits a redacted SSE event.
  - Unlinked legacy jobs continue allowing blank global credentials while `dryRun=true`. Live (`!dryRun`) jobs with a persisted `instagramMediaId` short-circuit before credential resolution for idempotent recovery.
  - `SecretRedactor` scrubs `access_token=[^&\s"']+` to `access_token=[REDACTED]` across logs, `job.errorMessage`, SSE events (`JobEventService`), and API errors. `InstagramAccount.toString()` excludes `encryptedAccessToken`.
- **Token-Expiry Diagnostics**: On HTTP `401`/`403` or Meta `OAuthException` (e.g., code `190`), `InstagramPublisherService` logs a redacted warning naming the account handle (and rotation guidance) for DB-backed accounts, or `INSTAGRAM_ACCESS_TOKEN` for legacy global fallback jobs.
- **Scheduling & Resilience**: `InstagramPublisherService` targets configurable `INSTAGRAM_API_URL` (default `https://graph.facebook.com/v25.0`) with Resilience4j `@Retry(name = "instagram")` (3 attempts, 10s initial wait, 2× exponential backoff on `429 TooManyRequests`). `PublisherScheduler` polls every 60s for `APPROVED` jobs whose `scheduledAt` is null or in the past. All `@Scheduled` tasks (`PublisherScheduler`, `GitHubDiscoveryService` cron `0 0 8 * * MON,WED,FRI` gated by `app.discovery.enabled=false`, and hourly `AnalyticsService` gated by `app.analytics.enabled=false`) are inactive unless `SCHEDULING_ENABLED=true` (`SchedulerConfig`).
- See `docs/instagram-publishing-setup.md` and `docs/multi-account-setup.md` for full env-var configuration, AES-GCM key setup, dry-run validation, and live unattended setup.

---

### D. Analytics & Feedback Loop Module

- **Data Collection**: When `SCHEDULING_ENABLED=true` and `app.analytics.enabled=true` (both default `false`), `AnalyticsService` polls every hour (`fixedDelay = 3600000`) and hits Graph API `/{media_id}/insights?metric=impressions,reach,saved,shares` for `PUBLISHED` jobs, resolving credentials independently per job inside a per-job `try/catch` (redacting warnings via `SecretRedactor` and continuing remaining accounts on failure) and copying `job.instagramAccountId` onto new `PostInsight` rows. Manual entries are posted via `POST /api/v1/analytics/insights` using `CreatePostInsightRequest` DTO.
- **Store**: JPA entity `PostInsight` mapped to PostgreSQL table `post_insights` (managed by Flyway `V1`/`V2`):
  - `id` (UUID), `jobId` (UUID), `instagramAccountId` (UUID, nullable), `instagramMediaId`, `pillar`, `tone`
  - `impressions`, `reach`, `saved`, `shares`, `likes`, `comments`
  - `engagementScore` = `round(((saved * 3 + shares * 4 + likes + comments * 2) / max(reach, 1)) * 10000) / 100`
  - `capturedAt` (creation timestamp)
- **The Loop**: `recommendNextPillar(candidates, instagramAccountId)` uses an **80/20 epsilon-greedy** strategy — 80% exploits the pillar with the highest average `engagementScore`, 20% explores randomly to avoid local optima. Exposed scoped in `GET /api/v1/analytics/summary?instagramAccountId=<uuid>` and unscoped via the preserved 1-arg overload at `GET /api/v1/analytics/recommended-pillar`.

---

## 4. Historical Roadmap (`insta-carousel-maker`)

> Original MVP plan retained for context. Most phases are now implemented in `insta-api` and `renderer` (see Section 3 above for current behavior; `auth-service` JWT resource-server wiring in `insta-api`/`resume-api` remains pending).

### Phase 1: The "Glue" Layer (Week 1)
**Goal**: Go from manual to semi-automated (Generate + Screenshot).

1. Create a `/insta-api` folder and initialize a Spring Boot project.
2. Write a `GenerationService.java` that calls the Gemini API exactly as your prompt instructs.
3. Write a `render.js` using Puppeteer that launches your HTML and screenshots all 7 slides.
4. *Success Metric*: You run `./mvnw spring-boot:run -Dspring-boot.run.arguments="--topic=Channels"` and get 7 PNGs on your desktop automatically.

### Phase 2: The API & Database (Week 2)
**Goal**: Go from local to a web service.

1. Wrap the Java logic in a **Spring Boot** REST Controller.
2. Add a lightweight SQLite/H2 database (with Spring Data JPA) to track the `state` of each job.
3. Instead of saving PNGs locally, upload them to **Cloudinary** (their upload API gives you the public URL instantly).
4. *Success Metric*: You hit `POST /generate` via Postman, and it returns a JSON with `{"status": "rendered", "image_urls": [...]}`.

### Phase 3: The Publisher (Week 3)
**Goal**: Full automation.

1. Implement the Instagram Graph API steps in Java (`publishCarousel` method).
2. Set up a simple scheduler (using Spring `@Scheduled`) to check for pending posts every 5 minutes.
3. Add an alert system: if the API returns a rate-limit error, automatically back off for 15 minutes.
4. *Success Metric*: A post goes live on Instagram completely unattended at 9:00 AM.

### Phase 4: The Brain (Week 4+)
**Goal**: Self-improving system.

1. Hook up the Analytics endpoint.
2. Build a simple dashboard (or use Streamlit) that visualizes which pillars are winning.
3. Feed the winning topics back into the "Topic Enrichment" step of the Content Generation.

---

## 5. Tech Stack Summary (Current Implementation)

| Layer | Technology | Why |
| :--- | :--- | :--- |
| **insta-api** | Java 21 + Spring Boot 4.1.0 + Spring AI (`gemini-3.5-flash`) | Type-safe REST API, SSE streaming, JPA persistence, and structured LLM output conversion. |
| **Async / Concurrency** | Java 21 Virtual Threads (in-process) | Handles async job execution and parallel slide uploads without a separate Redis/BullMQ queue. |
| **Rendering** | React SSR Sidecar (`renderer`, Node.js `:3001`) + Java Playwright (Chromium) | Single-pass HTML rendering with Prism highlighting and Thymeleaf `v1` fallback. |
| **Image Hosting** | Local disk (`./output/`, default) or Cloudinary (`app.render.use-cloudinary=true`) | Cloudinary provides public HTTPS URLs required by Instagram Graph API publishing. |
| **Resilience** | Resilience4j (`@Retry`) | Exponential backoff retry on Instagram Graph API `429 TooManyRequests`. |
| **Database** | PostgreSQL (Supabase compatible) | Stores `jobs`, `job_image_urls`, and `post_insights` (H2 used in tests). |
| **Deployment** | Docker + `docker-compose.yml` | Packages services with Playwright/Chromium dependencies. |
