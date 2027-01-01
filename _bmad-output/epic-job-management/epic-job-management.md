---
id: epic-job-management
type: epic
title: "Job Management — Delete, Unschedule, In-Flight Cancel & Bulk Cleanup"
status: done
owners:
  pm: John (bmad-agent-pm)
  po: Sofia (bmad-agent-po)
  ux: Sally (bmad-agent-ux-designer)
  architect: Winston (bmad-agent-architect)
  dev_handoff: Amelia (bmad-agent-dev)
sources:
  - insta-api/src/main/java/com/instaworkflow/api/controller/GenerationController.java
  - insta-api/src/main/java/com/instaworkflow/api/controller/GenerationControllerAdvice.java
  - insta-api/src/main/java/com/instaworkflow/api/service/GenerationService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/PublisherScheduler.java
  - insta-api/src/main/java/com/instaworkflow/api/service/JobEventService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/JobRecoveryService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/AutoQueueService.java
  - insta-api/src/main/java/com/instaworkflow/api/entity/Job.java
  - insta-api/src/main/java/com/instaworkflow/api/entity/JobStatus.java
  - insta-api/src/main/java/com/instaworkflow/api/entity/AutoQueueSlot.java
  - insta-api/src/main/java/com/instaworkflow/api/repository/JobRepository.java
  - insta-api/src/main/java/com/instaworkflow/api/repository/AutoQueueSlotRepository.java
  - insta-api/src/main/java/com/instaworkflow/api/service/storage/StorageService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/storage/CloudinaryStorageService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/storage/LocalStorageService.java
  - insta-api/src/main/resources/db/migration/V1__baseline_existing_schema.sql
  - insta-api/src/main/resources/db/migration/V3__single_image_and_story_formats.sql
  - insta-api/src/main/resources/db/migration/V7__auto_queue_schedules.sql
  - carousel-maker-ui/src/pages/QueuePage.tsx
  - carousel-maker-ui/src/components/QueueJobDrawer.tsx
  - carousel-maker-ui/src/components/ConfirmDialog.tsx
  - carousel-maker-ui/src/utils/queueHelpers.ts
  - carousel-maker-ui/src/services/instaApi.ts
  - carousel-maker-ui/DESIGN.md
  - docs/specs/automation_spec.md
  - _bmad-output/epic-auto-queue-v2/epic-auto-queue-v2.md
  - _bmad-output/deferred-work.md
---

# Job Management — Epic Plan (PM · UX · Architect · PO)

> **Status:** **Done** (`Stories 1–4` implemented & verified 2027-01-01; `OQ-1`–`OQ-4` resolved). Interactive browser smoke check at `1440×900` / `390×844` remains recommended before shipping.

---

## 0. Live-Code Validation Gate

Validated directly against `insta-api`, Flyway migrations `V1`–`V7`, `carousel-maker-ui`, `docs/specs/automation_spec.md`, and `_bmad-output/deferred-work.md`:

| Area | Verified Fact in Code | Planning Impact |
| --- | --- | --- |
| Existing endpoints | `GenerationController.java` exposes list, get, create, upload, repurpose, approve, publish-now, retry, and SSE events — **no `DELETE` or `unapprove` endpoint**. | Add `DELETE /api/v1/carousels/{jobId}`, `POST /api/v1/carousels/{jobId}/unapprove`, and (Story 4) `POST /api/v1/carousels/bulk-delete`. |
| `job_image_urls` FK | `V1__baseline_existing_schema.sql:33` has `FOREIGN KEY (job_id) REFERENCES jobs (id)` with **no `ON DELETE CASCADE`**. | Add Flyway `V8` adding `ON DELETE CASCADE` so atomic conditional SQL deletes never fail with FK violations. |
| `source_job_id` FK | `V3__single_image_and_story_formats.sql:4` already has `REFERENCES jobs (id) ON DELETE SET NULL`. | Repurposed child `STORY`/`SINGLE_IMAGE`/`REEL` jobs survive parent `CAROUSEL` deletion safely. |
| `auto_queue_*` FKs | `V7__auto_queue_schedules.sql:33,53` already have `ON DELETE SET NULL` on `used_job_id` and `job_id` — **no index on `auto_queue_slots.job_id`**. | FK won't block delete, but `AutoQueueSlot.slotState` must be updated explicitly in the same transaction so slots don't stay `QUEUED` with `job_id = NULL`. Add `idx_auto_queue_slots_job_id` in `V8`. |
| `post_insights.job_id` | `V1__baseline_existing_schema.sql:82` has nullable `job_id UUID` with no FK. | Protecting `PUBLISHED` jobs from deletion (`409 Conflict`) prevents orphaned analytics rows. |
| `PublisherScheduler` claim | `PublisherScheduler.java:85` atomically transitions `APPROVED -> PUBLISHING` via `JobRepository.transitionStatus`. | Delete & unapprove **must** use atomic conditional SQL `WHERE status IN (...)` / `WHERE status = 'APPROVED'` to prevent race conditions with live publishing. |
| Async executor (`F31`) | `GenerationService.java:195,529` spawns an unclosed `Executors.newVirtualThreadPerTaskExecutor()` per async job with no `Future` tracking or cancellation checks. | In-flight cancellation (`PENDING`/`GENERATING`/`RENDERING`) requires a shared managed executor + `Future` registry + cooperative checks (Story 3 fixes `F31`). |
| SSE leak (`F30`) | `JobEventService.java:43` does not complete `SseEmitter` instances on `PUBLISH_FAILED` and has no deletion event. | Story 2 fixes `F30` and emits a dedicated SSE `event: "deleted"` before completing emitters. |
| Storage cleanup | `StorageService` has `deleteImage` and `deleteVideo`, but **no `deletePdf`**; `Job` stores full URLs rather than Cloudinary `public_id`s. | Story 2 adds `deletePdf` + a defensive `StorageAssetKeyExtractor` (best-effort, post-commit). |
| Modal primitive | `ConfirmDialog.tsx` already exists (portaled, `role="alertdialog"`, `useDialogFocus`, Cancel focused by default). `QueuePage.tsx:1707` already supports `suspendKeyboard` on `QueueJobDrawer`. | Reuse `ConfirmDialog` (`INV-6`); add optional `isBusy` and `requireAckLabel` props for `PUBLISH_FAILED` container warnings. |
| Caption editing | Deferred as Story 5 in `epic-auto-queue-v2` (`OQ-1`). | Out of scope here — keep epic focused on lifecycle & cleanup. |
| Spec alignment | `docs/specs/automation_spec.md` matches current `GenerationController` endpoints. | Update `docs/specs/automation_spec.md` in Story 1/3/4 as endpoints ship. |

---

## 1. Product Requirements & Scope (John — Product Manager)

### Problem Statement
Creators can generate, upload, approve, schedule, publish, retry, and repurpose jobs — **but cannot delete a queued/failed job or pull an `APPROVED` job back from publishing**. Mistakes, duplicate generations, stale `FAILED` runs, and Auto-Queue-blocked `APPROVED` slots currently require direct database intervention (and `epic-auto-queue-v2` explicitly directs users to *"Manage or cancel it in Publish Queue"*).

### Goal & Measurable Outcomes

| OKR | Outcome | Concrete Signal |
| --- | --- | --- |
| **OKR-1 (Control & Safety)** | Creators can delete safe non-live jobs and unschedule `APPROVED` jobs with zero accidental publishes. | `DELETE` works on `COMPLETED`, `APPROVED`, `FAILED`, `PUBLISH_FAILED`; `unapprove` reverts `APPROVED -> COMPLETED`; atomic guards block `PUBLISHING`/`PUBLISHED` races (`409`). |
| **OKR-2 (Cross-Surface Integrity)** | Queue, Auto-Queue slots, and repurposed lineage never drift out of sync. | Deleting a linked Auto-Queue job cleanly updates its `AutoQueueSlot`; repurposed child jobs remain intact (`source_job_id = NULL`). |
| **OKR-3 (Batch Hygiene)** | Creators can clear stale `FAILED` / `COMPLETED` clutter in one confirmed action. | List view bulk delete handles up to 50 jobs per call with partial-success reporting and zero `window.confirm` dialogs. |
| **OKR-4 (Resource Cleanliness)** | Deleting jobs stops wasted compute/storage over time. | Story 2 removes orphaned Cloudinary/local images, PDFs, and videos post-commit; Story 3 cancels in-flight generation jobs cooperatively (fixing `F30` & `F31`). |

### In Scope
1. **Delete single job** (`DELETE /api/v1/carousels/{jobId}`) for `COMPLETED`, `APPROVED`, `FAILED`, `PUBLISH_FAILED` (and `PENDING`, `GENERATING`, `RENDERING` once Story 3 lands).
2. **Unschedule / Unapprove job** (`POST /api/v1/carousels/{jobId}/unapprove`) moving `APPROVED -> COMPLETED` (optionally clearing `scheduledAt`) so creators can pull a post back without deleting it.
3. **Linked Auto-Queue slot handling** when deleting a job tied to an `AutoQueueSlot`, plus actionable `"Open in Queue"` link in Auto-Queue `409` banners.
4. **Best-effort storage asset cleanup** (images, PDF, video, cover) + SSE `deleted` event & `F30` fix.
5. **Cooperative cancellation for in-flight jobs** (`PENDING` / `GENERATING` / `RENDERING`) + managed executor (`F31` fix).
6. **Bulk delete** in Queue List view (Story 4, capped at 50 jobs).

### Explicit Non-Goals
- **Never delete live Instagram posts via Graph API.** Deleting a job in `insta-workflow` only removes the local queue record (and its unreferenced assets).
- **No deletion of `PUBLISHED` jobs in MVP** (preserves `post_insights` analytics and live IG reconciliation).
- **No soft-delete Trash / 30-day restore bin in MVP** (pending `OQ-1`).
- **No inline caption/hashtag editing** (already tracked as deferred Story 5 in `epic-auto-queue-v2`).
- **No `auth-service` JWT resource-server wiring** (keep `/api/v1/carousels/*` private/localhost-only until the auth epic lands).

### Binding Invariants
- **INV-1:** Never delete or unapprove a job in `PUBLISHING` (`409 Conflict`).
- **INV-2:** Never delete a `PUBLISHED` job (`409 Conflict`).
- **INV-3:** State-changing deletes/unapproves must use atomic conditional SQL predicates (`WHERE status ...`) to eliminate races with `PublisherScheduler`.
- **INV-4:** Deleting a parent `CAROUSEL` never deletes repurposed child jobs (`source_job_id ON DELETE SET NULL`).
- **INV-5:** Storage cleanup failures never block DB deletion or roll back committed state.
- **INV-6:** All destructive confirmations reuse `ConfirmDialog.tsx` (`role="alertdialog"`, `useDialogFocus`), never `window.confirm`.
- **INV-7:** `docs/specs/automation_spec.md` is updated alongside shipped endpoints.

### Resolved Decisions (2027-01-01 — Approved Defaults)

| ID | Question | Resolution |
| --- | --- | --- |
| **OQ-1** | Hard delete vs. soft delete (`deleted_at` / `ARCHIVED` status)? | **Approved: Hard delete** (matches `drafts`, `brand_kits`, `auto_queue_topics`, `instagram_accounts`; keeps `JobStatus` and scheduler queries simple). |
| **OQ-2** | Should Story 1 delete `PENDING`/`GENERATING`/`RENDERING` immediately or defer to Story 3? | **Approved: Defer to Story 3** (`409` in Story 1, cooperative cancel + `F31` fix in Story 3). |
| **OQ-3** | When a job linked to an `AutoQueueSlot` is deleted, what happens to the slot & topic? | **Approved: Slot → `SKIPPED`** (`error_code = 'JOB_DELETED'`, message `"Linked job deleted from Publish Queue"`); topic remains `USED`. |
| **OQ-4** | Extra safeguard when deleting `PUBLISH_FAILED` jobs with a persisted `instagramContainerId`? | **Approved: Required acknowledgement checkbox** in `ConfirmDialog` (*"I verified this post is not live on Instagram"*). |

---

## 2. Technical Architecture & Contracts (Winston — System Architect)

### Data Model & Flyway Migration (`V8__job_delete_safety.sql`)
- Keep `V1`–`V7` immutable. All DDL must work in PostgreSQL **and** H2 `;MODE=PostgreSQL`:
  1. Recreate `fk_job_image_urls_job` on `job_image_urls(job_id)` with `ON DELETE CASCADE`.
  2. Add index `idx_auto_queue_slots_job_id ON auto_queue_slots (job_id)` for fast lookup on delete.
- No new columns on `jobs` (assuming `OQ-1 = Hard delete`).

### Atomic Concurrency & Transaction Boundaries

```mermaid
sequenceDiagram
    participant UI as QueuePage / Drawer
    participant API as GenerationController
    participant Svc as GenerationService (@Transactional)
    participant DB as PostgreSQL (jobs + slots)
    participant Post as After-Commit Hook (Executor)

    UI->>API: DELETE /api/v1/carousels/{jobId}?cleanupAssets=true
    API->>Svc: deleteJob(jobId, tenantId, cleanupAssets)
    Svc->>DB: SELECT job (snapshot URLs + status)
    alt not found / wrong tenant
        Svc-->>API: 404 Not Found
    else status not in deletable set
        Svc-->>API: 409 Conflict (current status)
    end
    Svc->>DB: UPDATE auto_queue_slots SET slot_state='SKIPPED', error_code='JOB_DELETED' WHERE job_id=:id
    Svc->>DB: DELETE FROM jobs WHERE id=:id AND tenant_id=:tenantId AND status IN (:deletable)
    Note over DB: Row lock serializes against PublisherScheduler APPROVED→PUBLISHING
    alt 0 rows deleted (raced!)
        Svc->>DB: re-read job status
        Svc-->>API: 409 Conflict (fresh status) or 404
    else 1 row deleted
        Svc->>Post: registerSynchronization(afterCommit): SSE deleted + delete unreferenced assets
        Svc-->>API: 204 No Content
    end
```

### API Contracts (`GenerationController`, `/api/v1`)

1. **`DELETE /api/v1/carousels/{jobId}?cleanupAssets=true`**
   - `204 No Content` (empty body — matches `DELETE /api/v1/instagram-accounts/{id}` and `DELETE /api/v1/auto-queue/topics/{topicId}`).
   - `400 Bad Request` — malformed UUID (handled by `GenerationControllerAdvice`).
   - `404 Not Found` — `{ "error": "Job not found: <jobId>" }` (tenant-scoped under `DEFAULT_TENANT_ID = 1L`).
   - `409 Conflict` — `{ "error": "...", "code": "JOB_NOT_DELETABLE", "status": "<CURRENT_JOB_STATUS>" }`.
   - Deletable set:
     - Story 1: `{ COMPLETED, APPROVED, FAILED, PUBLISH_FAILED }`
     - Story 3: adds `{ PENDING, GENERATING, RENDERING }`
     - Always forbidden (`409`): `{ PUBLISHING, PUBLISHED }`

2. **`POST /api/v1/carousels/{jobId}/unapprove`**
   - Optional JSON body: `{ "clearSchedule": true }` (defaults to `true`).
   - `200 OK` — updated `CarouselResponse` (`status: "COMPLETED"`, `scheduledAt: null` when cleared).
   - `404 Not Found` — missing or cross-tenant job.
   - `409 Conflict` — `{ "error": "...", "code": "JOB_NOT_APPROVED", "status": "<CURRENT_JOB_STATUS>" }`.
   - Atomic JPQL:
     ```sql
     UPDATE Job j
        SET j.status = 'COMPLETED',
            j.scheduledAt = CASE WHEN :clearSchedule = true THEN NULL ELSE j.scheduledAt END
      WHERE j.id = :id AND j.tenantId = :tenantId AND j.status = 'APPROVED'
     ```

3. **`POST /api/v1/carousels/bulk-delete` (Story 4)**
   - Request: `{ "jobIds": ["<uuid>", ...], "cleanupAssets": true }` (`1..50` unique UUIDs; `400` if empty or `> 50`).
   - Executes per-job transactional `deleteJob` (partial success allowed).
   - `200 OK`:
     ```json
     {
       "deletedIds": ["..."],
       "skipped": [{ "jobId": "...", "reason": "Cannot delete job in status PUBLISHED.", "status": "PUBLISHED" }]
     }
     ```

### Storage Asset Cleanup (Story 2)
- Add `default void deletePdf(String fileName)` to `StorageService`:
  - `CloudinaryStorageService`: `cloudinary.uploader().destroy(fileName + ".pdf", ObjectUtils.asMap("resource_type", "raw"))`.
  - `LocalStorageService`: `Files.deleteIfExists(Paths.get("output").resolve(fileName + ".pdf"))`.
- Add pure, unit-tested `StorageAssetKeyExtractor`:
  - Parses Cloudinary `secure_url` (extracts `public_id` without version prefix or extension for images/videos, keeping `.pdf` stripped consistently with `savePdf`).
  - Parses local `output/` paths safely (rejecting path traversal `..`).
  - Returns `Optional.empty()` for unknown/external URLs (never throws).
- Before deleting any asset, verify no other `jobs` row references that URL (`existsByImageUrl` / `existsByPdfUrl` / `existsByVideoUrl` / `existsByCoverUrl`) — defensive guard against shared URLs.
- Run strictly after DB commit (`TransactionSynchronizationManager`) on the shared executor; log redacted warnings on failure.

### Cooperative In-Flight Cancellation & Executor Hygiene (Story 3, Fixes `F31`)
- Replace per-job `Executors.newVirtualThreadPerTaskExecutor()` calls in `GenerationService.java:195,529` with a single managed `ExecutorService asyncExecutor = Executors.newVirtualThreadPerTaskExecutor()` closed via `@PreDestroy`.
- Track running jobs in `ConcurrentHashMap<UUID, Future<?>> activeTasks` (removed in `finally`).
- Add `isJobStillActive(UUID jobId)` check (`jobRepository.existsById(jobId)` + not in `cancelledJobs` cache):
  - Check before entering `GENERATING`, before `RENDERING`, before storage upload/completion save, and before `notificationService.notifyJobReady`.
  - On terminal completion write, use conditional `UPDATE` (never `save()` on a detached entity!) so a deleted job is **never** resurrected as a zombie row.
  - On delete of `PENDING`/`GENERATING`/`RENDERING`: delete DB row atomically, add to short-lived `cancelledJobs` set, call `future.cancel(true)` (best-effort interrupt), publish SSE `deleted`, and clean up any already-uploaded artifacts if produced after cancel.
- Note: Playwright `browserLock` calls won't break because `RenderingService` already handles context closure in `try`-with-resources; interrupted threads abort before calling `notifyJobReady`.

### SSE Contract (Story 2, Fixes `F30`)
- `JobEventService`:
  - Complete and remove emitters on `PUBLISH_FAILED` as well as `COMPLETED`, `FAILED`, `PUBLISHED` (fixes `F30`).
  - Add `publishDeleted(UUID jobId)`: sends SSE `event: "deleted"` with `{ jobId, timestamp }`, then completes and removes all emitters for `jobId`.
  - Keeping `event: "deleted"` separate from `event: "status"` preserves full backwards compatibility with `isKnownJobStatus()`.

### Security & Redaction
- Keep `/api/v1/carousels/*` private/localhost-only until `auth-service` JWT resource-server wiring lands (consistent with all other `insta-api` routes).
- Scrub all logged/returned error messages via `SecretRedactor.redact(...)`.

### Mini-ADRs
1. **Hard delete over soft delete** (`OQ-1`): Keeps `JobStatus`, `PublisherScheduler`, and `QueuePage` filters simple and avoids leaked zombie states.
2. **Atomic conditional SQL over read-modify-write**: Eliminates check-then-act races with `PublisherScheduler.transitionStatus`.
3. **URL-based post-commit cleanup over new DB columns**: Zero bloat on `jobs`, zero risk of storage hiccups blocking DB deletes.
4. **Separate SSE `event: "deleted"`**: Avoids breaking existing `status` enum validators on connected clients.

---

## 3. UX & Interaction Design (Sally — UX Designer)

Grounded in `carousel-maker-ui/DESIGN.md`, `QueuePage.tsx`, `QueueJobDrawer.tsx`, `ConfirmDialog.tsx`, and `useDialogFocus.ts`.

### Action Matrix by `JobStatus` (Single Helper in `queueHelpers.ts`)

| `JobStatus` | `Unschedule` | `Delete` | Notes / Safeguards |
| --- | --- | --- | --- |
| `PENDING` / `GENERATING` / `RENDERING` | No | Story 1: Disabled (tooltip)<br>Story 3: `Cancel & Delete` | Explains clearly why unavailable (Story 1) or confirms stopping generation (Story 3). |
| `COMPLETED` (Awaiting) | No | Yes | Standard danger `ConfirmDialog`. |
| `APPROVED` (unscheduled or `Scheduled*`) | **Yes** (primary pull-back) | Yes (stronger warning) | Confirm copy names scheduled time + warns publishing will be cancelled; suggests `Unschedule` if creator only wants to pause/edit. |
| `FAILED` | No | Yes | Easy cleanup action beside `Details` / `Reopen in Studio`. |
| `PUBLISH_FAILED` | No | Yes (with container ack if `instagramContainerId` set) | Shows `Retry Publish` as primary recovery; if `instagramContainerId` exists, `ConfirmDialog` requires ack checkbox (`OQ-4`). |
| `PUBLISHING` | No | **Disabled / Hidden** | Tooltip: `"Cannot delete while publishing to Instagram."` |
| `PUBLISHED` | No | **Disabled / Hidden** | Tooltip: `"Published posts are kept for Insights analytics."` |

### Surface Placement
1. **`QueueJobDrawer.tsx` (Primary Management Surface)**
   - Keep `drawer-foot` focused on positive workflow CTAs (`Publish Now`, `Repurpose…`, `Reopen in Studio`).
   - Add a hairline-separated **"Manage / Danger Zone"** section at the bottom of `drawer-body` containing `Unschedule` (when `APPROVED`, neutral outline) and `Delete Job` (`btn-danger-outline` using `var(--color-status-danger)` `#F87171`). Prevents accidental mis-taps on `390px` mobile.
2. **`QueuePage.tsx` — List View**
   - Add compact `Delete` action button (`min-height: 36px`, `44px` on `<= 640px`, `aria-label="Delete job <topic>"`) on `COMPLETED`, `FAILED`, and `PUBLISH_FAILED` cards.
   - Keep `APPROVED` `Unschedule` / `Delete` inside `QueueJobDrawer` (requires intentional open first).
   - Keep **Month / Week / Timeline calendar cells free of inline trash icons** so drag-and-drop and click selection stay clean.
3. **List View Bulk Cleanup Bar (Story 4)**
   - Toggleable selection mode or row checkboxes (disabled on `PUBLISHING`/`PUBLISHED`) + quick chip `"Select failed"`.
   - Sticky compact bar: `N selected · Clear · Delete Selected (N)` → single `ConfirmDialog` listing count & status breakdown.
   - Keep `"Select failed"` strictly limited to `FAILED` / `PUBLISH_FAILED` (never auto-selects `APPROVED`).
4. **Auto-Queue Integration (`/auto-queue`)**
   - Turn Auto-Queue's `409` message (*"Manage or cancel it in Publish Queue"*) into an actionable **"Open in Queue"** link (`/queue?jobId=<id>`).
   - Invalidate `['auto-queue-slots']` after any job delete so linked slots reflect `JOB_DELETED` immediately.

### `ConfirmDialog` Enhancements & Accessibility
- Reuse `ConfirmDialog.tsx` (`role="alertdialog"`, `aria-modal="true"`, `Tab` trap, `Escape` cancel, focus restored to opener, `Cancel` focused by default).
- Add optional props:
  - `isBusy?: boolean` (disables buttons, shows spinner `"Deleting…"`, blocks backdrop/Escape dismiss while request is in-flight).
  - `requireAckLabel?: string` (renders unchecked checkbox gating `Confirm` — used for `PUBLISH_FAILED` with `instagramContainerId`).
  - `details?: ReactNode` (renders structured status badge, scheduled timestamp, Auto-Queue slot impact notice, and `"Repurposed child items will be kept"` lineage note).
- Align danger icon tint in `ConfirmDialog.tsx:68` to `var(--color-status-danger)` when `tone === 'danger'` (currently uses `--color-status-warning`).
- Pass `suspendKeyboard={deleteTargetJob !== null}` to `QueueJobDrawer` (matching existing `repurposeSourceJob !== null` pattern at `QueuePage.tsx:1707`) so `Escape` closes `ConfirmDialog` first without closing the drawer underneath.

### States Checklist
- **Idle / Populated:** Distinct reversible (`Unschedule`) vs. destructive (`Delete`) hierarchy; disabled tooltips explain exact status constraints.
- **Confirming:** Names topic, status, scheduled time (if set), Auto-Queue slot note (if linked), and lineage preservation note.
- **In-flight (no optimistic delete):** Waits for HTTP `204` before removing from React Query cache (matching `executeRescheduleWithRollback` convention).
- **Success:** Closes drawer if open, removes job from cache, invalidates `['carousel-jobs']` & `['auto-queue-slots']`, announces via `role="status"` inline banner.
- **Error:** `role="alert"` inline banner. On `404` treat gracefully as `"Job was already deleted — queue refreshed"`. On `409` auto-refresh job list so the updated status (e.g., `PUBLISHING`) becomes visible.
- **Mobile (`390×844`):** `>= 44px` tap targets; no horizontal overflow; respect `@media (prefers-reduced-motion: reduce)`.

---

## 4. Dependency-Ordered Backlog (Sofia — Product Owner)

| ID | Story | Risk | After | HitL | Scope Summary |
| --- | --- | --- | --- | --- | --- |
| **1** | **DONE** — Safe Job Delete & Unschedule (Backend + Drawer/List UI) | high | — | false | `V8` migration (`ON DELETE CASCADE` on `job_image_urls`, index on `auto_queue_slots.job_id`), atomic conditional `DELETE /api/v1/carousels/{jobId}` (`COMPLETED`, `APPROVED`, `FAILED`, `PUBLISH_FAILED`; `409` otherwise) and `POST /api/v1/carousels/{jobId}/unapprove`, `AutoQueueSlot` → `SKIPPED`/`JOB_DELETED` in same transaction, `ConfirmDialog` `isBusy`/`requireAckLabel`/`details` + danger icon token fix, `QueueJobDrawer` Danger Zone + `QueuePage` list delete + `suspendKeyboard`, unit/integration/UI tests, `docs/specs/automation_spec.md` update. |
| **2** | **DONE** — Best-Effort Storage Cleanup & SSE Terminal Fix (`F30`) | medium | 1 | false | `StorageService.deletePdf` (+ Cloudinary raw & Local implementations), `StorageAssetKeyExtractor` (URL → key, safe traversal checks, unit tests), URL ref-count guard, post-commit async cleanup hook, `JobEventService` `event: "deleted"` + emitter completion on `PUBLISH_FAILED` (`F30`), `useJobEvents` handler for `deleted`. |
| **3** | **DONE** — Cancel & Delete In-Flight Jobs + Managed Executor (`F31`) | high | 1 | false | Replace per-job `newVirtualThreadPerTaskExecutor()` with shared managed executor (`@PreDestroy`, fixes `F31`), `activeTasks` `Future<?>` registry, cooperative `isJobStillActive` guards + conditional terminal write (no zombie re-inserts), allow `DELETE` on `PENDING`/`GENERATING`/`RENDERING` (`PUBLISHING`/`PUBLISHED` remain `409`), UI `Cancel & Delete` copy & tests. |
| **4** | **DONE** — Bulk Cleanup Toolbar & Auto-Queue Cross-Link | low | 1 | false | `POST /api/v1/carousels/bulk-delete` (cap 50, partial-success `{ deletedIds, skipped }`), List View multi-select + `"Select failed"` quick chip + sticky bulk bar + single `ConfirmDialog` summary, clickable `"Open in Queue"` link in Auto-Queue `409` conflict banners, docs/tests. |

> **Parallel execution tip:** Once **Story 1** merges, **Stories 2, 3, and 4** can run independently (coordinate shared props in `GenerationService.java` and `QueuePage.tsx`).

---

## 5. Verification Baseline (All Stories)

- **`insta-api`:** `.\gradlew.bat fastTest --offline`
  - Flyway `V8` migration test on H2 `;MODE=PostgreSQL` (`job_image_urls` cascade + index).
  - Atomic race/guard tests: `DELETE` & `unapprove` returning `409` when status transitioned to `PUBLISHING` or `PUBLISHED`; `404` on missing/cross-tenant job.
  - `AutoQueueSlot` transitions to `SKIPPED` (`error_code = 'JOB_DELETED'`) and repurposed child keeps `source_job_id = NULL` on parent delete.
  - Story 2: `StorageAssetKeyExtractor` unit tests (Cloudinary image/pdf/video, local path, malformed/external URL, path traversal) + `JobEventService` `PUBLISH_FAILED` & `deleted` emitter completion tests.
  - Story 3: cooperative cancel test confirming deleted job is not resurrected and `notifyJobReady` is skipped.
  - Story 4: bulk-delete cap (`> 50` → `400`) and mixed-status partial success test.
- **`carousel-maker-ui`:** `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`
  - Unit tests for action-matrix helpers (`canDeleteJob`, `canUnscheduleJob`, `requiresContainerAck`), `ConfirmDialog` ack gating & `isBusy`, `useJobEvents` `deleted` event handling, `suspendKeyboard` `Escape` precedence.
- **UI Smoke Check (`1440×900` & `390×844`):**
  - Drawer Danger Zone layout, `Unschedule` & `Delete` end-to-end, `Escape` closes `ConfirmDialog` without closing `QueueJobDrawer`, `>= 44px` mobile tap targets, zero console errors.
