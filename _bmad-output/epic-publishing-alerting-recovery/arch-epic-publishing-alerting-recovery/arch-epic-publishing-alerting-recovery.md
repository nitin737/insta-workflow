---
title: "Unattended Publishing, Alerting & Recovery — Epic Technical Design"
template: arch-epic
version: 1.0.0
status: draft
created: "2026-12-30"
updated: "2026-12-30"
sources:
  - _bmad-output/epic-publishing-alerting-recovery/epic-publishing-alerting-recovery.md
  - docs/specs/automation_spec.md
  - docs/multi-account-setup.md
  - docs/reels-video-setup.md
  - insta-api/src/main/java/com/instaworkflow/api/service/NotificationService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/JobRecoveryService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/PublisherScheduler.java
  - insta-api/src/main/java/com/instaworkflow/api/service/InstagramPublisherService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/InstagramAccountService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/GenerationService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/SecretRedactor.java
  - insta-api/src/main/java/com/instaworkflow/api/service/JobEventService.java
  - insta-api/src/main/java/com/instaworkflow/api/config/SchedulerConfig.java
  - insta-api/src/main/java/com/instaworkflow/api/repository/InstagramAccountRepository.java
  - insta-api/src/main/java/com/instaworkflow/api/repository/JobRepository.java
  - insta-api/src/test/java/com/instaworkflow/api/PipelineFeatureTests.java
  - insta-api/src/main/resources/application.properties
---

# Unattended Publishing, Alerting & Recovery — Epic Technical Design

## Context and Goals

Hardens unattended publishing, webhook alerting, and restart recovery in `insta-api` across all 4 live formats (`CAROUSEL`, `SINGLE_IMAGE`, `STORY`, `REEL`) and multi-account Brand Kits — **zero new services, zero Flyway migrations, zero auth/cloud coupling** (`INV-4`).

**Targets ([epic-publishing-alerting-recovery.md](../epic-publishing-alerting-recovery.md)):**
- **OKR-3:** Actionable redacted webhook alerts (`ready`, `FAILED`, `PUBLISH_FAILED`, `EXPIRING_SOON`, `EXPIRED`); safe restart recovery preserving `instagramContainerId` context; live Meta Graph API v25.0 dry-run (+ opt-in live) verification across 4 formats and 2 linked Brand Kits with `0` cross-account misroutes and `0` blind double-posts.
- **INV-1:** Safe dry-run default (`INSTAGRAM_DRY_RUN=true` never calls `media_publish`).
- **INV-2:** Zero secret leaks across API, logs, SSE, `errorMessage`, **and webhook payloads**.
- **INV-3:** Preserve legacy `CAROUSEL` payloads, blank `NOTIFICATION_WEBHOOK_URL` no-op behavior, and existing public constructors/API contracts used by tests.
- **INV-4:** Runs locally without JWT login or cloud workers.

---

## Codebase Grounding (Verified Gaps)

| Component | Current Live Behavior | Gap vs. `OKR-3` / `INV-2` |
| --- | --- | --- |
| `NotificationService` (`61` lines) | Single `notifyJobReady(Job)` method; hardcodes `"Carousel Ready for Review"` & `"Slides: %d"`; sends `text`, `content`, `jobId`, `status`, `imageUrls` | Wrong copy for `SINGLE_IMAGE`/`STORY`/`REEL`; **does not call `SecretRedactor.redact(...)`**; no `FAILED`/`PUBLISH_FAILED` alerts; no `EXPIRING_SOON`/`EXPIRED` account alerts |
| `GenerationService` (lines `1143`, `1146`, `1178`, `1194`, `1225`) | Calls `notifyJobReady` on `COMPLETED` (including `REEL`); catches exceptions and sets `FAILED` with redacted `errorMessage` | Never calls `NotificationService` when jobs transition to `FAILED` |
| `PublisherScheduler` (lines `78–99`) | Transitions to `PUBLISH_FAILED` on `AccountCredentialException`, `IllegalStateException`, or `Exception`; 3-arg constructor used by 6 test files | Never calls `NotificationService` on `PUBLISH_FAILED` (or optional `PUBLISHED`) |
| `JobRecoveryService` (`40` lines) | On `ApplicationReadyEvent`, resets `PENDING`/`GENERATING`/`RENDERING`/`PUBLISHING` to `FAILED` or `PUBLISH_FAILED` with `"Interrupted by server restart while in " + previous` | Discards `instagramContainerId` context on interrupted `PUBLISHING` jobs; sends no webhook alert; risks blind `?resetContainer=true` double-posts |
| `InstagramAccountService.deriveStatus` (line `244`) | Already computes `EXPIRED` (`expiresAt < now`) and `EXPIRING_SOON` (`<= now + 7d`) | No scheduled monitor dispatches webhook alerts for expiring/expired accounts |
| `SchedulerConfig` | `@EnableScheduling` gated by `app.scheduling.enabled=true` | Reuse this existing gate for expiry checks |
| `InstagramPublisherService` | Persists `instagramContainerId` **before** calling `media_publish` across all 4 formats; calls `warnIfTokenError` on 401/403/`OAuthException`/code `190` | Ready as-is for dry-run/live verification; note crash window between Meta `media_publish` succeeding and `job.setInstagramMediaId` saving |
| `JobEventService` (line `43`) | Completes SSE emitters on `COMPLETED`, `FAILED`, `PUBLISHED` | Minor gap: does not complete emitters on `PUBLISH_FAILED` (optional low-risk touch, note only) |
| `PipelineFeatureTests` (line `141`) | Asserts exact string `"Interrupted by server restart while in PUBLISHING"` | Must be updated alongside `JobRecoveryService` message hardening |

---

## Architecture & Component Boundaries

```mermaid
flowchart LR
    GS["GenerationService"] -->|"notifyJobReady / notifyJobFailed"| NS["NotificationService"]
    PS["PublisherScheduler"] -->|"notifyPublishFailed"| NS
    JR["JobRecoveryService (ApplicationReadyEvent)"] -->|"preserve containerId + notifyJobFailed / notifyPublishFailed"| NS
    AE["AccountExpiryMonitor (@Scheduled)"] -->|"deriveStatus (EXPIRING_SOON / EXPIRED) + cooldown"| NS
    NS -->|"SecretRedactor.redact() on all strings"| WH["External Webhook (optional; blank = no-op)"]
    AE -->|"read-only"| IAR["InstagramAccountRepository"]
    JR -->|"read/save"| JBR["JobRepository"]
    PS -->|"claim/publish/save"| JBR
    PS -->|"dry-run / live"| IPS["InstagramPublisherService"]
```

No new database tables or Flyway migrations are required. All components run inside the existing `insta-api` Spring Boot `4.1.0` monolith.

---

## Detailed Contracts

### 1. `NotificationService` (Format-Aware, Redacted, Backwards-Compatible)

**Constructor compatibility (`INV-3`):**
- Keep existing `public NotificationService(@Value("${app.notifications.webhook-url:}") String webhookUrl)` signature (can remain the sole Spring constructor so zero bean ambiguity).
- Optional future override for tests: package-private `NotificationService(String webhookUrl, RestClient restClient)` (keeps MockRestServiceServer / stub testing clean without network calls).

**Public methods:**
- `void notifyJobReady(Job job)` — format-aware copy for `CAROUSEL`, `SINGLE_IMAGE`, `STORY`, `REEL`:
  - `CAROUSEL`: `"Carousel Ready for Review"` — slide count, QA score, `POST /api/v1/carousels/{id}/approve`.
  - `SINGLE_IMAGE`: `"Single Image Ready for Review"` — `aspectRatio`, QA score, approve endpoint.
  - `STORY`: `"Story Ready for Review"` — `9:16`, QA score, approve endpoint.
  - `REEL`: `"Reel Ready for Review"` — `durationSeconds`, `audioTrackId` (e.g. `none (silent)` when absent/none), `videoUrl`, `coverUrl`, approve endpoint.
- `void notifyJobFailed(Job job)` — for `FAILED` generation/render/recovery errors (includes redacted `errorMessage` and `mediaFormat`).
- `void notifyPublishFailed(Job job)` — for `PUBLISH_FAILED` (includes redacted `errorMessage`, `mediaFormat`, `instagramContainerId` if present, and explicit retry guidance: keep `resetContainer=false` when a container ID exists).
- `void notifyAccountTokenStatus(InstagramAccount account, InstagramAccountDerivedStatus status)` — only accepts `EXPIRING_SOON` or `EXPIRED`; never reads or touches `encryptedAccessToken`. Includes `accountId`, `handle`, `displayName`, `status`, `tokenExpiresAt`, and rotation path (`PATCH /api/v1/instagram-accounts/{id}`).

**Webhook JSON contract (additive over existing keys):**
- Always preserved when job-scoped: `text`, `content`, `jobId`, `status`, `imageUrls` (empty list when null/reel).
- Added on all events: `event` (`JOB_READY`, `JOB_FAILED`, `PUBLISH_FAILED`, `TOKEN_EXPIRING_SOON`, `TOKEN_EXPIRED`), `timestamp` (ISO-8601 UTC).
- Added on job events: `mediaFormat`, `aspectRatio`, `instagramContainerId` (nullable), `errorMessage` (nullable, redacted), `videoUrl` (nullable, `REEL`), `coverUrl` (nullable, `REEL`).
- Added on account events: `accountId`, `handle`, `displayName` (nullable), `accountStatus`, `tokenExpiresAt` (nullable ISO-8601).
- **Use `LinkedHashMap` (not `Map.of(...)`)** because `Map.of` throws `NullPointerException` on null values!

**Redaction & fault isolation (`INV-2`, `INV-3`):**
- Single private `sendPayload(String contextId, Map<String, Object> payload)` helper:
  - Early return if `webhookUrl.isEmpty()`.
  - Recursively runs `SecretRedactor.redact(...)` on every `String` value and `List<String>` element (including `topic`, `errorMessage`, `handle`, `displayName`, `text`, `content`).
  - Catches `Exception` and logs `log.warn("Failed to send webhook notification for {}: {}", contextId, SecretRedactor.redact(e.getMessage()))` — never fails generation, rendering, publishing, or startup recovery.
  - Keeps existing timeouts (`2000ms` connect, `4000ms` read).

---

### 2. Call-Site Wiring (Preserve Test Constructors)

1. **`GenerationService`**: already holds `notificationService`.
   - Call `notificationService.notifyJobFailed(saved)` inside the catch blocks of `executeGenerationPipeline`, `executeFreshReelPipeline`, and `executeReelRenderPipeline` (null-safe guard not strictly required if injected, `if (notificationService != null)` is safe for tests that pass `null`).
   - Also keep `notifyJobReady(saved)` on `COMPLETED` (already present at lines `1143` and `1225`).
2. **`PublisherScheduler`**:
   - **CRITICAL:** Keep the existing 3-arg constructor `PublisherScheduler(JobRepository, InstagramPublisherService, JobEventService)` delegating to `this(..., null)` so all 6 existing test files compile untouched!
   - Add `@Autowired` 4-arg constructor taking `NotificationService`.
   - In `publishJob(...)` failure branches (all transitions to `JobStatus.PUBLISH_FAILED`), invoke `notificationService.notifyPublishFailed(job)` after `updateJobStatus(...)` (null-safe).
   - Do **not** fire `notifyPublishFailed` during dry-run validation unless it actually transitions to `PUBLISH_FAILED` (e.g. expired linked account credential failure, which already transitions to `PUBLISH_FAILED`).
3. **`JobRecoveryService`**:
   - Keep existing 1-arg constructor `JobRecoveryService(JobRepository)` delegating to `this(jobRepository, null)`.
   - Add `@Autowired` 2-arg constructor taking `NotificationService`.

---

### 3. `JobRecoveryService` (Container-Aware Restart Recovery)

For every job found in `PENDING`, `GENERATING`, `RENDERING`, or `PUBLISHING`:

| Previous Status | Target Status | `instagramContainerId` | `errorMessage` (redacted) | Webhook |
| --- | --- | --- | --- | --- |
| `PENDING` / `GENERATING` / `RENDERING` | `FAILED` | untouched | `"Interrupted by server restart while in " + previous` | `notifyJobFailed` |
| `PUBLISHING` | `PUBLISH_FAILED` | **preserved (null)** | `"Interrupted by server restart while in PUBLISHING before a Meta container ID was persisted. Verify on Instagram if unsure, then retry via POST /api/v1/carousels/{id}/retry."` | `notifyPublishFailed` |
| `PUBLISHING` | `PUBLISH_FAILED` | **preserved (non-blank)** | `"Interrupted by server restart while in PUBLISHING (instagramContainerId={cid}). Verify on Instagram whether this post went live before retrying. Use POST /api/v1/carousels/{id}/retry (keep resetContainer=false) to resume safely; only pass resetContainer=true if confirmed not published."` | `notifyPublishFailed` |

**Why not auto-resume `PUBLISHING` on startup?**
If the JVM crashed *after* Meta accepted `media_publish` and *before* `job.setInstagramMediaId` saved, auto-resuming could double-post. Marking `PUBLISH_FAILED` with preserved `instagramContainerId` and alerting the operator is strictly safer (`0` blind double-posts).

**Note on `GenerationService.retryJob`:**
Keep `retryJob(jobId, resetContainer)` contract unchanged (`INV-3`) so existing callers and tests stay green. The SSE/API response already surfaces `instagramContainerId`; the new recovery message tells operators exactly when to keep `resetContainer=false`.

---

### 4. `AccountExpiryMonitor` (Scheduled Expiry Alerting, Zero Migration)

New `@Service` class `com.instaworkflow.api.service.AccountExpiryMonitor`:
- Dependencies: `InstagramAccountRepository`, `NotificationService`, cooldown config (`app.notifications.expiry-cooldown-hours:24`), `Clock` (default `Clock.systemUTC()`, injectable for deterministic unit tests).
- Scheduled method:
  ```java
  @Scheduled(fixedDelayString = "${app.notifications.expiry-check-interval-ms:21600000}")
  public void checkExpiringAccounts()
  ```
  - Automatically gated by `SchedulerConfig` (`app.scheduling.enabled=true`).
  - Short-circuits immediately if `!notificationService.isConfigured()` (avoids unnecessary DB scan when webhook URL is blank).
  - Queries `accountRepository.findAll()` (tiny table — single-digit accounts for a solo operator; tenant-scoped `findByTenantIdOrderByHandleAsc` also available if multi-tenant expands later).
  - Calls `InstagramAccountService.deriveStatus(account, now)`.
  - For `EXPIRING_SOON` or `EXPIRED`:
    - Dedupe key: `account.getId() + ":" + status + ":" + account.getTokenExpiresAt()`.
    - Uses `ConcurrentHashMap<String, Instant> lastAlertSentAt`.
    - Sends alert if never sent or `now >= lastSent.plus(cooldown)`.
    - When an account's token is rotated (`tokenExpiresAt` changes) or reverts to `ACTIVE`, the key changes automatically (and stale keys for `ACTIVE` accounts can be pruned).

---

## Configuration Additions

Add to `insta-api/src/main/resources/application.properties` and `.env.example` (all optional with safe defaults):

| Property | Env Var | Default | Purpose |
| --- | --- | --- | --- |
| `app.notifications.webhook-url` | `NOTIFICATION_WEBHOOK_URL` | `""` | Existing; blank disables all webhooks |
| `app.notifications.expiry-check-interval-ms` | `NOTIFICATION_EXPIRY_CHECK_INTERVAL_MS` | `21600000` (6h) | Interval for `AccountExpiryMonitor` |
| `app.notifications.expiry-cooldown-hours` | `NOTIFICATION_EXPIRY_COOLDOWN_HOURS` | `24` | Dedupe cooldown per `(account, status, tokenExpiresAt)` |

---

## Invariants & Decisions

- **PAR-AD-1 — Additive webhook schema (`INV-3`):** Preserve existing keys (`text`, `content`, `jobId`, `status`, `imageUrls`) and add structured fields (`event`, `mediaFormat`, `errorMessage`, `instagramContainerId`, account fields) using `LinkedHashMap`.
- **PAR-AD-2 — Centralized deep redaction (`INV-2`):** Redact every outgoing webhook string and failure log via `SecretRedactor.redact(...)` inside `NotificationService.sendPayload`.
- **PAR-AD-3 — Zero-migration in-memory expiry dedupe (boring tech):** Use `ConcurrentHashMap` with configurable cooldown (`24h`) instead of adding a Flyway `V5` migration. *Trade-off:* at most 1 duplicate alert after a server restart while an account remains expiring/expired — acceptable for a solo operator; can move to DB column if multi-replica ever ships.
- **PAR-AD-4 — Safe-fail restart recovery (no auto-publish on boot):** Interrupted `PUBLISHING` jobs always land in `PUBLISH_FAILED` with `instagramContainerId` preserved and actionable human verification guidance; never auto-call `media_publish` on startup.
- **PAR-AD-5 — Constructor preservation (`INV-3`):** Keep `PublisherScheduler(3-arg)`, `JobRecoveryService(1-arg)`, and `NotificationService(1-arg)` intact so existing tests compile unchanged.

---

## Live Verification Plan (Meta Graph API v25.0)

1. **Automated unit/slice tests (`.\gradlew.bat fastTest --offline`):**
   - `NotificationServiceTests`: all 4 formats ready copy, `FAILED`/`PUBLISH_FAILED`, `EXPIRING_SOON`/`EXPIRED`, blank URL no-op, deep secret redaction (`EAA...`, `access_token=...`, `Bearer ...`), webhook error swallowing.
   - `JobRecoveryServiceTests` + update `PipelineFeatureTests.jobRecoveryMarksInFlightJobsAsFailed`: `PUBLISHING` with container ID vs. without container ID, `RENDERING`, webhook invoked once per recovered job, `instagramContainerId` preserved.
   - `AccountExpiryMonitorTests`: `ACTIVE` skipped, `EXPIRING_SOON` & `EXPIRED` sent once within cooldown, re-sent after cooldown or token rotation, `DISCONNECTED` skipped, blank webhook skipped.
   - `PublisherScheduler` failure test: verifies `notifyPublishFailed` fires on credential failure and runtime exception with redacted message.
2. **Live dry-run verification (`INSTAGRAM_DRY_RUN=true`, 2 Brand-Kit-linked accounts):**
   - Trigger `publish-now` across all 4 formats (`CAROUSEL`, `SINGLE_IMAGE`, `STORY`, `REEL`) split across 2 linked accounts; confirm logs show the exact matching handle per job (`0` cross-account misroutes), container pre-flight passes, and `media_publish` is never called.
   - Optional opt-in live test (`INSTAGRAM_DRY_RUN=false`) when operator approves real posts.

---

## Suggested Story Slice Order

1. **Slice 1 (`NotificationService` + `GenerationService` + `PublisherScheduler` alerting)** — `risk: low`
   - Upgrade `NotificationService`, wire `FAILED` / `PUBLISH_FAILED`, add `NotificationServiceTests`.
2. **Slice 2 (`JobRecoveryService` hardening + `AccountExpiryMonitor`)** — `risk: medium`
   - Container-aware recovery messages + recovery webhooks, update `PipelineFeatureTests`, add `AccountExpiryMonitor` + config docs + `docs/specs/automation_spec.md` §3C/§5 sync.
3. **Slice 3 (Live Meta v25.0 4-format / 2-account verification)** — `risk: high` (manual/live env required)
   - Run dry-run matrix + opt-in live test posts and capture evidence.

## Deferred / Out of Scope

- Automatic OAuth token refresh UI or Meta App Review.
- Completing SSE emitters on `PUBLISH_FAILED` in `JobEventService` (optional follow-up).
- Cross-replica DB-backed expiry alert deduplication (unneeded while single-instance).
- Auth/JWT resource-server wiring (`INV-4`).
