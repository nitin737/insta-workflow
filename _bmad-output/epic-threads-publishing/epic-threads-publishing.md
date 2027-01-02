---
type: epic
title: "Threads publishing and auto-generated text posts"
status: in-progress
covers: []
okrs: ["OKR-1", "OKR-2", "OKR-3", "OKR-4"]
invariants: ["INV-1", "INV-2", "INV-3", "INV-4", "INV-5", "INV-6"]
sources:
  - docs/plan/feature-threads-publishing-1.md
  - docs/specs/automation_spec.md
  - _bmad-output/epic-threads-publishing/arch-epic-threads/arch-epic-threads.md
  - _bmad-output/epic-threads-publishing/arch-epic-threads/contract.yaml
companions:
  - _bmad-output/epic-threads-publishing/arch-epic-threads/arch-epic-threads.md
  - _bmad-output/epic-threads-publishing/arch-epic-threads/contract.yaml
  - carousel-maker-ui/DESIGN.md
after: []
refined: true
risk: high
---

# Threads publishing and auto-generated text posts

## Description

Adds Meta Threads (`graph.threads.net/v1.0`) publishing and night-before Auto-Queue text generation to `insta-api` and `carousel-maker-ui`. Operators register Threads accounts with dedicated AES-256-GCM encrypted tokens (`THREADS_TOKEN_ENCRYPTION_KEY`), manually cross-post `CAROUSEL`, `SINGLE_IMAGE`, and `REEL` jobs independently of Instagram status, automatically draft standalone `THREADS_TEXT` posts (`<= 500` chars across 6 styles including GitHub-grounded `REPO_NOTE`) without invoking Playwright or `renderer`, review/edit drafts in `/auto-queue`, and track Threads insights and daily quota usage.

## Outcome

Operators can publish existing Instagram media formats to Threads on demand and run a zero-renderer Auto-Queue for standalone Threads text posts with human review before anything goes live.

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-1 | Threads cross-post reliability (`CAROUSEL`, `SINGLE_IMAGE`, `REEL`) | 0% (not supported) | Dry-run + mocked live tests pass for all 3 formats & retry | Live dry-run verified on real job with redacted errors | Live publish succeeds with zero IG status interference | `insta-api` tests + `jobs.threads_status` logs | S1 |
| OKR-2 | `THREADS_TEXT` Auto-Queue draft validity | 0% (manual only) | 100% of generated drafts satisfy `1 <= length <= 500` and `<= 5` unique URLs | `REPO_NOTE` grounds verified GitHub metadata with dedupe | Zero Playwright/renderer calls across 10 consecutive Auto-Queue runs | `ThreadsTextGenerationService` tests + slot logs | S2 |
| OKR-3 | Studio & Auto-Queue UI completeness | No Threads UI | Account CRUD, Brand Kit link, cross-post toggle, and `/auto-queue` switcher work | Live `X / 500` lint blocks invalid Threads submissions | All existing IG flows unchanged in Studio regression checks | `carousel-maker-ui` unit tests, typecheck, and build | S3 |
| OKR-4 | Threads observability coverage | No Threads metrics | `post_insights` ingests Threads metrics and `/publishing-limit` returns 24h quota | UI displays remaining quota per connected account | Scoped analytics summary distinguishes `INSTAGRAM` vs `THREADS` | `AnalyticsService` + controller tests | S4 |

## Invariants

- **INV-1 — Additive schema:** Flyway migrations `V9`, `V12`, and `V13` shall leave existing `instagram_accounts`, `V7` `auto_queue_*` tables, and Instagram FK constraints unaltered.
- **INV-2 — Independent publish lifecycle:** `jobs.threads_status` transitions shall never modify, block, or revert `jobs.status` (Instagram publish status).
- **INV-3 — Dedicated key isolation:** Threads access tokens shall be encrypted with `THREADS_TOKEN_ENCRYPTION_KEY` (AES-256-GCM, `{tenantId}:{accountId}` AAD) and never logged, serialized in `toString()`, or returned raw in API responses.
- **INV-4 — Dry-run safety:** WHEN `threads.dry-run=true` (default), `ThreadsPublisherService` shall validate URLs, text bounds, and credentials without calling `threads_publish`.
- **INV-5 — Zero renderer path for `THREADS_TEXT`:** `MediaFormat.THREADS_TEXT` jobs shall never invoke `RenderingService`, `renderer`, Playwright `browserLock`, `video-renderer`, or `StorageService`.
- **INV-6 — Redacted errors:** IF any Threads API call, decryption, or generation fails, THEN `insta-api` shall scrub secrets via `SecretRedactor.redact(...)` before persisting errors, logging, emitting SSE events, or firing webhooks.

## Requirements

- **REQ-01 — Threads account registry:** WHEN an operator calls `POST /api/v1/threads-accounts` with `threadsUserId`, `handle`, and `accessToken`, `insta-api` shall encrypt the token with `THREADS_TOKEN_ENCRYPTION_KEY` (AES-256-GCM) and return `201 Created` without raw token material.
- **REQ-02 — Account registry validation & guards:** IF `THREADS_TOKEN_ENCRYPTION_KEY` is missing/invalid, a duplicate `(tenant_id, threads_user_id)` exists, or delete targets a referenced account, THEN `insta-api` shall return `503`, `409`, or `409` respectively.
- **REQ-03 — Credential resolution precedence:** `ThreadsCredentialResolver` shall resolve credentials in strict order: `job.threadsAccountId` → `brandKit.threadsAccountId` → global `ThreadsProperties` (solely when both IDs are null), failing with `AccountCredentialException` for missing/disconnected/expired/undecryptable linked accounts.
- **REQ-04 — Format dispatch & `STORY` rejection:** WHEN publishing a job to Threads, `ThreadsPublisherService` shall map `CAROUSEL` (`>= 2` URLs) → `CAROUSEL`, `CAROUSEL` (`1` URL) / `SINGLE_IMAGE` → `IMAGE`, `REEL` → `VIDEO`, and `THREADS_TEXT` → `TEXT`, and reject `STORY` with `400 Bad Request`.
- **REQ-05 — Text bounds & IG caption derivation:** IF explicit `threadsText` exceeds `500` characters or contains `> 5` unique URLs, THEN `insta-api` shall return `400 Bad Request`; WHEN cross-posting with blank `threadsText`, `insta-api` shall strip trailing hashtag blocks if needed and truncate `job.caption` cleanly at a word boundary to `<= 500` characters.
- **REQ-06 — Idempotent container persistence & retry:** `ThreadsPublisherService` shall persist `threadsContainerId` immediately after container creation, short-circuit when `threadsMediaId` already exists, retry HTTP `429` via Resilience4j (`threads` instance), and expose `POST /api/v1/carousels/{jobId}/publish-threads` and `POST /api/v1/carousels/{jobId}/retry-threads`.
- **REQ-07 — Scheduler, recovery, expiry alerts & setup doc (OKR-1):** `PublisherScheduler` shall atomically claim `threads_status = 'PENDING'` rows (`PENDING -> PUBLISHING -> PUBLISHED | PUBLISH_FAILED`) independently of `jobs.status`; `JobRecoveryService` shall recover stuck `threads_status = 'PUBLISHING'` rows on startup; `AccountExpiryMonitor` shall alert on expiring Threads tokens; and Story 1 shall deliver `docs/threads-publishing-setup.md` plus `.env.example` updates.
- **REQ-08 — `THREADS_TEXT` format & zero-renderer generation:** `MediaFormat` shall include `THREADS_TEXT`, and `ThreadsTextGenerationService` shall generate text-only posts (`<= 500` chars, `<= 5` unique URLs, max 1 retry) via `prompts/threads-text-post-prompt.st` and `ChatModel`, persisting `status = COMPLETED`, `publishToThreads = true`, `threadsStatus = NULL` without calling `RenderingService` or `StorageService`.
- **REQ-09 — `REPO_NOTE` GitHub grounding vs. backlog styles:** WHEN a `THREADS_TEXT` slot uses `post_style = REPO_NOTE` with no pending backlog topic, `ThreadsAutoQueueService` shall fall back to `GitHubDiscoveryService.searchTrendingReposOrThrow` with per-`threadsAccountId` non-`FAILED` dedupe and ground `owner/repo` via `GitHubMetadataService`; for `HOT_TAKE`, `TIP`, `MINI_STORY`, `QUESTION`, and `LIST_SHORT`, it shall skip GitHub and fail loudly with `slot_state = ERROR`, `error_code = NO_TOPIC`, and a redacted `AUTO_QUEUE_ALERT` webhook if the backlog is empty.
- **REQ-10 — Threads Auto-Queue scheduler, endpoints & quota handling (OKR-2):** `ThreadsAutoQueueController` shall expose `/api/v1/threads-auto-queue/{schedules,slots,topics}` mirroring `AutoQueueController` (button-click-only `AutoQueueTopicInventionService`, Gemini `429` via `GeminiErrorParser`), and `AutoQueueScheduler` shall process due Threads schedules in its 60s tick using `inter-job-delay-ms` without acquiring Playwright `browserLock`.
- **REQ-11 — Threads accounts & Brand Kit UI:** `carousel-maker-ui` shall provide Threads account CRUD (no raw tokens stored in browser storage) and optional linked Threads account selection inside `BrandKitBar`.
- **REQ-12 — Cross-post controls & `lintThreadsText`:** `QueueJobDrawer` / `PublishToInstagramAction` shall provide an opt-in "Also publish to Threads" control (disabled for `STORY`), an editable `threadsText` input with live `X / 500` char and `<= 5` unique URL checks via `publishLinter.ts`, and an independent Threads status badge + Retry action.
- **REQ-13 — `/auto-queue` Threads switcher & text review pane (OKR-3):** `/auto-queue` shall provide an `Instagram` | `Threads` switcher reusing existing toolbar, review desk, schedule, backlog, and topic-invention modals, rendering an editable plain-text `500`-char composer inside `SlotReviewPane` for `THREADS_TEXT` slots.
- **REQ-14 — Threads insights collection:** `AnalyticsService` shall ingest post insights from `graph.threads.net` for Threads-published jobs into `post_insights` (`platform = 'THREADS'`, `threads_account_id`, `threads_media_id`) without breaking existing Instagram insights queries.
- **REQ-15 — Publishing limit endpoint & quota display (OKR-4):** `GET /api/v1/threads-accounts/{id}/publishing-limit` shall proxy `GET /{threads-user-id}/threads_publishing_limit` (returning `502` on upstream failure) and expose remaining 24h quota usage in the Threads account UI.

## Story Coverage Matrix

| Story | Chunky Vertical Slice | Requirements Covered | Binding Invariants | OKRs Moved |
| --- | --- | --- | --- | --- |
| **S1** | Threads account registry & dry-run/live media publishing (`insta-api`) | REQ-01, REQ-02, REQ-03, REQ-04, REQ-05, REQ-06, REQ-07 | INV-1, INV-2, INV-3, INV-4, INV-6 | OKR-1 |
| **S2** | Auto-generated standalone `THREADS_TEXT` posts (`insta-api`) | REQ-08, REQ-09, REQ-10 | INV-1, INV-2, INV-5, INV-6 | OKR-2 |
| **S3** | Studio & `/auto-queue` UI for Threads (`carousel-maker-ui`) | REQ-11, REQ-12, REQ-13 | INV-2, INV-3 | OKR-3 |
| **S4** | Threads insights & publishing quota visibility | REQ-14, REQ-15 | INV-1, INV-6 | OKR-4 |

## Done when

- Flyway `V9`, `V12`, and `V13` apply cleanly on PostgreSQL and H2 (`MODE=PostgreSQL`) with all existing Instagram tests passing (`OKR-1`, `INV-1`).
- `CAROUSEL`, `SINGLE_IMAGE`, `REEL`, and `THREADS_TEXT` publish cleanly in dry-run mode (and `STORY` rejects with `400`), with zero Instagram `jobs.status` mutations (`INV-2`, `INV-4`).
- `ThreadsAutoQueueService` drafts `<= 500`-char `THREADS_TEXT` posts across all 6 styles (including `REPO_NOTE` GitHub grounding) with zero calls to `renderer` / Playwright / `StorageService` (`OKR-2`, `INV-5`).
- `carousel-maker-ui` lint tests, typecheck, and production build pass with Threads account management, cross-post controls, and `/auto-queue` switcher (`OKR-3`).
- Threads insights ingest with `platform = 'THREADS'` and `/publishing-limit` returns parsed 24h quota (`OKR-4`).
- `docs/threads-publishing-setup.md`, `.env.example`, and `docs/specs/automation_spec.md` are updated and in sync.

## Boundaries

- Non-goal: Multi-post reply chains / threaded replies (`reply_to_id`).
- Non-goal: Automatic IG → Threads cross-posting on Instagram `AutoQueueSchedule`.
- Non-goal: Generalizing `instagram_accounts` and `threads_accounts` into a single `social_accounts` table.
- Touch point: `renderer`, `video-renderer`, `resume-api`, `gotenberg`, and `auth-service` — consumed unmodified.
- Rollout gate (HITL): Operator verifies `threads_basic`, `threads_content_publish`, and `threads_manage_insights` in Meta Developer Console before setting `THREADS_DRY_RUN=false`.

## References

- plan — docs/plan/feature-threads-publishing-1.md
- architecture — _bmad-output/epic-threads-publishing/arch-epic-threads/arch-epic-threads.md
- contract — _bmad-output/epic-threads-publishing/arch-epic-threads/contract.yaml
- design — carousel-maker-ui/DESIGN.md
- spec — docs/specs/automation_spec.md

## Notes

- Decision (2027-01-01): Cross-posting defaults to manual opt-in per job (`publish_to_threads = FALSE`).
- Decision (2027-01-01): Dedicated `THREADS_TOKEN_ENCRYPTION_KEY` / `THREADS_TOKEN_ENCRYPTION_KEY_VERSION` isolates Threads token encryption from Instagram tokens.
- Decision (2027-01-01): `THREADS_TEXT` rotation styles are `HOT_TAKE`, `TIP`, `MINI_STORY`, `QUESTION`, `LIST_SHORT`, and `REPO_NOTE` (grounded via `GitHubMetadataService` / `GitHubDiscoveryService`).
- Decision (2027-01-01): Additive tables (`threads_accounts`, `threads_auto_queue_*`) chosen over altering `V7` `auto_queue_*` tables to preserve existing Instagram FK constraints.
