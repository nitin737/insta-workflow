---
title: "Threads Publishing & Text Auto-Queue Contracts"
template: arch-epic
label: "Epic Technical Design"
version: 1.0.0
category: delivery
status: final
created: "2027-01-01"
updated: "2027-01-01"
sources:
  - docs/plan/feature-threads-publishing-1.md
  - docs/specs/automation_spec.md
  - insta-api/src/main/resources/application.properties
  - insta-api/src/main/resources/db/migration/V2__multi_account_publishing.sql
  - insta-api/src/main/resources/db/migration/V7__auto_queue_schedules.sql
  - insta-api/src/main/java/com/instaworkflow/api/entity/Job.java
  - insta-api/src/main/java/com/instaworkflow/api/entity/JobStatus.java
  - insta-api/src/main/java/com/instaworkflow/api/entity/InstagramAccount.java
  - insta-api/src/main/java/com/instaworkflow/api/entity/BrandKitEntity.java
  - insta-api/src/main/java/com/instaworkflow/api/dto/MediaFormat.java
  - insta-api/src/main/java/com/instaworkflow/api/config/InstagramProperties.java
  - insta-api/src/main/java/com/instaworkflow/api/repository/JobRepository.java
  - insta-api/src/main/java/com/instaworkflow/api/service/InstagramPublisherService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/InstagramCredentialResolver.java
  - insta-api/src/main/java/com/instaworkflow/api/service/InstagramTokenCryptoService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/PublisherScheduler.java
  - insta-api/src/main/java/com/instaworkflow/api/service/JobRecoveryService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/AccountExpiryMonitor.java
  - insta-api/src/main/java/com/instaworkflow/api/service/NotificationService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/AutoQueueScheduler.java
  - insta-api/src/main/java/com/instaworkflow/api/service/AutoQueueService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/AutoQueueTopicInventionService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/AnalyticsService.java
companions:
  - contract.yaml
---

# Threads Publishing & Text Auto-Queue Contracts

## Table of Contents

- [Context and inherited spine](#context-and-inherited-spine) — scope, reuse thesis, locked decisions
- [Codebase grounding](#codebase-grounding) — verified live files, schema constraints, and reuse hooks
- [Story seam contracts](#story-seam-contracts) — REST APIs, `MediaFormat`, publishing, and Auto-Queue contracts
- [Data schema and migrations](#data-schema-and-migrations) — additive Flyway `V9` and `V10`
- [Component and state flows](#component-and-state-flows) — cross-post, `THREADS_TEXT` Auto-Queue, and recovery flows
- [AI and probabilistic boundaries](#ai-and-probabilistic-boundaries) — text-post generation & `REPO_NOTE` grounding
- [Invariants and decisions](#invariants-and-decisions) — `AD-1` through `AD-8`
- [Stack](#stack) — zero new runtime dependencies or services
- [Deferred and doc sync](#deferred-and-doc-sync) — out-of-scope items and required setup docs
- [Open questions](#open-questions) — pre-implementation choices with recommended defaults

## Context and inherited spine

This is a standalone technical design (no parent `arch-spine` exists for this epic). It defines the cross-service contracts across `insta-api` and `carousel-maker-ui` to add **Meta Threads (`graph.threads.net/v1.0`) publishing** and **auto-generated standalone Threads text posts (Threads Auto-Queue)**.

**Explicit non-goals (zero changes required):**
- `renderer` (`:3001`), `video-renderer` (`:3002`), `resume-api`, `gotenberg`, and `auth-service` require **zero code changes**.
- No new microservices, message queues, or external libraries.

**Operational boundary (inherited from current repo):**
- Single-tenant runtime (`DEFAULT_TENANT_ID = 1L`), `@CrossOrigin(origins = "*")`, no Spring Security resource server yet (per [automation_spec.md](../../../docs/specs/automation_spec.md)).
- Keep `/api/v1/threads-accounts/*` and `/api/v1/threads-auto-queue/*` localhost/private-only until `auth-service` JWT resource-server wiring lands.
- All error messages, logs, SSE events, and webhook payloads pass through `SecretRedactor.redact(...)`.

**User-locked decisions:**

| Decision | Locked Choice |
| :--- | :--- |
| Scope | Cross-post media (`CAROUSEL`, `SINGLE_IMAGE`, `REEL`) **plus** auto-generated standalone `THREADS_TEXT` posts (Auto-Queue) |
| `THREADS_TEXT` rotation styles | `HOT_TAKE`, `TIP`, `MINI_STORY`, `QUESTION`, `LIST_SHORT`, and `REPO_NOTE` |
| `REPO_NOTE` grounding | Reuse `GitHubDiscoveryService.searchTrendingReposOrThrow` (per-`threadsAccountId` dedupe) + `GitHubMetadataService` |
| `STORY` format on Threads | Unsupported; reject with `400 Bad Request` |
| Setup documentation | Create `docs/threads-publishing-setup.md` and update `.env.example` (per `AGENTS.md`) |

## Codebase grounding

Verified against live repository files on 2027-01-01:

| Service | Live File | Verified Current State / Contract Seam |
| :--- | :--- | :--- |
| `insta-api` | [Job.java](../../../insta-api/src/main/java/com/instaworkflow/api/entity/Job.java) | Tracks `instagramAccountId`, `mediaFormat` (`String`, default `"CAROUSEL"`), `instagramContainerId`, `instagramMediaId`, `status` (`JobStatus`), `imageUrls`, `videoUrl`, `caption`, `scheduledAt`, `errorMessage`. No `threads_*` columns yet. |
| `insta-api` | [JobStatus.java](../../../insta-api/src/main/java/com/instaworkflow/api/entity/JobStatus.java) | 9 states: `PENDING`, `GENERATING`, `RENDERING`, `COMPLETED`, `APPROVED`, `FAILED`, `PUBLISHING`, `PUBLISHED`, `PUBLISH_FAILED`. Reused as-is for `THREADS_TEXT` generation (`PENDING -> GENERATING -> COMPLETED`); Threads publish lifecycle uses separate `threads_status`. |
| `insta-api` | [MediaFormat.java](../../../insta-api/src/main/java/com/instaworkflow/api/dto/MediaFormat.java) | Enum has `CAROUSEL`, `SINGLE_IMAGE`, `STORY`, `REEL`. Exhaustive `switch` in `resolveAspectRatio()` and `rendererFormat()` must handle new `THREADS_TEXT` (never routed to `renderer`). |
| `insta-api` | [InstagramAccount.java](../../../insta-api/src/main/java/com/instaworkflow/api/entity/InstagramAccount.java) | `uk_ig_accounts_tenant_ig_user (tenant_id, ig_user_id)`, `encrypted_access_token` excluded from `toString()`. Exact pattern mirrored for `ThreadsAccount`. |
| `insta-api` | [BrandKitEntity.java](../../../insta-api/src/main/java/com/instaworkflow/api/entity/BrandKitEntity.java) | Has nullable `instagramAccountId` (`ON DELETE RESTRICT`). Needs additive nullable `threadsAccountId`. |
| `insta-api` | [InstagramTokenCryptoService.java](../../../insta-api/src/main/java/com/instaworkflow/api/service/InstagramTokenCryptoService.java) | `encrypt(plaintext, tenantId, accountId)` / `decrypt(envelope, tenantId, accountId)` uses AES-256-GCM with AAD `{tenantId}:{accountId}` and `v1:{version}:{iv}:{ciphertext}`. Fully generic — reusable directly for Threads accounts. |
| `insta-api` | [InstagramCredentialResolver.java](../../../insta-api/src/main/java/com/instaworkflow/api/service/InstagramCredentialResolver.java) | Precedence: `job.accountId -> brandKit.accountId -> global properties` (global only when both are null). Exact pattern mirrored in `ThreadsCredentialResolver`. |
| `insta-api` | [InstagramProperties.java](../../../insta-api/src/main/java/com/instaworkflow/api/config/InstagramProperties.java) | `dryRun = true` default, `pollMaxAttempts = 10`, `pollIntervalMs = 1500`, `reelPollMaxAttempts = 30`, `reelPollIntervalMs = 5000`. Mirrored in `ThreadsProperties` (`threads.*`). |
| `insta-api` | [InstagramPublisherService.java](../../../insta-api/src/main/java/com/instaworkflow/api/service/InstagramPublisherService.java) | `@Retry(name = "instagram")`, HTTPS pre-flight, child container polling, immediate `containerId` save before `media_publish`, dry-run skips `media_publish`, `warnIfTokenError` on `401`/`403`/code `190`. |
| `insta-api` | [PublisherScheduler.java](../../../insta-api/src/main/java/com/instaworkflow/api/service/PublisherScheduler.java) | `@Scheduled(fixedDelay = 60000)` calls `jobRepository.findReadyToPublish(...)`, atomic `transitionStatus(APPROVED -> PUBLISHING)`, catches `AccountCredentialException` cleanly. Needs additive Threads pass. |
| `insta-api` | [JobRepository.java](../../../insta-api/src/main/java/com/instaworkflow/api/repository/JobRepository.java) | Already uses atomic `@Modifying` transitions (`transitionStatus`, `recoverStatus`) and `existsByTenantIdAndInstagramAccountIdAndTopicIgnoreCaseAndStatusNot`. Add matching Threads queries/transitions. |
| `insta-api` | [JobRecoveryService.java](../../../insta-api/src/main/java/com/instaworkflow/api/service/JobRecoveryService.java) | Recovers `PENDING`/`GENERATING`/`RENDERING`/`PUBLISHING` on `ApplicationReadyEvent`. Must also recover rows stuck in `threads_status = 'PUBLISHING'` (even when Instagram `status` is `PUBLISHED`). |
| `insta-api` | [AccountExpiryMonitor.java](../../../insta-api/src/main/java/com/instaworkflow/api/service/AccountExpiryMonitor.java) | 6h sweep (`21600000ms`), 24h cooldown per `{accountId}:{status}:{expiresAt}`. Extend to also check `ThreadsAccountRepository`. |
| `insta-api` | [V7__auto_queue_schedules.sql](../../../insta-api/src/main/resources/db/migration/V7__auto_queue_schedules.sql) | `auto_queue_schedules.instagram_account_id` and `auto_queue_slots.instagram_account_id` are `NOT NULL`. Cannot hold Threads-only schedules without breaking existing IG constraints -> use parallel `threads_auto_queue_*` tables (`V10`). |
| `insta-api` | [AutoQueueScheduler.java](../../../insta-api/src/main/java/com/instaworkflow/api/service/AutoQueueScheduler.java) | Gated by `app.auto-queue.enabled:false` (+ `SCHEDULING_ENABLED=true`). Can trigger `ThreadsAutoQueueService.processDueSchedules()` in the same tick. |
| `insta-api` | [AutoQueueTopicInventionService.java](../../../insta-api/src/main/java/com/instaworkflow/api/service/AutoQueueTopicInventionService.java) | Button-click only (`never` overnight). Reused directly by `ThreadsAutoQueueController` with style/pillar/tone inputs. |
| `insta-api` | [AnalyticsService.java](../../../insta-api/src/main/java/com/instaworkflow/api/service/AnalyticsService.java) | Hourly polling (`app.analytics.enabled:false`) for `PUBLISHED` jobs. Extend in Phase 4 for `platform = 'THREADS'` via `graph.threads.net`. |
| `insta-api` | [application.properties](../../../insta-api/src/main/resources/application.properties) | `spring.jpa.hibernate.ddl-auto=validate`, `spring.flyway.enabled=true` (latest migration: `V8__job_delete_safety.sql`). |

## Story seam contracts

The canonical machine-readable OpenAPI 3.1.0 schema lives in [`contract.yaml`](./contract.yaml).

### 1. Configuration Contract (`ThreadsProperties`, prefix `threads`)

```properties
threads.api-url=${THREADS_API_URL:https://graph.threads.net/v1.0}
threads.dry-run=${THREADS_DRY_RUN:true}
threads.poll-max-attempts=${THREADS_POLL_MAX_ATTEMPTS:10}
threads.poll-interval-ms=${THREADS_POLL_INTERVAL_MS:1500}
threads.video-poll-max-attempts=${THREADS_VIDEO_POLL_MAX_ATTEMPTS:30}
threads.video-poll-interval-ms=${THREADS_VIDEO_POLL_INTERVAL_MS:5000}
threads.account.id=${THREADS_ACCOUNT_ID:}
threads.access.token=${THREADS_ACCESS_TOKEN:}
threads.encryption.key=${THREADS_TOKEN_ENCRYPTION_KEY:}
threads.encryption.key-version=${THREADS_TOKEN_ENCRYPTION_KEY_VERSION:1}

resilience4j.retry.instances.threads.max-attempts=3
resilience4j.retry.instances.threads.wait-duration=10s
resilience4j.retry.instances.threads.enable-exponential-backoff=true
resilience4j.retry.instances.threads.exponential-backoff-multiplier=2
resilience4j.retry.instances.threads.retry-exceptions=org.springframework.web.client.HttpClientErrorException$TooManyRequests
```

### 2. Format & Payload Mapping (`ThreadsPublisherService`)

| `Job.mediaFormat` | Threads `media_type` | Validation Rules | Container Creation Endpoint |
| :--- | :--- | :--- | :--- |
| `CAROUSEL` (`>= 2` URLs) | `CAROUSEL` | All `imageUrls` HTTPS; `text <= 500` chars; `<= 5` unique URLs | Child `POST /{uid}/threads` (`is_carousel_item=true&media_type=IMAGE&image_url=...`), poll each, then parent `POST /{uid}/threads` (`media_type=CAROUSEL&children=...&text=...`) |
| `CAROUSEL` (`1` URL) / `SINGLE_IMAGE` | `IMAGE` | Exactly `1` HTTPS `imageUrl`; `text <= 500` chars; `<= 5` unique URLs | `POST /{uid}/threads` (`media_type=IMAGE&image_url=...&text=...`) |
| `REEL` | `VIDEO` | HTTPS `videoUrl`; `text <= 500` chars; `<= 5` unique URLs; use `videoPollMaxAttempts=30` | `POST /{uid}/threads` (`media_type=VIDEO&video_url=...&text=...`) |
| `THREADS_TEXT` | `TEXT` | Non-blank `threadsText` `<= 500` chars; `<= 5` unique URLs; **no media URLs required** | `POST /{uid}/threads` (`media_type=TEXT&text=...`) |
| `STORY` | **Rejected** | Throw `IllegalArgumentException` -> HTTP `400 Bad Request` | N/A |

All valid containers are published via `POST /{uid}/threads_publish?creation_id={containerId}&access_token={token}`.

### 3. Threads Text Derivation Rules

- **Explicit `threadsText` provided** (via `/publish-threads`, `/approve`, or `THREADS_TEXT` generation): strictly reject `> 500` chars or `> 5` unique URLs with `400 Bad Request`.
- **Derived from `job.caption`** (cross-posting an existing IG job with blank `threadsText`): strip trailing hashtag block if needed to stay `<= 500` chars, truncate cleanly at a word boundary appending `…` (keeping final length `<= 500` chars).

### 4. REST Endpoint Index (`insta-api`)

- **Accounts:** `GET/POST /api/v1/threads-accounts`, `GET/PATCH/DELETE /api/v1/threads-accounts/{id}`, `GET /api/v1/threads-accounts/{id}/publishing-limit` (Story 4)
- **Publishing:** `POST /api/v1/carousels/{jobId}/publish-threads`, `POST /api/v1/carousels/{jobId}/retry-threads?resetContainer=false`
- **Auto-Queue:** `GET /api/v1/threads-auto-queue/schedules`, `PUT /schedules/{threadsAccountId}`, `PATCH /schedules/{threadsAccountId}/enabled`, `POST /schedules/{threadsAccountId}/trigger-next?date=YYYY-MM-DD`, `GET /slots`, `POST /slots/{slotId}/{skip|regenerate|invent-and-generate}`, `GET/POST /topics`, `POST /topics/invent`, `PATCH/DELETE /topics/{topicId}`

*(All existing Instagram endpoints remain unchanged and backwards-compatible.)*

### 5. Studio UI Contract (`carousel-maker-ui`)

- `publishLinter.ts`: add `lintThreadsText(text: string)` checking:
  - `text.trim().length === 0` (warning/error for `THREADS_TEXT`)
  - `text.length > 500` (blocking/error for Threads publish — Meta rejects it)
  - `uniqueUrls.length > 5` (blocking/error for Threads publish)
- `QueueJobDrawer` / `PublishToInstagramAction`: add cross-post toggle (disabled for `STORY`), editable `threadsText` textarea (`X / 500`), and independent Threads status badge + Retry button.
- `/auto-queue`: add `Instagram` | `Threads` platform switcher reusing existing `AutoQueueToolbar`, `ReviewDesk`, `ScheduleEditorTab`, `TopicBacklogTab`, and `InventTopicsPreviewModal`; `SlotReviewPane` renders an editable plain-text `500`-char composer for `THREADS_TEXT`.

## Data schema and migrations

Both migrations use PostgreSQL + H2 `MODE=PostgreSQL` compatible SQL (`TIMESTAMP WITH TIME ZONE`), matching `V1–V8`.

### `V9__threads_publishing.sql` (Story 1)

```sql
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

### `V10__threads_auto_queue.sql` (Story 2)

```sql
CREATE TABLE IF NOT EXISTS threads_auto_queue_schedules (
    id UUID PRIMARY KEY,
    tenant_id BIGINT NOT NULL,
    threads_account_id UUID NOT NULL REFERENCES threads_accounts (id) ON DELETE RESTRICT,
    brand_kit_id VARCHAR(128),
    enabled BOOLEAN NOT NULL DEFAULT FALSE,
    timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
    slot_times_json TEXT NOT NULL,
    generate_at_time VARCHAR(5) NOT NULL DEFAULT '20:00',
    style_rotation_json TEXT NOT NULL,
    rotation_cursor INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT uk_threads_aq_sched_tenant_account UNIQUE (tenant_id, threads_account_id)
);

CREATE INDEX IF NOT EXISTS idx_threads_aq_sched_tenant_enabled
    ON threads_auto_queue_schedules (tenant_id, enabled);

CREATE TABLE IF NOT EXISTS threads_auto_queue_topics (
    id UUID PRIMARY KEY,
    tenant_id BIGINT NOT NULL,
    threads_account_id UUID REFERENCES threads_accounts (id) ON DELETE RESTRICT,
    topic VARCHAR(255) NOT NULL,
    pillar VARCHAR(128),
    tone VARCHAR(64),
    post_style VARCHAR(32) NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'PENDING',
    used_job_id UUID REFERENCES jobs (id) ON DELETE SET NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    source VARCHAR(32) NOT NULL DEFAULT 'MANUAL',
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_threads_aq_topics_lookup
    ON threads_auto_queue_topics (tenant_id, status, post_style, sort_order);

CREATE TABLE IF NOT EXISTS threads_auto_queue_slots (
    id UUID PRIMARY KEY,
    tenant_id BIGINT NOT NULL,
    schedule_id UUID NOT NULL REFERENCES threads_auto_queue_schedules (id) ON DELETE CASCADE,
    threads_account_id UUID NOT NULL,
    scheduled_at TIMESTAMP WITH TIME ZONE NOT NULL,
    slot_label VARCHAR(16) NOT NULL,
    job_id UUID REFERENCES jobs (id) ON DELETE SET NULL,
    slot_state VARCHAR(24) NOT NULL,
    source_kind VARCHAR(32),
    post_style VARCHAR(32),
    pillar VARCHAR(128),
    tone VARCHAR(64),
    rotation_index INTEGER,
    error_code VARCHAR(32),
    error_message TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT uk_threads_aq_slot_account_time UNIQUE (tenant_id, threads_account_id, scheduled_at)
);

CREATE INDEX IF NOT EXISTS idx_threads_aq_slots_tenant_sched
    ON threads_auto_queue_slots (tenant_id, scheduled_at);
```

### `V11__threads_insights.sql` (Story 4)

```sql
ALTER TABLE post_insights
    ADD COLUMN IF NOT EXISTS platform VARCHAR(16) NOT NULL DEFAULT 'INSTAGRAM',
    ADD COLUMN IF NOT EXISTS threads_account_id UUID,
    ADD COLUMN IF NOT EXISTS threads_media_id VARCHAR(128);

CREATE INDEX IF NOT EXISTS idx_post_insights_platform ON post_insights (platform);
CREATE INDEX IF NOT EXISTS idx_post_insights_threads_account_id ON post_insights (threads_account_id);
```

## Component and state flows

### Independent Threads Publish State Machine (`jobs.threads_status`)

```mermaid
stateDiagram-v2
    [*] --> NULL: Job created (not queued for Threads)
    NULL --> PENDING: publish-threads / approve(publishToThreads=true)
    PENDING --> PUBLISHING: PublisherScheduler atomic claim
    PUBLISHING --> PUBLISHED: threads_publish returns mediaId
    PUBLISHING --> PUBLISH_FAILED: Error / credential failure / restart recovery
    PUBLISH_FAILED --> PENDING: POST /retry-threads
    PUBLISHING --> PUBLISHED: Startup recovery (threadsMediaId already saved)
```

### Night-Before `THREADS_TEXT` Auto-Queue Sequence

```mermaid
sequenceDiagram
    participant AQ as AutoQueueScheduler
    participant TAQ as ThreadsAutoQueueService
    participant GH as GitHubDiscovery/Metadata
    participant AI as ThreadsTextGenerationService
    participant DB as PostgreSQL (jobs/slots)
    participant PS as PublisherScheduler
    participant TH as ThreadsPublisherService

    AQ->>TAQ: pollDueSchedules() (60s)
    TAQ->>DB: Reserve slot (GENERATING)
    alt post_style == REPO_NOTE and backlog empty
        TAQ->>GH: searchTrendingReposOrThrow + dedupe by threadsAccountId
        GH-->>TAQ: owner/repo + verified stats
    else other style and backlog empty
        TAQ->>DB: Mark slot ERROR / NO_TOPIC + webhook alert
    end
    TAQ->>AI: Generate text (<= 500 chars, 0 Playwright/renderer calls)
    AI-->>TAQ: ThreadsTextPayload (validated, 1 retry max)
    TAQ->>DB: Save Job (mediaFormat=THREADS_TEXT, status=COMPLETED, threadsStatus=NULL)
    Note over DB: Human reviews/edits in /auto-queue & approves
    DB->>PS: publishToThreads=true, threadsStatus=PENDING, scheduledAt<=now
    PS->>TH: publish(job) (dryRun skips threads_publish)
    TH-->>DB: Save threadsContainerId -> threadsMediaId -> PUBLISHED
```

## AI and probabilistic boundaries

- **Prompt template:** `insta-api/src/main/resources/prompts/threads-text-post-prompt.st`
- **Structured output:** `BeanOutputConverter<ThreadsTextPayload>` (`{ text, hookAngle, suggestedStyle }`) via existing Spring AI `ChatModel` (`gemini-3.5-flash`).
- **Deterministic guardrails:**
  - Strip surrounding quotes/markdown fences if present.
  - Enforce `1 <= text.length() <= 500` and `uniqueUrls.size() <= 5`.
  - Retry **at most once** on blank/invalid/over-limit output; fail slot loudly (`ERROR` / `GENERATION_FAILED`) otherwise.
  - Map upstream Gemini HTTP `429` via `GeminiErrorParser.parseQuotaExceeded(...)` (HTTP `429` + `Retry-After` on manual triggers).
- **No overnight invention:** `AutoQueueTopicInventionService` is invoked strictly by explicit user button clicks (`/topics/invent` and `/slots/{slotId}/invent-and-generate`).
- **Rate-limit pacing:** Apply existing `app.auto-queue.inter-job-delay-ms` (default `5000ms`) between consecutive `THREADS_TEXT` generations even though Playwright `browserLock` is not needed.

## Invariants and decisions

| ID | Decision / Invariant | Rationale |
| :--- | :--- | :--- |
| **AD-1** | **Additive Threads schema (`V9`, `V10`, `V11`)** instead of modifying `instagram_accounts` or `V7` `auto_queue_*` tables | Zero risk to existing Instagram FK constraints, queries, or tests. Can generalize to `job_publications` later if a 3rd platform (X/LinkedIn) is added. |
| **AD-2** | **Independent `threads_status` lifecycle on `jobs`** | A Threads failure/timeout/token expiry must never revert or block an Instagram `PUBLISHED` job, and vice versa. |
| **AD-3** | **Reuse `InstagramTokenCryptoService` cipher logic with dedicated `THREADS_TOKEN_ENCRYPTION_KEY`** | Same AES-256-GCM envelope (`v1:{version}:{iv}:{ciphertext}`) and `{tenantId}:{accountId}` AAD, while isolating key rotation/blast radius from Instagram tokens (`THREADS_TOKEN_ENCRYPTION_KEY` / `THREADS_TOKEN_ENCRYPTION_KEY_VERSION`, defaulting to `"1"`). |
| **AD-4** | **`THREADS_DRY_RUN=true` default** | Matches `INSTAGRAM_DRY_RUN=true`; validates URLs, `500`-char cap, and credentials without calling `threads_publish`. |
| **AD-5** | **`THREADS_TEXT` bypasses `renderer`, Playwright, `video-renderer`, and Cloudinary** | Keeps text generation fast and zero-RAM-overhead; `MediaFormat.THREADS_TEXT` never enters `RenderingService`. |
| **AD-6** | **Persist `threadsContainerId` before polling/`threads_publish`** | Matches `InstagramPublisherService` idempotency so retries resume cleanly and startup recovery reconciles `threadsMediaId` first. |
| **AD-7** | **`REPO_NOTE` is the only style grounded via GitHub** | Prevents irrelevant GitHub calls on `HOT_TAKE`/`TIP`/`MINI_STORY`/`QUESTION`/`LIST_SHORT`, matching `REPO_CARD_LEGACY` behavior. |
| **AD-8** | **Strict `SecretRedactor` scrubbing on all Threads paths** | Prevents leaking `access_token` in logs, `threads_error_message`, SSE events, or webhooks. |

## Stack

- **No new services or runtime dependencies.** Reuses JDK 21, Spring Boot `4.1.0`, Spring AI (`gemini-3.5-flash`), Flyway, PostgreSQL / H2 (`MODE=PostgreSQL` in tests), Resilience4j, React `19` + Vite `8` (`carousel-maker-ui`).

## Deferred and doc sync

- **Setup doc (required by `AGENTS.md`):** Create `docs/threads-publishing-setup.md` and update `.env.example` during Story 1.
- **Spec sync:** Update `docs/specs/automation_spec.md` in the same PRs implementing Stories 1–4.
- **Deferred (out of scope for this epic):**
  - Multi-post reply chains / threaded replies (`reply_to_id`).
  - Automatic IG -> Threads cross-posting on Instagram `AutoQueueSchedule` (can be added as a small follow-up after Story 3).
  - Generalizing `instagram_accounts` + `threads_accounts` into a single `social_accounts` / `job_publications` model (only warranted if X/LinkedIn are added).

## Open questions

All pre-implementation decisions resolved on 2027-01-01:

1. **Cross-posting default (Settled):** Manual opt-in per job (`publish_to_threads = FALSE` by default).
2. **Encryption key (Settled):** Dedicated `THREADS_TOKEN_ENCRYPTION_KEY` / `THREADS_TOKEN_ENCRYPTION_KEY_VERSION` (separate from `INSTAGRAM_TOKEN_ENCRYPTION_KEY`).
3. **Meta App Review (Acknowledged — live rollout gate):** Operator verifies `threads_basic` and `threads_content_publish` (plus `threads_manage_insights` for Story 4) in Meta Developer Console before setting `THREADS_DRY_RUN=false`.
