# High-Level Design (HLD) and Low-Level Design (LLD) for Instagram Workflow Automation

## 1. Current Project Analysis (`insta-carousel-maker`)

Your project is an excellent MVP. Here’s what you’ve already solved:

| Component | What it does | Automation Readiness |
| :--- | :--- | :--- |
| `DESIGN.md` | Defines the Go-AI Tech Neon design tokens (colors, fonts, spacing). | **High** – Fully programmatic. |
| `GEMINI_PROMPT.md` | A structured prompt for the legacy 5-slide `REPO_CARD_LEGACY` schema (with optional polymorphic `slides` blocks across 10 archetypes; dynamic decks support `3`–`10` slides). | **Critical** – This is your core API contract. |
| `carousel-builder.html` | Legacy visual rendering engine (`1080×1080` baseline). | **Core Asset** – Replaced by the `renderer` React SSR sidecar + Playwright (`4:5` `1080×1350` default; `1:1` `1080×1080` selectable); interactive editing/preview UI now lives in `carousel-maker-ui/` (port `3000` in Docker Compose). |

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
│  Output: 3–10 Slide JSON│ Output: PNGs+PDF │ Output: Live Post + Insights     │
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
4. **COMPLETED** – Artifacts saved; optional format-aware redacted webhook notification sent (`NotificationService`: `JOB_READY`).
5. **APPROVED** – Human approval gate passed (`POST /api/v1/carousels/{jobId}/approve`), optionally with `scheduledAt`.
6. **PUBLISHING → PUBLISHED** – Published to Instagram Graph API v25.0 by `PublisherScheduler` (when `SCHEDULING_ENABLED=true` and `INSTAGRAM_DRY_RUN=false`; in dry-run mode jobs remain `APPROVED` and `media_publish` is never called).
7. **FAILED / PUBLISH_FAILED** – Terminal error states (triggering `JOB_FAILED` / `PUBLISH_FAILED` webhooks). On startup, `JobRecoveryService` transitions interrupted jobs atomically: `PENDING`/`GENERATING`/`RENDERING` → `FAILED`, `PUBLISHING` with persisted `instagramMediaId` → `PUBLISHED`, and other `PUBLISHING` jobs → `PUBLISH_FAILED` preserving `instagramContainerId` and retry guidance (`resetContainer=false`, `/publish-now` when `SCHEDULING_ENABLED=false`).

---

## 3. Low-Level Design (LLD) – Deep Dive into Modules

### A. Content Generation Module (Java/Spring Boot)

Implemented in `insta-api` (Spring Boot 4.1.0, Java 21, port `8081`) using Spring AI (`ChatModel` with `gemini-3.5-flash`), `GitHubMetadataService`, `CodeValidationService`, and `JobEventService`. Auth/JWT resource-server wiring (`SecurityConfig`) is **not yet implemented** in `insta-api`; requests currently run under `DEFAULT_TENANT_ID = 1L` (`GenerationController`).

- **Carousel Endpoints** (`GenerationController`, `/api/v1`):
  - `GET /api/v1/carousels` (lists top 20 recent jobs by default; accepts optional `instagramAccountId=<uuid>` filter combinable with `from`/`to` ISO date `YYYY-MM-DD` (resolved via optional `tz` IANA timezone param, default `UTC`) or explicit-offset ISO-8601 datetime (`Z` / `±HH:mm`) query parameters to filter `[from, to)` on `scheduledAt` when set OR `createdAt` when unscheduled, lifting the top-20 cap and ordering by `COALESCE(scheduledAt, createdAt) DESC`; returns `400 Bad Request` on malformed UUID, invalid `tz`, or single, offset-less, invalid, or inverted date bounds)
  - `POST /api/v1/carousels` (`202 Accepted` async by default, or `200 OK` with `?sync=true`; accepts optional `deckFormat`, `slideCount` (`3`–`10`, default `6` for non-repo decks), `brandKitId`, `instagramAccountId`, `mediaFormat` (`CAROUSEL` default, `SINGLE_IMAGE`, `STORY`, or `REEL`; rejects unknown values with `400`), `aspectRatio` (`1:1`/`4:5` default `4:5` for `SINGLE_IMAGE`; `9:16` default/locked for `STORY` and `REEL`; rejects non-blank `aspectRatio` for `CAROUSEL` and invalid combinations with `400`), and optional `audioTrackId` / `targetDurationSeconds` (`3`–`60`, default `20`) for `REEL`; validates nonexistent IDs, duration bounds, and linked-kit/account mismatches with `400`, snapshots `job.instagramAccountId` and `tenant_id = 1L`, and rejects invalid inputs before calling the LLM or persisting a job). Synchronous AI endpoints (`GET /api/v1/carousels/json`, `POST /api/v1/carousels?sync=true`, `POST /api/v1/carousels/slide-revisions`, `POST /api/v1/carousels/caption-variants`) map upstream Gemini HTTP `429` quota/rate-limit errors to HTTP `429 Too Many Requests` with a `Retry-After` header (seconds) and structured JSON `{ "error": "...", "code": "AI_QUOTA_EXCEEDED", "model": "...", "limit": <int>, "retryIn": "...", "retryAfterSeconds": <long> }`, while async jobs persist the formatted quota summary to `Job.errorMessage` and `JobStatus.FAILED`.
  - `POST /api/v1/carousels/upload` (`201 Created`, multipart upload: 1–10 validated PNGs for `CAROUSEL` (`<= MAX_UPLOAD_FILE_SIZE=15MB`), exactly 1 validated sRGB JPEG (`image/jpeg`/`image/jpg`, `0xFF 0xD8 0xFF`, `<= 8 MB`, size checked before `getBytes()`) for `SINGLE_IMAGE`/`STORY`, OR exactly 1 MP4 (`video/mp4`, `<= MAX_VIDEO_UPLOAD_SIZE=50MB`, optional JPEG/PNG `cover`) for `REEL` probed via `video-renderer` `POST /probe` (non-buffered `JdkClientHttpRequestFactory`) before storage upload; accepts optional `pillar` and `tone` form fields trimmed and persisted on the created `Job` so Insights breakdowns populate for uploaded posts; returns `503 Service Unavailable` when `video-renderer` is unreachable and performs best-effort `deleteImage`/`deleteVideo` cleanup on partial failures; stores images via `saveImage` and MP4s via streamed `saveVideo(Path, String)`; servlet limits configurable via `MAX_VIDEO_UPLOAD_SIZE=50MB` / `MAX_UPLOAD_FILE_SIZE=15MB` / `MAX_UPLOAD_REQUEST_SIZE=60MB`)
  - `POST /api/v1/carousels/{jobId}/repurpose` (`201 Created` for synchronous `SINGLE_IMAGE`/`STORY`, or `202 Accepted` for async `REEL`; accepts `{ targetFormat, aspectRatio?, slideIndex?, instagramAccountId?, brandKitId?, scheduledAt?, audioTrackId?, targetDurationSeconds?, includeOutro? }`; enforces tenant scoping (`404` on missing or cross-tenant source job) and validates routing before inserting rows; static `SINGLE_IMAGE`/`STORY` dispatches `VisionQaService` asynchronously after returning `201` when `VISION_QA_ENABLED=true` so Gemini latency never stalls HTTP; `REEL` requires `COMPLETED`/`APPROVED`/`PUBLISHED` `CAROUSEL` source with `>= 3` renderable slides, builds `ReelStoryboard` deterministically with **zero LLM calls**, locks `9:16`, persists `sourceJobId` and `tenantId`, and dispatches async rendering)
  - `GET /api/v1/carousels/{jobId}` (job status, `imageUrls`, `pdfUrl`, `tenantId`, `brandKitId`, `instagramAccountId`, `mediaFormat`, `sourceJobId`, `aspectRatio`, `topic`, `caption`, `hashtags`, `carouselJson`, `qaScore`, `qaNotes`, `scheduledAt`, redacted `errorMessage`, `instagramContainerId`, `instagramMediaId`, `dryRun`, `createdAt`, plus 6 additive nullable `REEL` fields: `videoUrl`, `coverUrl`, `durationSeconds`, `videoSizeBytes`, `audioTrackId`, `reelSpecJson`)
  - `GET /api/v1/reels/audio-tracks` (`200 OK` JSON array proxying `video-renderer` `GET /audio-tracks`, or `503 Service Unavailable` `{"error": "..."}` when unreachable; Studio keeps drafts usable and falls back to `"none"` silent AAC)
  - `POST /api/v1/carousels/{jobId}/approve` (approval gate + optional `scheduledAt` as ISO-8601 with explicit offset `Z` / `±HH:mm`; serialized as UTC `Instant` `...Z`)
  - `POST /api/v1/carousels/{jobId}/publish-now` (immediate publish trigger for `APPROVED` jobs; atomically claims `APPROVED -> PUBLISHING`, returns `409 Conflict` otherwise)
  - `POST /api/v1/carousels/{jobId}/retry?resetContainer=false` (resets `PUBLISH_FAILED -> APPROVED`, clears `errorMessage`, optionally clears `instagramContainerId`, returns `409 Conflict` otherwise)
  - `POST /api/v1/carousels/{jobId}/unapprove` (accepts optional `{ clearSchedule: true }`; atomically reverts `APPROVED -> COMPLETED` clearing `scheduledAt` when `clearSchedule=true`; tenant-scoped under `DEFAULT_TENANT_ID = 1L` allowing legacy `NULL` tenant; returns `404` if missing/cross-tenant or `409 Conflict` `{ error, code: "JOB_NOT_APPROVED", status }` otherwise)
  - `DELETE /api/v1/carousels/{jobId}?cleanupAssets=true` (`204 No Content`; atomically deletes `PENDING`, `GENERATING`, `RENDERING`, `COMPLETED`, `APPROVED`, `FAILED`, or `PUBLISH_FAILED` jobs under `DEFAULT_TENANT_ID = 1L` allowing legacy `NULL` tenant, cancels active generation futures cooperatively via managed virtual-thread executor, marks linked `auto_queue_slots` as `SKIPPED` / `error_code='JOB_DELETED'` in the same transaction, preserves repurposed child rows via `source_job_id ON DELETE SET NULL`, cascades `job_image_urls` via Flyway `V8`, emits SSE `event: "deleted"`, and performs best-effort post-commit cleanup of unreferenced Cloudinary/local image/PDF/video assets; returns `404` if missing/cross-tenant or `409 Conflict` `{ error, code: "JOB_NOT_DELETABLE", status }` for `PUBLISHING` or `PUBLISHED`)
  - `POST /api/v1/carousels/bulk-delete` (`200 OK`; accepts `{ jobIds: uuid[] (1..50 unique), cleanupAssets?: boolean }` and returns partial-success `{ deletedIds, skipped: [{ jobId, reason, status }] }`)
  - `GET /api/v1/carousels/{jobId}/events` (SSE real-time status stream with `SecretRedactor`-scrubbed event messages; completes emitters on `COMPLETED`, `FAILED`, `PUBLISHED`, `PUBLISH_FAILED`, and emits `event: "deleted"` on job deletion)
  - `POST /api/v1/carousels/ssr-previews` (`StudioPreviewController`; `200 OK` proxying `{ slides | slide1..5, format: 'carousel'|'single'|'story', aspectRatio?, slideIndex?, brandKitId?, brandTokens? }` to `renderer` `POST /render` without Playwright or `RenderingService.browserLock`; `brandTokens` takes precedence over persisted `brandKitId`; rejects `pdf`/`reel`, invalid Brand Kit tokens/logos, or empty slides with `400 Bad Request`; returns `503 Service Unavailable` `{"error": "..."}` when `renderer` is unconfigured/unreachable; Studio renders returned HTML strictly inside `<iframe sandbox="" srcDoc={html}>`)
  - `POST /api/v1/carousels/slide-revisions` (`SlideAiController` / `SlideAiService`; synchronous on the request thread with zero virtual-thread executors and zero `Job` rows persisted; accepts `{ mode: 'REGENERATE'|'SHORTEN', slide, topic, pillar?, tone?, instruction?, neighborContext? }`; wraps output in `SingleSlidePayload`, locks returned `SlideBlock.type` to the requested type across all 10 subtypes (9 epic v1/v2 subtypes plus `BENTO_GRID`), sanitizes via `CodeValidationService.sanitizeBlock`, retries at most once on empty/malformed/type-mismatched LLM output, returns `400 Bad Request` on invalid mode/unsupported type/length cap violations (`topic > 200`, `instruction > 400`, `neighborContext > 140`) without calling `ChatModel`, and returns `502 Bad Gateway` `{"error": "..."}` on persistent upstream/mismatch failure; **keep localhost/private-only until `auth-service` JWT resource-server wiring lands**)
  - `POST /api/v1/carousels/caption-variants` (`SlideAiController` / `SlideAiService`; synchronous with zero virtual-thread executors and zero `Job` rows persisted; accepts `{ topic, pillar?, tone?, slides (1..10), currentCaption? }`; extracts compact per-slide headline/takeaway summary capped at `<= 2,500` chars; returns `200 OK` with **exact 3** `{ angle, hook, caption <= 2200, hashtags (5..8 without #) }` variants; retries at most once on invalid output, returns `400` on validation errors (`currentCaption > 2200`, empty/invalid `slides`, missing/oversized `topic`) without calling `ChatModel`, and returns `502` on persistent invalid LLM output; wired in Classic Studio (`App.tsx` / `EditorPanel.tsx`; `/auto` keeps read-only generated caption display); **keep localhost/private-only until `auth-service` JWT resource-server wiring lands**)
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
  - `POST /api/v1/discovery/trigger?pillar=Go%20Bites&tone=educational&limit=2` (`202 Accepted`; searches trending GitHub repos with existing silent `List.of()` fallback and queues uncovered ones; scheduled cron `0 0 8 * * MON,WED,FRI` runs in container timezone `TZ=UTC` unless overridden)
- **Daily Auto-Queue Endpoints** (`AutoQueueController`, `/api/v1/auto-queue`, `@CrossOrigin(origins = "*")`, `DEFAULT_TENANT_ID = 1L`):
  - Multi-account night-before scheduler (`AutoQueueScheduler` 60s DB-driven ticker gated by `SCHEDULING_ENABLED=true` AND `AUTO_QUEUE_ENABLED=true`, both default `false`). Default timezone `Asia/Kolkata`, `slotTimes=["09:00","18:00"]` (`03:30Z` / `12:30Z`), `generateAtTime="20:00"`.
  - Routes: `GET /schedules`, `PUT /schedules/{instagramAccountId}`, `PATCH /schedules/{instagramAccountId}/enabled`, `POST /schedules/{instagramAccountId}/trigger-next?date=YYYY-MM-DD`, `GET /slots?from=&to=&tz=&instagramAccountId=`, `POST /slots/{slotId}/skip`, `POST /slots/{slotId}/regenerate`, `POST /slots/{slotId}/invent-and-generate`, `GET/POST /topics`, `POST /topics/invent`, `PATCH/DELETE /topics/{topicId}`.
  - Mixed fixed rotation (`REPO_CARD_LEGACY` falls back to `searchTrendingReposOrThrow` with per-account non-`FAILED` dedupe; non-repo formats require `PENDING` backlog topics). Empty backlog fails loudly (`slot_state=ERROR`, `error_code=NO_TOPIC`) with redacted `AUTO_QUEUE_ALERT` webhook (`NotificationService.notifyAutoQueueAlert`). Gemini topic invention (`/topics/invent` and `/slots/{slotId}/invent-and-generate`) is **button-click only**, never called automatically overnight, and returns `429 Too Many Requests` + `Retry-After` on quota errors via `GenerationControllerAdvice`.
  - Jobs stop at `COMPLETED`; approving an overdue slot (`scheduledAt <= now`) via `POST /api/v1/carousels/{jobId}/approve` publishes immediately on the next `PublisherScheduler` poll. Keep `/api/v1/auto-queue/*` localhost/private-only until `auth-service` JWT resource-server wiring lands. See `docs/auto-queue-setup.md`.
- **Analytics Endpoints** (`AnalyticsController`, `/api/v1/analytics`, `@CrossOrigin(origins = "*")`):
  - `GET /api/v1/analytics/summary` (accepts optional `?instagramAccountId=<uuid>` and optional `from`/`to`/`tz` (`TimestampParser` `[from, to)` semantics) to scope metrics; preserves legacy `totalSamples` counting all rows, `avgEngagementByPillar`, `avgEngagementByTone` — both excluding `null`/blank keys, preserving verbatim casing, rounded to 2 decimals — and `recommendedPillar`; adds `totalPosts`, `lastCollectedAt`, `totals` and `averages` across `views`/`reach`/`likes`/`comments`/`saved`/`shares`/`engagementScore`, and deduplicated `pillarMetrics`/`toneMetrics`/`formatMetrics` (`UNKNOWN` bucket for orphaned/blank formats) computed from the single latest snapshot per unique post keyed by `jobId`, fallback trimmed `instagramMediaId`, fallback row `id`, ordered by `capturedAt DESC, id DESC`, while retaining older snapshot rows in `post_insights` for trends; maps unified `views` from `post_insights.impressions`)
  - `GET /api/v1/analytics/posts` (returns latest deduplicated snapshots joined with `jobs` metadata: `id`, `jobId`, `instagramAccountId`, `instagramMediaId`, `topic`, `mediaFormat`, `thumbnailUrl` from `imageUrls[0]` or `coverUrl`, `pillar`, `tone`, `publishedAt`, `capturedAt`, `views`, `reach`, `likes`, `comments`, `saved`, `shares`, `engagementScore`; accepts optional `instagramAccountId`, `pillar`, `tone`, `mediaFormat`, `sort` (`capturedAt|views|reach|likes|comments|saved|shares|engagementScore`), `dir` (`asc|desc`), and `from`/`to`/`tz` (`TimestampParser` `[from, to)` semantics); preserves orphaned insights with nullable job fields and returns `400 Bad Request` on invalid parameters)
  - `GET /api/v1/analytics/trends` (accepts optional `instagramAccountId` and `from`/`to`/`tz`, defaulting to the last `30` days in `tz`, max `366` days; returns daily buckets `{ date, postCount, views, reach, likes, comments, saved, shares, avgEngagementScore }` using each unique post's latest snapshot captured strictly before that bucket's end so duplicate/carried-forward days never double-count posts)
  - `/insights` **Log Insight** modal (`LogInsightModal.tsx` backed by `POST /api/v1/analytics/insights`): lets users pick an optional published job (or supply a required `pillar`, optional `tone` left blank to inherit from linked job, and optional account/media ID), enter non-negative integer metrics (mapping UI `views` to `impressions` on `CreatePostInsightRequest`), keep form state intact on `400`/network error, and invalidate summary/posts/trends queries on success.
  - `GET /api/v1/analytics/recommended-pillar?candidates=...` (preserves unscoped 1-arg `recommendNextPillar(candidates)` 80/20 epsilon-greedy recommendation)
  - `POST /api/v1/analytics/insights` (accepts `CreatePostInsightRequest` DTO with `jobId`, `instagramAccountId`, `instagramMediaId`, `pillar`, `tone`, and non-negative metrics; copies `job.instagramAccountId` when omitted and rejects mismatches with `400`)
  - `POST /api/v1/analytics/collect` (manually triggers Instagram Insights collection across all `PUBLISHED` jobs with a non-blank `instagramMediaId`, returning `{ collected, skipped, failed }`)
- **Workspace Sync Endpoints** (`DraftController` `/api/v1/drafts`, `BrandKitController` `/api/v1/brand-kits`, `@CrossOrigin(origins = "*")`, single-tenant `DEFAULT_TENANT_ID = 1L`):
  - `GET /api/v1/drafts`, `GET /api/v1/drafts/{id}`, `PUT /api/v1/drafts/{id}` (idempotent upsert preserving full `data` JSON object), `DELETE /api/v1/drafts/{id}`
  - `GET /api/v1/brand-kits`, `GET /api/v1/brand-kits/{id}`, `PUT /api/v1/brand-kits/{id}` (validates `#RRGGBB` colors, `bgStyle`, `fontPair`, `themePreset` (`obsidian-bento` | `matte-dark` | `editorial-paper`, default `obsidian-bento`), strict raster-only base64 `logoDataUrl` (`png|jpeg|jpg|webp`, UTF-8 `<= 512 KB`, matching `^data:image/(?:png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$` in both Studio and `insta-api`, `initials` capped at `4` chars), and `instagramAccountId` parsed via `JsonNode` where omitted preserves, explicit `null` clears, and nonexistent UUID returns `400`), `DELETE /api/v1/brand-kits/{id}` (rejects deleting `builtin-go-ai-tech-neon`)
  - `carousel-maker-ui` keeps IndexedDB as the offline-first local store (`INV-5`), never persists Instagram access tokens/secrets in browser storage (`INV-3`), and performs best-effort write-through + last-write-wins merge sync on mount via `src/utils/workspaceSync.ts`.
- **Database Migrations (Flyway):** `insta-api` runs Flyway (`spring-boot-starter-flyway` + `flyway-database-postgresql`, `baseline-on-migrate=true`, `baseline-version=0`, `ddl-auto=validate`, H2 `MODE=PostgreSQL` in tests) with `V1__baseline_existing_schema.sql`, additive `V2__multi_account_publishing.sql`, additive `V3__single_image_and_story_formats.sql`, additive `V4__reels_video_pipeline.sql`, additive `V5__standardize_timestamps_to_timestamptz.sql`, additive `V6__add_brand_kit_theme_preset.sql` (`brand_kits.theme_preset VARCHAR(32) NOT NULL DEFAULT 'obsidian-bento'`), additive `V7__auto_queue_schedules.sql` (`auto_queue_schedules`, `auto_queue_topics`, `auto_queue_slots`), additive `V8__job_delete_safety.sql` (`ON DELETE CASCADE` on `fk_job_image_urls_job` + `idx_auto_queue_slots_job_id`), `V9__threads_publishing.sql`, `V10__backfill_post_insight_metadata.sql` (backfills missing/blank `post_insights.pillar`/`tone` from linked `jobs` rows), `V11__add_post_insights_lookup_indexes.sql` (adds portable `(job_id, captured_at)` and `(instagram_media_id, captured_at)` lookup indexes on `post_insights`), and `V12__threads_auto_queue.sql` (adds parallel `threads_auto_queue_schedules`, `threads_auto_queue_topics`, and `threads_auto_queue_slots` tables for standalone `THREADS_TEXT` Auto-Queue without modifying `V7` Instagram tables). Terminal `REEL` counts (`PUBLISHED` vs. `PUBLISH_FAILED`) are queryable via `JobRepository.countByMediaFormatAndStatus`.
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
  3. **Non-repo dynamic path (`TUTORIAL`, `COMPARISON`, `DIAGRAM_EXPLAINER`, `LISTICLE`):** Skip `GitHubMetadataService` unconditionally (even when `topic` contains `/`), select the matching prompt (`prompts/deck-{tutorial,comparison,diagram-explainer,listicle}-prompt.st`), call Gemini via `BeanOutputConverter<DynamicDeckPayload>`, and map into `CarouselData.slides[]` without populating `slide1`–`slide5`. Prompts for `TUTORIAL`, `COMPARISON`, and `LISTICLE` support the 3 v2 `SlideBlock` archetypes alongside the 6 baseline types: `STEP_CODE` (`stepNumber 1..10`, single code snippet `<= 10` lines, `instruction <= 220` chars), `VS_TABLE` (`1..6` rows, optional `winner` in `A|B|TIE|null`, optional `verdict`), and `HOOK_STAT` (`variant` in `stat|quote`, `value <= 140` chars; prompts prefer short `<= 12`-char metric tokens like `"90%"` in `value` for `"stat"` with the claim in `headline`, while both Studio and SSR render a bleed-off poster watermark, a 10-block waffle ratio gauge for clean `0–100%` values, and auto-split/char-tier fallback for legacy prose).
  4. Run `CodeValidationService` to strip markdown fences (`slide3`/`slide5` and `slides[]` `CODE_DIFF`/`QUICKSTART_CTA`/`STEP_CODE` blocks via `sanitizeBlock`), warn (without failing) on unbalanced delimiters and v2 archetype density/bound overflows, format valid Go snippets via `gofmt` if installed, allow legacy `slides == null`, and reject non-repo outputs missing/empty/unsupported or outside `3`–`10` slides (naming the format and invalid count).
  5. Persist the job (`tenant_id = 1L`, no `deckFormat` column) and enriched JSON to PostgreSQL (`Job` entity), trigger rendering passing the configured `app.render.export-pdf` flag (`exportPdfEnabled`), and send an optional redacted webhook via `NotificationService` (`app.notifications.webhook-url`) on `COMPLETED` (`notifyJobReady`, format-aware across all 4 formats) and `FAILED` (`notifyJobFailed`).

---

### B. Carousel & Reels Rendering Modules (`renderer` SSR Sidecar + Playwright + `video-renderer`)

- **Reels Video Sidecar (`video-renderer`, Node.js 22, port `3002`, `mem_limit: 2g`, concurrency `= 1`):**
  - `ReelStoryboardService` generates fresh storyboards (`3–8` scenes clamped to `2.0–8.0s`, code fences stripped, headlines `<= 100` chars) via `prompts/reel-storyboard-prompt.st` OR deterministically maps carousel `carouselJson` with zero LLM calls on repurpose.
  - `ReelRenderingService` requests chrome-free `9:16` `story` HTML frames per scene from `renderer` (`:3001`), rewrites unique `slide-N-wrap`/`slide-N` IDs and `N / total` counters, builds an optional `2.5s` Brand Kit outro card, and calls `VideoRendererClient.renderReel` (retries once after `10s` on `429` busy; authenticates via `X-Renderer-Token` when `VIDEO_RENDERER_TOKEN` is set).
  - `video-renderer` captures frames via Playwright/Chromium, encodes `1080×1920` H.264/AAC (`yuv420p`, `48 kHz` stereo, `+faststart`, `<= 50 MB` with single lower-bitrate retry) via FFmpeg with optional audio bed or silent `anullsrc` AAC fallback, validates via `ffprobe`, extracts a cover JPEG, and exposes `GET /artifacts/{renderId}[/cover]`, `DELETE /artifacts/{renderId}`, `GET /audio-tracks`, and `POST /probe` (SSRF-guarded HTTPS URLs or `video/mp4` multipart). `insta-api` streams artifacts to temp files, uploads via `StorageService.saveVideo(Path, String)` (`resource_type: "video"` on Cloudinary), and deletes temp files + sidecar artifacts in `finally`. See `docs/reels-video-setup.md`.

**Current Approach: Live React SSR Sidecar + Warm Playwright Pool**
- `renderer` runs as a Node.js SSR HTTP service (`POST /render` on port `3001`, zero browser CORS headers) using `ReactDOMServer.renderToStaticMarkup` with async-prewarmed SSR **Shiki** (`shiki` + `@shikijs/transformers`, themes `vesper`, `github-dark`, `github-light`, supporting `[!code focus]`, `[!code ++]`/`[!code --]`, and optional line numbers; Prism removed), a single consolidated stylesheet **`renderer/src/templates/shared/base-slide.css`** (mirrored byte-identically to `carousel-maker-ui/src/styles/base-slide.css` and enforced by `carousel-maker-ui/tests/baseSlideCssParity.test.ts`, replacing legacy `slide1–5/styles.css` and `obsidian-bento.css`), Editorial Theme System presets (`obsidian-bento`, `matte-dark`, `editorial-paper`) via semantic CSS variables (`--color-*`, `--font-*`, `--type-*`, `--radius-*`, `--surface-*`, `--ink-*`, `--border-hairline`, `--diagram-*`), `BENTO_GRID` (10th archetype: 2–3 asymmetric cells mixing `stat`, `checklist`, and `snippet <= 10 lines`), layered `LR`/`TB` SVG architecture diagrams (`DiagramSlide` with optional subsystem role icons `db|cache|queue|api|client` and `18px–19px` edge labels), and inlined base64 background assets. It bundles open-license Latin `.woff2` subsets (`Space Grotesk` `500/700`, `JetBrains Mono` `400/600/700`, `Lora` `600/700`) under `renderer/src/assets/fonts/`, embedding `@font-face` `data:font/woff2;base64,...` rules only for the active `fontPair` (`system-mono` emits zero font bytes; zero external `<link href="https://...">` tags). When `brand.isCustom` is true, it omits the default raster background and applies `.slide-inner--bg-{solid,grid,radial}` matching Studio. Both Studio and SSR `SlideWrapper` render valid raster `logoDataUrl` at `36px × 36px` inside `.slide-header-left` beside `.slide-badge` (omitting invalid/absent logos). Default `format: 'carousel'` and `format: 'pdf'` render at **`4:5` (`1080×1350`)** with explicit `aspectRatio: '1:1'` (`1080×1080`) selectable; single-frame `format: 'single'` supports `1:1` (`1080×1080`) and `4:5` (`1080×1350`, default `4:5`), and `format: 'story'` renders `9:16` (`1080×1920`, `260px` top/bottom safe-zone padding and footer offset, zero visible guide chrome), forwarding `slideNumber`/`totalSlides` (`1 / 1`) on `Slide1`–`Slide5` and `DiagramSlide`, overriding `single` CTA with non-blank `brand.ctaFooter` (else `"Save Post 🔖"`), forcing `story` CTA to `""`, applying the non-final-slide `Swipe →` rule on `carousel`/`pdf`/`reel`, and rejecting invalid `format`/`aspectRatio` combos (including non-empty `aspectRatio` on `reel` or `9:16` on `carousel`/`pdf`/`single`) with `400`.
- `RenderingService` in `insta-api` requests the single-pass multi-slide HTML from `renderer`, injecting optional `BrandKitRepository` and forwarding both `theme` (`primary`, `secondary`, `accent`, `neon`, `bgStyle`, `fontPair`) and `brand` (`name`, `handle`, `initials`, `logoDataUrl`, `bgStyle`, `fontPair`, `ctaFooter`, `isCustom`) via `BrandThemePayload` when `job.brandKitId` is present (logging a single `WARN` naming `brandKitId` and rendering without overrides when missing/deleted). For legacy 5-slide `CAROUSEL` payloads it falls back to Thymeleaf templates in `src/main/resources/templates/v1` if the sidecar is unreachable; for variable-length `slides[]` decks and static `SINGLE_IMAGE`/`STORY` frames it fails fast with an `IllegalStateException` naming the unreachable/invalid SSR renderer instead of falling back to empty legacy templates. In `renderer/src/renderer/renderTemplate.tsx`, `buildQrDataUri` omits automatic GitHub QR codes for non-repo `slides[]` decks containing no `REPO_HERO` slide even when `topic` contains `/`.
- A warm, persistent headless Chromium `Browser` instance (Java Playwright) loads the HTML, runs a DOM overflow QA check (`scrollHeight > clientHeight + 4`) that auto-scales `--code-font-size` / `--body-font-scale` if needed, and either screenshots each `#slide-i` locator as PNG at **`1080×1350`** (`4:5` default `CAROUSEL`), optionally generates a **`1080×1350`** PDF via the sidecar (`format: "pdf"`), and optionally scores slide 1 with `VisionQaService` (`app.qa.vision-enabled=false` by default; supports PNG and JPEG across `1:1`, `4:5`, and `9:16` `260px` Story safe-zone prompts, plus an unwired `REEL` cover prompt, returning sentinel `-1` on skip/error rather than fail-open `100` with secret-redacted error notes), OR — for `SINGLE_IMAGE`/`STORY` — sets the viewport to the job's `aspectRatio` dimensions (`1080×1080`, `1080×1350`, or `1080×1920`), captures a single sRGB JPEG directly from Playwright stepping quality down (`90, 80, 70, 60, 50, 40, 30`) to stay `<= 8 MB` (throwing `IllegalStateException` if still `> 8 MB` at minimum quality), and runs `VisionQaService` against the rendered JPEG using the matching aspect-ratio prompt. Artifacts upload in parallel on Java 21 virtual threads via `StorageService`. Note: `Slide5.tsx` supports an optional `fileName` prop directly in `renderer` (not currently exposed on `insta-api` DTOs).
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
- **`REEL` (`9:16` H.264/AAC MP4 `3–60s`, `<= 50 MB`, `faststart`):**
  - Pre-flight validates HTTPS `videoUrl` (and HTTPS `coverUrl` if present), `durationSeconds` (`3–60s`), `videoSizeBytes` (`<= 50 MB`), and `reelSpecJson` `VideoProbe` compliance (`1080×1920`, `h264`, `aac`, `yuv420p`, `23–60` fps, `hasFastStart=true`).
  - Live mode posts `POST /<ig-user-id>/media` with `media_type=REELS`, `video_url`, `caption`, optional `cover_url`, and `share_to_feed=true`, persists `instagramContainerId` immediately, polls via dedicated `instagram.reel-poll-max-attempts=30` / `instagram.reel-poll-interval-ms=5000` (`150s` ceiling), and retains `instagramContainerId` on `ERROR`/`EXPIRED`/timeout for idempotent retry. Dry-run logs the validated `[DRY RUN]` summary and skips `media_publish` (`INV-5`).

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
- **Token-Expiry Diagnostics & Webhook Alerting**: On HTTP `401`/`403` or Meta `OAuthException` (e.g., code `190`), `InstagramPublisherService` logs a redacted warning naming the account handle (and rotation guidance) for DB-backed accounts, or `INSTAGRAM_ACCESS_TOKEN` for legacy global fallback jobs. `NotificationService` sends additive, recursively `SecretRedactor`-redacted webhooks (blank `NOTIFICATION_WEBHOOK_URL` is a no-op; `https://` required unless `NOTIFICATION_ALLOW_INSECURE_HTTP=true`; redirects disabled) for `JOB_READY` (all 4 formats, including `REEL` `videoUrl`/`coverUrl`, showing `N/A` for unscored `-1` QA), `JOB_FAILED`, `PUBLISH_FAILED` (including `instagramMediaId` reconciliation or `instagramContainerId` / `resetContainer=false` / `/publish-now` guidance), and `TOKEN_EXPIRING_SOON` / `TOKEN_EXPIRED` alerts dispatched by `AccountExpiryMonitor` (gated by `SCHEDULING_ENABLED=true`, default interval `21600000ms` / 6h, in-memory cooldown `24h`, min `1h` clamped with warning, stamped only on successful delivery). On startup, `JobRecoveryService` transitions interrupted jobs atomically, recovers `PUBLISHING` jobs with `instagramMediaId` to `PUBLISHED`, preserves `instagramContainerId` with actionable retry guidance on remaining `PUBLISHING` jobs, and dispatches failure webhooks asynchronously.
- **Scheduling & Resilience**: `InstagramPublisherService` targets configurable `INSTAGRAM_API_URL` (default `https://graph.facebook.com/v25.0`) with Resilience4j `@Retry(name = "instagram")` (3 attempts, 10s initial wait, 2× exponential backoff on `429 TooManyRequests`). `PublisherScheduler` polls every 60s for `APPROVED` jobs whose `scheduledAt` is null or in the past. All `@Scheduled` tasks (`PublisherScheduler`, `AccountExpiryMonitor`, `GitHubDiscoveryService` cron `0 0 8 * * MON,WED,FRI` gated by `app.discovery.enabled=false`, and hourly `AnalyticsService` gated by `app.analytics.enabled=false`) are inactive unless `SCHEDULING_ENABLED=true` (`SchedulerConfig`).
- See `docs/instagram-publishing-setup.md` and `docs/multi-account-setup.md` for full env-var configuration, AES-GCM key setup, dry-run validation, and live unattended setup.

---

### D. Analytics & Feedback Loop Module

- **Data Collection**: When `SCHEDULING_ENABLED=true` and `ANALYTICS_ENABLED=true` (`app.analytics.enabled=true`, both default `false`), `AnalyticsService` polls every hour (`fixedDelay = 3600000`) and hits Graph API `/{media_id}/insights?metric=views,reach,saved,shares` (using unified `views`, stored in the existing `impressions` column, since Meta deprecated `impressions` in Graph API v22.0+) plus best-effort `GET /{media_id}?fields=like_count,comments_count` for `PUBLISHED` jobs, skipping legacy jobs with blank `pillar` (WARN log, `skipped++`), resolving credentials independently per job inside a per-job `try/catch` (redacting warnings via `SecretRedactor` and continuing remaining accounts on failure), and copying `job.instagramAccountId` onto new `PostInsight` rows. Collection can also be triggered on demand via `POST /api/v1/analytics/collect`. Manual entries are posted via `POST /api/v1/analytics/insights` using `CreatePostInsightRequest` DTO (resolves missing `pillar`/`tone` from `jobId` when present and rejects insights with no `pillar` with `400 Bad Request`).
- **Store**: JPA entity `PostInsight` mapped to PostgreSQL table `post_insights` (managed by Flyway `V1`/`V2`/`V10`/`V11`; see §3.A for latest-snapshot deduplication, `/posts`, `/trends`, and `LogInsightModal` contracts):
  - `id` (UUID), `jobId` (UUID), `instagramAccountId` (UUID, nullable), `instagramMediaId`, `pillar`, `tone`
  - `impressions`, `reach`, `saved`, `shares`, `likes`, `comments`
  - `engagementScore` = `round(((saved * 3 + shares * 4 + likes + comments * 2) / max(reach, 1)) * 10000) / 100`
  - `capturedAt` (`TIMESTAMPTZ` / UTC `Instant` creation timestamp)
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
| **Rendering** | React SSR Sidecar (`renderer`, Node.js `:3001`) + Java Playwright (Chromium) + decoupled `video-renderer` (`:3002`, Playwright + FFmpeg + `ffprobe`) | Lightweight HTML/SVG SSR with Thymeleaf `v1` fallback, plus isolated `9:16` H.264/AAC MP4 Reel rendering (`mem_limit: 2g`, concurrency `= 1`). |
| **Media Hosting** | Local disk (`./output/`, default) or Cloudinary (`app.render.use-cloudinary=true`) | Streamed `saveVideo(Path, String)` (`resource_type: "video"`) provides public HTTPS MP4 URLs (50 MB cap under Cloudinary Free 100 MB limit). |
| **Resilience** | Resilience4j (`@Retry`) | Exponential backoff retry on Instagram Graph API `429 TooManyRequests`. |
| **Database** | PostgreSQL (Supabase compatible) | Stores `jobs`, `job_image_urls`, and `post_insights` (H2 used in tests). |
| **Deployment** | Docker + `docker-compose.yml` | Packages services with Playwright/Chromium dependencies. |
