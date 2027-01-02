# Feature Plan: Threads Publishing Support (`feature-threads-publishing-1`)

> **Status:** Proposed (Architecture & Reuse Plan)  
> **Scope:** `insta-api`, `carousel-maker-ui`, `docs/threads-publishing-setup.md` (no changes needed to `renderer`, `video-renderer`, `auth-service`, or `resume-api`)

---

## 1. Executive Summary

Meta's **Threads API** (`https://graph.threads.net/v1.0`) uses the **exact same two-step container → poll → publish model** and public HTTPS media URL requirement as our existing Instagram Graph API (`v25.0`) integration. Because of that, roughly **80% of our existing `insta-api` and `carousel-maker-ui` setup can be reused directly** with zero new microservices and zero changes to rendering or media hosting.

This plan covers **two complementary capabilities**:
1. **Cross-post media publishing:** Publish existing `CAROUSEL`, `SINGLE_IMAGE`, and `REEL` jobs to Threads alongside Instagram.
2. **Auto-generated standalone Threads text posts (Auto-Queue for Threads):** Mirror the existing carousel `AutoQueueScheduler` / topic backlog / night-before review desk flow to automatically draft **text-only Threads posts (`<= 500` chars)** — with **zero `renderer`, Playwright, or Cloudinary involvement** — stopping at human review (`COMPLETED`) before publishing.

**Key differences to handle explicitly:**
1. **Separate host & endpoints:** `https://graph.threads.net/v1.0` (`/{threads-user-id}/threads` and `/{threads-user-id}/threads_publish`) instead of `https://graph.facebook.com/v25.0` (`/{ig-user-id}/media` and `/{ig-user-id}/media_publish`).
2. **Separate credentials & scopes:** Threads has its own `threads_user_id` and OAuth token (`threads_basic`, `threads_content_publish`, optional `threads_manage_insights`). It cannot reuse an Instagram Graph API token directly.
3. **Hard 500-character text cap** (vs. Instagram's 2,200-char caption) and **max 5 unique links** per post.
4. **No `STORY` format:** Threads supports `TEXT`, `IMAGE`, `VIDEO`, and `CAROUSEL` (`2–20` items). `STORY` jobs cannot publish to Threads directly (reject with `400`).
5. **Independent publish lifecycle:** If a single generated job cross-posts to both Instagram and Threads, one platform failing must not corrupt or block the other.

---

## 2. Existing Setup Reuse Matrix

| Existing Component | Reuse Strategy | Exact Changes Needed |
| :--- | :--- | :--- |
| **`renderer` (`:3001`)** | **Reuse 100% as-is** | None. Generates PNGs (`4:5`/`1:1`) and JPEGs already compatible with Threads image/carousel posts. |
| **`video-renderer` (`:3002`)** | **Reuse 100% as-is** | None. Produces H.264/AAC MP4s with `faststart` compatible with Threads `VIDEO` posts. |
| **`CloudinaryStorageService` / `StorageService`** | **Reuse 100% as-is** | None. Threads requires public HTTPS URLs just like Instagram; existing `imageUrls` and `videoUrl` work directly. |
| **`InstagramTokenCryptoService`** | **Reuse 100% as-is** | Same AES-256-GCM envelope (`v1:<keyVersion>:<iv>:<ciphertext>`) and `{tenantId}:{accountId}` AAD. Optionally alias/reuse for Threads tokens under the same `INSTAGRAM_TOKEN_ENCRYPTION_KEY` (or rename to `TokenCryptoService` later if desired — not required for MVP). |
| **`SecretRedactor`** | **Reuse 100% as-is** | Already scrubs `access_token=...` across logs, `errorMessage`, and SSE events. |
| **`NotificationService`** | **Reuse with small additive tweak** | Already redacted, HTTPS-enforced webhook client. Add optional `platform` field or Threads-aware failure/expiry labels (keeping existing payload backwards-compatible). |
| **`JobRecoveryService`** | **Reuse with small additive tweak** | On startup, also check `threadsContainerId` / `threadsMediaId` so interrupted Threads publishes recover cleanly. |
| **`GenerationService` / `SlideAiService` / `CodeValidationService`** | **Reuse 95%** | Existing slides, image rendering, and topics work as-is. Add a **500-char Threads caption formatter/truncator** (or optional AI caption variant targeted at `<= 500` chars) so Instagram captions don't get rejected by Threads. |
| **`AutoQueueScheduler` & `AutoQueueController`** | **Reuse pattern (Phase 2 — first-class)** | Existing night-before DB-driven schedule/slot/topic backlog architecture (`V7__auto_queue_schedules.sql`) maps cleanly to **Threads text post auto-generation** — without Playwright/Cloudinary. Add a `THREADS_TEXT` format/mode (or parallel `threads_auto_queue_*` tables) reusing `AutoQueueTopicInventionService` (explicit button-click only), `NotificationService.notifyAutoQueueAlert`, and `GeminiErrorParser` `429` handling. |
| **`InstagramAccount` / `instagram_accounts` table** | **Keep separate OR generalize** | **Recommended:** Add a parallel `threads_accounts` table (minimal blast radius, zero risk to existing Instagram FK constraints/queries/UI) rather than overloading `instagram_accounts`. See Section 4 (ADR). |
| **`InstagramPublisherService` / `PublisherScheduler`** | **Reuse pattern; add `ThreadsPublisherService`** | Extract shared container-polling/HTTPS-validation/redaction helpers if convenient, and add `ThreadsPublisherService` + `ThreadsProperties` (`threads.*`) using Resilience4j `@Retry(name = "threads")`. |
| **`AnalyticsService` & `PostInsight`** | **Reuse in Phase 3** | Add nullable `platform` (`INSTAGRAM` \| `THREADS`, default `INSTAGRAM`) and `threads_account_id` to `post_insights`. Call `GET /{media-id}/insights` on `graph.threads.net` for Threads posts. |
| **`carousel-maker-ui`** | **Reuse patterns & components** | Mirror `InstagramAccountsModal` → `ThreadsAccountsModal` (or tabbed "Connected Accounts" modal), add a "Publish to Threads" toggle/action in `QueueJobDrawer` / `PublishToInstagramAction`, and show a 500-char Threads text counter in `publishLinter.ts`. |

---

## 3. Recommended Architecture (Low Blast Radius)

### Option Comparison for Multi-Platform Accounts & Job State

| Decision | Option A: Generalize existing IG tables (`platform` column) | Option B (Recommended): Additive Threads tables/columns |
| :--- | :--- | :--- |
| **Schema risk** | Medium/High — touches `V1–V8` assumptions, unique constraints, FKs on `brand_kits`, `jobs`, `auto_queue_schedules`, and every IG repo query. | **Low** — purely additive Flyway `V9`, zero breaking changes to existing Instagram APIs or tests. |
| **Independent cross-posting** | Awkward on `jobs` (one `instagramContainerId` / `instagramMediaId` / `status` cannot represent both IG and Threads cleanly). | **Clean** — separate `threads_container_id`, `threads_media_id`, `threads_status`, `threads_error_message` on `jobs` (or a dedicated `job_publications` table if 3+ platforms are planned soon). |
| **Future platforms (X, LinkedIn)** | Cleaner eventually if generalized to `social_accounts` + `job_publications`. | Easy to refactor into `job_publications` later once 2 real platforms exist in production. |

**Winston's lean:** For Threads specifically (2nd platform), go with **additive `threads_accounts` + additive `jobs.threads_*` columns** (or `job_publications` right away **only if** you already plan to add LinkedIn/X in the next sprint). Additive columns keep `insta-api` changes small, preserve all existing Instagram routes/contracts untouched, and allow independent retry of Threads without touching an already-published Instagram post.

---

## 4. Detailed Technical Design

### 4.1 Configuration & Environment Variables (`insta-api` + `.env.example`)

Add `ThreadsProperties` (`@ConfigurationProperties(prefix = "threads")`):

```properties
# Threads API Configuration
threads.api-url=${THREADS_API_URL:https://graph.threads.net/v1.0}
threads.dry-run=${THREADS_DRY_RUN:true}
threads.poll-max-attempts=${THREADS_POLL_MAX_ATTEMPTS:10}
threads.poll-interval-ms=${THREADS_POLL_INTERVAL_MS:1500}
threads.video-poll-max-attempts=${THREADS_VIDEO_POLL_MAX_ATTEMPTS:30}
threads.video-poll-interval-ms=${THREADS_VIDEO_POLL_INTERVAL_MS:5000}
threads.account.id=${THREADS_ACCOUNT_ID:}
threads.access.token=${THREADS_ACCESS_TOKEN:}

# Resilience4j Retry for Threads 429 rate limits
resilience4j.retry.instances.threads.max-attempts=3
resilience4j.retry.instances.threads.wait-duration=10s
resilience4j.retry.instances.threads.enable-exponential-backoff=true
resilience4j.retry.instances.threads.exponential-backoff-multiplier=2
resilience4j.retry.instances.threads.retry-exceptions=org.springframework.web.client.HttpClientErrorException$TooManyRequests
```

- Reuse `INSTAGRAM_TOKEN_ENCRYPTION_KEY` / `INSTAGRAM_TOKEN_ENCRYPTION_KEY_VERSION` initially so operators don't have to manage a second AES-256 key (document clearly in `docs/threads-publishing-setup.md`).
- Default `THREADS_DRY_RUN=true` to match `INSTAGRAM_DRY_RUN=true`.

### 4.2 Database Migration (`V9__threads_publishing.sql`)

```sql
-- V9 additive migration for Threads publishing support.

CREATE TABLE IF NOT EXISTS threads_accounts (
    id UUID PRIMARY KEY,
    tenant_id BIGINT NOT NULL,
    threads_user_id VARCHAR(128) NOT NULL,
    handle VARCHAR(128) NOT NULL,
    display_name VARCHAR(255),
    encrypted_access_token TEXT,
    token_expires_at TIMESTAMP WITH TIME ZONE,
    token_updated_at TIMESTAMP WITH TIME ZONE,
    status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT uk_threads_accounts_tenant_user UNIQUE (tenant_id, threads_user_id)
);

CREATE INDEX IF NOT EXISTS idx_threads_accounts_tenant_id ON threads_accounts (tenant_id);

ALTER TABLE brand_kits
    ADD COLUMN IF NOT EXISTS threads_account_id UUID REFERENCES threads_accounts (id) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS idx_brand_kits_threads_account ON brand_kits (threads_account_id);

ALTER TABLE jobs
    ADD COLUMN IF NOT EXISTS threads_account_id UUID REFERENCES threads_accounts (id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS publish_to_threads BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS threads_status VARCHAR(32),
    ADD COLUMN IF NOT EXISTS threads_container_id VARCHAR(128),
    ADD COLUMN IF NOT EXISTS threads_media_id VARCHAR(128),
    ADD COLUMN IF NOT EXISTS threads_text TEXT,
    ADD COLUMN IF NOT EXISTS threads_error_message TEXT;

CREATE INDEX IF NOT EXISTS idx_jobs_threads_account_id ON jobs (threads_account_id);
CREATE INDEX IF NOT EXISTS idx_jobs_threads_status ON jobs (threads_status);
```

*Notes:*
- `threads_status` values: `NULL` (not queued for Threads), `PENDING`, `PUBLISHING`, `PUBLISHED`, `PUBLISH_FAILED`.
- `threads_text` stores the optional Threads-specific post text (`<= 500` chars); if blank, `ThreadsPublisherService` derives a safe truncated summary from `job.caption` (respecting word boundaries + hashtags cap).

### 4.3 Publishing Flow (`ThreadsPublisherService`)

Map existing `MediaFormat` values to Threads container calls:

| Existing `MediaFormat` | Threads `media_type` | Mapping Details |
| :--- | :--- | :--- |
| `CAROUSEL` (`2–10` images) | `CAROUSEL` | Same two-step flow: child containers (`POST /{uid}/threads?is_carousel_item=true&media_type=IMAGE&image_url=...`) → poll each → parent (`media_type=CAROUSEL&children=...&text=...`) → persist `threadsContainerId` → poll parent → `POST /{uid}/threads_publish?creation_id=...`. *(If a carousel has only 1 image, publish as `IMAGE`.)* |
| `SINGLE_IMAGE` | `IMAGE` | `POST /{uid}/threads?media_type=IMAGE&image_url=...&text=...` → persist `threadsContainerId` → poll → `threads_publish`. |
| `REEL` | `VIDEO` | `POST /{uid}/threads?media_type=VIDEO&video_url=...&text=...` → persist `threadsContainerId` → poll with `videoPollMaxAttempts=30` / `5000ms` → `threads_publish`. |
| `STORY` | **Not supported** | Reject with `400 Bad Request` when `publishToThreads=true` on a `STORY` job. |
| `THREADS_TEXT` (standalone text post) | `TEXT` | `POST /{uid}/threads?media_type=TEXT&text=...` → persist `threadsContainerId` → `threads_publish`. **No `renderer`, Playwright, or Cloudinary required.** |

**Safety & idempotency (copied from `InstagramPublisherService`):**
- Validate all `imageUrls` / `videoUrl` are valid `https://` URIs before any Meta call.
- Validate `threadsText` length `<= 500` chars and `<= 5` unique URLs (or auto-truncate only when derived from `job.caption`).
- Persist `threadsContainerId` immediately after container creation so retries skip container creation and resume polling.
- Short-circuit if `threadsMediaId` is already persisted (prevents duplicate posts).
- Scrub all exceptions/logs/SSE messages with `SecretRedactor`.
- Log clear warning on HTTP `401`/`403` or `OAuthException` (code `190`) naming the Threads account handle.
- In `THREADS_DRY_RUN=true`, validate URLs, text length, and credentials, log `[DRY RUN]`, and skip `threads_publish`.

### 4.4 Credential Resolution (`ThreadsCredentialResolver`)

Follow the exact precedence order of `InstagramCredentialResolver`:
1. `job.threadsAccountId`
2. `job.brandKitId` → `brandKit.threadsAccountId`
3. Global `ThreadsProperties` (`THREADS_ACCOUNT_ID` / `THREADS_ACCESS_TOKEN`) solely when both are null.
4. Reuse `InstagramTokenCryptoService.decrypt(ciphertext, tenantId, accountId)` — zero new crypto code.

### 4.5 API Endpoints (`insta-api`)

1. **Threads Account Registry** (`ThreadsAccountController`, `/api/v1/threads-accounts`):
   - `GET /api/v1/threads-accounts`
   - `GET /api/v1/threads-accounts/{id}`
   - `POST /api/v1/threads-accounts` (encrypts token, returns `409` on duplicate `(tenant_id, threads_user_id)`, `503` if encryption key missing)
   - `PATCH /api/v1/threads-accounts/{id}` (token rotation, `displayName`, `tokenExpiresAt`, `disconnected: true`)
   - `DELETE /api/v1/threads-accounts/{id}` (`409` if referenced by a `BrandKit` or `Job`)
2. **Job Publishing Actions** (on `GenerationController`):
   - `POST /api/v1/carousels/{jobId}/publish-threads` (optional body `{ threadsAccountId?, text? }`) — triggers immediate Threads publish for a `COMPLETED`/`APPROVED`/`PUBLISHED` job (independent of Instagram status).
   - `POST /api/v1/carousels/{jobId}/retry-threads?resetContainer=false` — resets `threadsStatus` from `PUBLISH_FAILED` to `PENDING`/`APPROVED`.
   - Extend `POST /api/v1/carousels/{jobId}/approve` to accept optional `publishToThreads`, `threadsAccountId`, and `threadsText`.
3. **Optional `GET /api/v1/threads-accounts/{id}/publishing-limit`**:
   - Proxies `GET /{threads-user-id}/threads_publishing_limit` to show remaining 24h quota (out of 250 posts/day).

### 4.6 Scheduler Integration (`PublisherScheduler`)

Keep Threads publishing decoupled from Instagram's `JobStatus`:
- Inside `PublisherScheduler` (already gated by `SCHEDULING_ENABLED=true`), add a second pass (or separate scheduled method) querying `jobs` where `publish_to_threads = true` AND `threads_status = 'PENDING'` AND `(scheduled_at IS NULL OR scheduled_at <= now)`.
- Transition atomically `PENDING → PUBLISHING` on `threads_status` before calling `ThreadsPublisherService.publish(job)`.
- On failure, set `threads_status = 'PUBLISH_FAILED'` and `threads_error_message` without altering Instagram's `status`.
- Reuse `AccountExpiryMonitor` to also warn on `threads_accounts` expiring within 7 days via `NotificationService`.

### 4.7 UI Changes (`carousel-maker-ui`)

- **Account Management:** Extend `InstagramAccountsModal` with a platform tab (`Instagram` | `Threads`) or add a sibling `ThreadsAccountsModal` sharing `instagram-accounts.css`.
- **Brand Kit Linking:** Add optional "Linked Threads Account" selector in `BrandKitBar`.
- **Publish / Queue Drawer:** In `QueueJobDrawer` / `PublishToInstagramAction`, add:
  - Toggle: "Also publish to Threads" (disabled for `STORY` with tooltip).
  - Threads post text textarea with live `X / 500` character counter (pre-filled with truncated Instagram caption) and unique URL count warning (`> 5`).
  - Independent Threads status badge (`Published` / `Failed` + Retry button).
- **Linter:** Add `lintThreadsText(text)` to `src/utils/publishLinter.ts` (checks 500-char limit and max 5 unique URLs).

### 4.8 Auto-Generated Threads Text Posts (Threads Auto-Queue)

Mirror the existing Instagram Auto-Queue architecture (`V7__auto_queue_schedules.sql`, `AutoQueueScheduler`, `AutoQueueTopicInventionService`, `AutoQueueController`) so standalone text posts follow the exact same **backlog → night-before generation → human review → scheduled publish** workflow:

#### What Gets Reused Directly
- **Scheduler gating & cadence:** Reuse `SCHEDULING_ENABLED=true` + `AUTO_QUEUE_ENABLED=true` (both default `false`), timezone-aware slot times (default `Asia/Kolkata`, `generateAtTime="20:00"`), and 60s DB-driven polling.
- **Topic invention safety rule:** Reuse `AutoQueueTopicInventionService` (button-click only, **never** called automatically overnight) with `GeminiErrorParser` `429` + `Retry-After` handling.
- **Empty backlog alerts:** Fail loudly with `slot_state = 'ERROR'`, `error_code = 'NO_TOPIC'`, and redacted `AUTO_QUEUE_ALERT` webhook via `NotificationService.notifyAutoQueueAlert`.
- **Human-in-the-loop gate:** Generated text posts stop at `COMPLETED` for review/edit in the Auto-Queue Inbox; approving an overdue slot (`scheduledAt <= now`) publishes immediately on the next `PublisherScheduler` poll.
- **Zero rendering overhead:** Unlike carousels, `THREADS_TEXT` jobs skip `RenderingService`, `renderer`, Playwright `browserLock`, `video-renderer`, and `StorageService` completely (`PENDING → GENERATING → COMPLETED`), so generation is **10× faster and much cheaper on RAM/CPU**.

#### Data Model Choice (Additive, Low Blast Radius)
Extend `V9__threads_publishing.sql` (or add `V12__threads_auto_queue.sql`) with **parallel lightweight tables** matching `V7` (so existing `instagram_account_id NOT NULL` FK constraints on `auto_queue_schedules` and `auto_queue_slots` stay untouched):
- `threads_auto_queue_schedules` — `tenant_id`, `threads_account_id` (unique per tenant), `enabled`, `timezone` (`Asia/Kolkata`), `slot_times_json` (e.g. `["09:00","14:00","19:00"]`), `generate_at_time` (`20:00`), `style_rotation_json` (e.g. `["HOT_TAKE","TIP","MINI_STORY","QUESTION","LIST_SHORT","REPO_NOTE"]`), `rotation_cursor`.
- `threads_auto_queue_topics` — `tenant_id`, nullable `threads_account_id`, `topic`, `pillar`, `tone`, `post_style` (`HOT_TAKE`, `TIP`, `MINI_STORY`, `QUESTION`, `LIST_SHORT`, `REPO_NOTE`), `status` (`PENDING`/`USED`), `used_job_id`, `sort_order`, `source` (`MANUAL`/`AI_INVENTED`).
- `threads_auto_queue_slots` — `tenant_id`, `schedule_id`, `threads_account_id`, `scheduled_at`, `slot_label`, `job_id`, `slot_state` (`GENERATING`/`READY`/`ERROR`/`SKIPPED`), `post_style`, `pillar`, `tone`, `error_code`, `error_message`.

*(Note: Alternatively, if you add a `job_publications` model or want a single unified schedule table in the future, `auto_queue_schedules` can be refactored to nullable `instagram_account_id` + `threads_account_id` + `CHECK (num_nonnulls(...) = 1)`. Separate `threads_auto_queue_*` tables are safer for keeping existing IG queries/constraints intact.)*

#### Generation Pipeline (`ThreadsTextGenerationService`)
1. **GitHub grounding for `REPO_NOTE` (reusing existing services):**
   - Just like `REPO_CARD_LEGACY` in Instagram Auto-Queue, when a `REPO_NOTE` slot has no pending backlog topic, fall back to `GitHubDiscoveryService.searchTrendingReposOrThrow` with per-`threadsAccountId` non-`FAILED` dedupe.
   - Ground `owner/repo` topics with `GitHubMetadataService` (stars, language, description, repo URL) before calling Gemini so `REPO_NOTE` posts cite verified repo stats and link (`1` URL, well under Threads' 5-link cap).
   - All other styles (`HOT_TAKE`, `TIP`, `MINI_STORY`, `QUESTION`, `LIST_SHORT`) skip `GitHubMetadataService` unconditionally and require a `PENDING` backlog topic (failing loudly with `NO_TOPIC` if empty).
2. Add prompt template `insta-api/src/main/resources/prompts/threads-text-post-prompt.st` enforcing:
   - Single cohesive post **strictly `<= 500` characters** (target `180–420` chars for readability).
   - No hashtag dumps (0–1 topic tag max).
   - Optional hook/question ending tailored to `post_style` (`HOT_TAKE`, `TIP`, `MINI_STORY`, `QUESTION`, `LIST_SHORT`, `REPO_NOTE`).
   - Max 1–2 links (never exceeding Threads' 5-link cap).
3. Call existing Spring AI `ChatModel` (`gemini-3.5-flash`) with `BeanOutputConverter<ThreadsTextPayload>` (`{ text, hookAngle, suggestedStyle }`).
4. Validate & sanitize output: reject or retry **once** if `text.length() > 500`, blank, or contains `> 5` unique URLs. Map Gemini HTTP `429` via `GeminiErrorParser`.
5. Persist as a `Job` row with:
   - `mediaFormat = "THREADS_TEXT"` (new value in `MediaFormat` enum; `isStaticSingleFrame() == false`, `isReel() == false`)
   - `publishToThreads = true`
   - `threadsAccountId` snapshot
   - `threadsText = payload.text()`
   - `threadsStatus = null` (until approved; becomes `PENDING` on approve)
   - `status = JobStatus.COMPLETED` (stops at review gate, never touches `instagram_*` or Playwright).
5. **No sequential Playwright lock needed**, though still apply `app.auto-queue.inter-job-delay-ms` (default `5000ms`) between Gemini calls to avoid `429` rate limits.

#### New API Endpoints (`ThreadsAutoQueueController`, `/api/v1/threads-auto-queue`)
Mirror `AutoQueueController` directly so frontend hooks/patterns are nearly identical:
- `GET /schedules`, `PUT /schedules/{threadsAccountId}`, `PATCH /schedules/{threadsAccountId}/enabled`
- `POST /schedules/{threadsAccountId}/trigger-next?date=YYYY-MM-DD`
- `GET /slots?from=&to=&tz=&threadsAccountId=`
- `POST /slots/{slotId}/skip`, `POST /slots/{slotId}/regenerate`, `POST /slots/{slotId}/invent-and-generate`
- `GET/POST /topics`, `POST /topics/invent`, `PATCH/DELETE /topics/{topicId}`

#### UI Reuse (`carousel-maker-ui`)
- Add a **Platform Switcher** (`Instagram` | `Threads`) at the top of `/auto-queue` (`AutoQueuePage.tsx`) reusing `AutoQueueToolbar`, `ReviewDesk`, `ScheduleEditorTab`, `TopicBacklogTab`, and `InventTopicsPreviewModal`.
- When viewing a `THREADS_TEXT` slot in `SlotReviewPane`, show an editable **plain-text composer** with live `X / 500` character counter + URL count badge instead of a carousel slide preview.

---

## 5. Phased Implementation Plan

### Phase 1: MVP — Manual & Cross-Post Publishing (`insta-api`)
1. Add Flyway `V9__threads_publishing.sql` + `ThreadsAccount` entity/repo + additive fields on `Job` and `BrandKitEntity` + `THREADS_TEXT` in `MediaFormat`.
2. Add `ThreadsProperties`, `ThreadsCredentialResolver` (reusing `InstagramTokenCryptoService`), and `ThreadsAccountController` / `ThreadsAccountService`.
3. Implement `ThreadsPublisherService` supporting `CAROUSEL`, `SINGLE_IMAGE` (`IMAGE`), `REEL` (`VIDEO`), and `THREADS_TEXT` (`TEXT`), with dry-run mode, `SecretRedactor`, idempotent container ID persistence, and 500-char text validation.
4. Add `/publish-threads` and `/retry-threads` endpoints + `PublisherScheduler` Threads pass + `JobRecoveryService` check.
5. Add unit/integration tests using H2 + mocked `RestClient` (mirroring `InstagramPublisherServiceTest`).
6. Create `docs/threads-publishing-setup.md` (per repo policy in `AGENTS.md`) and update `.env.example`.

### Phase 2: Auto-Generated Threads Text Posts (`insta-api` + `carousel-maker-ui`)
1. Add Flyway `V12__threads_auto_queue.sql` (`threads_auto_queue_schedules`, `threads_auto_queue_topics`, `threads_auto_queue_slots`).
2. Add `prompts/threads-text-post-prompt.st` + `ThreadsTextGenerationService` (reusing `ChatModel`, `GeminiErrorParser`, and `AutoQueueTopicInventionService`).
3. Add `ThreadsAutoQueueController` (`/api/v1/threads-auto-queue/*`) and wire into `AutoQueueScheduler` (skipping Playwright `browserLock`, keeping `inter-job-delay-ms` to prevent Gemini `429`s).
4. Add unit/integration tests for text generation bounds (`<= 500` chars), empty-backlog `NO_TOPIC` alert, and end-to-end approve → `THREADS_TEXT` dry-run publish.

### Phase 3: Studio UI & Optional Cross-Post Automation (`carousel-maker-ui`)
1. Add Threads accounts UI + Brand Kit linking + `QueueJobDrawer` cross-post controls + `lintThreadsText()` in `publishLinter.ts`.
2. Add `Instagram` | `Threads` switcher to `/auto-queue` reusing existing Inbox/Schedule/Backlog components, with an editable `500`-char text review pane for `THREADS_TEXT`.
3. Optional: add a `THREADS` caption mode in `SlideAiController` (`/caption-variants`) and optional `publishToThreads` flag on Instagram `AutoQueueSchedule` so carousel slots can auto-cross-post too.

### Phase 4: Threads Insights & Quota Visibility
1. Add `platform` column to `post_insights` (`V13__threads_insights.sql`) and collect Threads insights on `graph.threads.net` inside `AnalyticsService`.
2. Add `threads_publishing_limit` quota indicator in UI.

---

## 6. Open Decisions to Confirm Before Implementation

1. **Cross-posting default:** Manual opt-in per job (recommended for MVP) vs. automatic cross-post whenever a `BrandKit` has a linked `threadsAccountId`?
2. **Account & Auto-Queue model:** Parallel additive tables (`threads_accounts` + `threads_auto_queue_*`, recommended for lowest blast radius) vs. generalizing existing `instagram_accounts` and `auto_queue_*` tables now?
3. **Auto-truncation vs. strict rejection:** When deriving `threadsText` from a >500-char Instagram caption, should the backend auto-truncate cleanly at a word boundary, or require explicit `threadsText` (`<= 500` chars) before publishing?
4. **Threads post styles (Decided):** `HOT_TAKE`, `TIP`, `MINI_STORY`, `QUESTION`, `LIST_SHORT`, and `REPO_NOTE` (reusing `GitHubMetadataService` + `GitHubDiscoveryService.searchTrendingReposOrThrow` with per-`threadsAccountId` dedupe).
5. **Encryption key:** Reuse `INSTAGRAM_TOKEN_ENCRYPTION_KEY` (simpler ops) or introduce a separate `THREADS_TOKEN_ENCRYPTION_KEY`?
6. **Threads App Review:** Verify Meta App has `threads_basic` and `threads_content_publish` enabled in Meta Developer Console (and note Threads tokens use the Threads-specific OAuth flow, not Facebook Login / Instagram Graph tokens).
