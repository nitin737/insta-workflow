---
type: epic-result
parent: "epic-content-calendar-views"
status: done
interactive: false
review: medium
baseline_revision: "3a5daeaf6d7e0aa2db5a8ad22942e8636fa79034"
integration_branch: "feat/epic-5-content-calendar-views"
existing_implementation_commit: "477f1169d1b09cb6ac1b22eeff26fbdc0b34c23c"
---

# Epic 5 Result — Content calendar and scheduling views

## Discovery & Branch Note

Commit `477f116` (`feat(queue): add date-range calendar views, job drawer, and drag-and-drop rescheduling (epic 5)`) had already landed on `main` and `origin/main` before this session, leaving Stories `5.1` and `5.2` marked `backlog` without result files, with four minor UI gaps and `docs/specs/automation_spec.md` out of sync.

During execution, a concurrent Epic 6 session switched the shared working tree from `feat/epic-5-content-calendar-views` to `feat/epic-6-discovery-analytics-dashboard` and began editing unrelated Epic 6 files (`AppRouter.tsx`, `main.tsx`, `AutoGeneratorPage.tsx`, `instaApi.ts`, `AnalyticsController.java`, etc.). To avoid interfering with that session, this epic's 6 modified files and 3 result files are committed cleanly onto `feat/epic-5-content-calendar-views` via an isolated temporary git worktree without switching the shared working tree or touching any Epic 6 files.

## Item Status

| Ref | Ticket | Status | Result File |
| --- | --- | --- | --- |
| 5.1 | `story-date-range-query-calendar-views.md` | built | [story-date-range-query-calendar-views-result.md](tickets/story-date-range-query-calendar-views-result.md) |
| 5.2 | `story-job-drawer-drag-reschedule.md` | built | [story-job-drawer-drag-reschedule-result.md](tickets/story-job-drawer-drag-reschedule-result.md) |

## Verification & AC Proof

| Requirement / Criterion | Evidence | Status |
| --- | --- | --- |
| E05-REQ-01 (`GET /api/v1/carousels?from=&to=`, top-20 default, `400` invalid range) | `477f116` (`GenerationController.java`, `JobRepository.java`, `GenerationService.java`, `GenerationCalendarRangeTests.java`), `insta-api` `.\gradlew.bat test` (`BUILD SUCCESSFUL`), `docs/specs/automation_spec.md` synced | Verified |
| E05-REQ-02 (additive `createdAt` field) | `GenerationController.java:204,224`, `instaApi.ts:520-522`, `calendarQueue.test.ts`, `docs/specs/automation_spec.md` synced | Verified |
| E05-REQ-03 (status filters with derived `Scheduled`, no `JobStatus` change) | `queueHelpers.ts:357-436`, `calendarQueue.test.ts`, `JobStatus.java` untouched | Verified |
| E05-REQ-04 (`Month`, `Week`, `Timeline`, `List` views & range pagination) | `QueuePage.tsx` (`monthGridRange`, `weekRange`, `monthRange`, `resolvedDeepLinkRef`), `QueueCalendarViews.tsx`, `queue.css` (`@media (max-width: 640px)`), `calendarQueue.test.ts`; live Playwright check (2026-12-26) on `/#/queue`: `GET /api/v1/carousels?from=2026-11-30&to=2027-01-04 => 200`, `390×844` single-column `Week` view (`overflow: false`), `?jobId=59e110dc-643d-4fb4-99b6-a0ff4db1ad30` deep-link highlighted `gohugoio/hugo` | Verified (unit/build + live browser) |
| E05-REQ-05 (skeleton loading, empty-range, offline error banner) | `QueuePage.tsx:868-927`, `QueueCalendarViews.tsx:41-99` | Verified (code audit/build); live offline check `NOT VERIFIED` |
| E05-REQ-06 (slide-over detail drawer) | `QueueJobDrawer.tsx:182-500`; Ruling recorded on `PUBLISH_FAILED`-only `Retry Publish`; live Playwright check (2026-12-26) opened/closed drawer for `5 Java 21 Virtual Threads Tips` (`Raw: COMPLETED`, `LIVE`, `QA 100 · Pass`, presets, `Reopen in Studio`, 0 console errors) | Verified (unit/build + live browser) |
| E05-REQ-07 / OKR-3 (drag-and-drop & drawer rescheduling via `approveJob`, rollback on error) | `QueueCalendarViews.tsx` (`CAROUSEL_JOB_DRAG_MIME`), `QueuePage.tsx` (`monthGridRange`, `executeRescheduleWithRollback`), `calendarQueue.test.ts`; live Playwright check (2026-12-26, `DRY RUN MODE`) verified external `text/plain` `dragover` rejected (`preventedDefault: false`), internal `application/x-carousel-job-id` drop onto trailing outside-month cell `2027-01-02` opened drawer pre-filled with `2027-01-02T09:00`, and `Approve & Schedule` sent `POST /api/v1/carousels/b8a9ffe1-00c5-436d-8fdf-9fb7be464dfe/approve => 200` with refetch keeping job visible as derived `Scheduled*` (`1`) in `2027-01-02` cell | Verified (unit/build + live dry-run e2e) |
| INV-1..INV-5 & Done when | Default top-20 preserved (`INV-1`), no export changes (`INV-2`), reuses existing APIs (`INV-3`), no secrets/auth (`INV-4`), non-destructive errors (`INV-5`); `.\gradlew.bat test`, `node --test`, `tsc --noEmit`, `oxlint`, `vite build` exit `0` | Verified |

## Fixes Applied on `feat/epic-5-content-calendar-views`

1. Added `getMonthGridRange` (`carousel-maker-ui/src/utils/queueHelpers.ts`) and scoped `MONTH` view queries in `QueuePage.tsx` to cover leading/trailing outside-month grid cells so dropped/rescheduled jobs stay visible after refetch.
2. Reused `fetchCarouselJobById` with `resolveJobCalendarAnchor` and `resolvedDeepLinkRef` in `QueuePage.tsx` so `/queue?jobId=<uuid>` jumps to off-month jobs once without overriding manual pagination or looping on 404/network errors.
3. Guarded HTML5 drag-and-drop in `QueueCalendarViews.tsx` with `application/x-carousel-job-id` plus `draggedJobId` state so external `text/plain` drags do not highlight drop targets.
4. Added `@media (max-width: 640px)` rule after `@media (max-width: 1060px)` in `queue.css` collapsing `.cal-week-grid` to a single-column stack matching `carousel-maker-ui/DESIGN.md`.
5. Synced `docs/specs/automation_spec.md` lines 72 & 75 with implemented `GET /api/v1/carousels` and `GET /api/v1/carousels/{jobId}` contracts.
6. Removed `staleTime: 5 * 60 * 1000` (set `staleTime: 0`, `gcTime: 0`) on the `carousel-job-deeplink` query in `QueuePage.tsx` after medium review caught stale month jumps on revisited deep-links.

## Review

- **Requested / actual level:** `medium` (independent two-pass read-only reviewer over diff since `3a5daea` plus callers and `docs/specs/automation_spec.md`).
- **Confirmed defects fixed:** 1 (`carousel-job-deeplink` 5-minute `staleTime` caching pre-reschedule month in `QueuePage.tsx`).
- **Verification after fix:** `carousel-maker-ui` `node --test tests/calendarQueue.test.ts` (14/14 pass), `npx tsc --noEmit` (exit 0), `npm run lint` (0 warnings / 0 errors), `npm run build` (577ms, exit 0). Full `node --test tests/*.test.ts` passed `149/149` prior to concurrent Epic 6 edits. `insta-api` `.\gradlew.bat test` passed (`BUILD SUCCESSFUL`, 8 up-to-date).
- **Unverified:** Offline error banner simulation. Live Playwright checks on 2026-12-26 (with `INSTAGRAM_DRY_RUN=true`) verified `Month`/`Week` (`390×844` single-column stack), `?jobId=` deep-link, slide-over drawer, external `text/plain` drag rejection, internal `application/x-carousel-job-id` drop onto trailing outside-month cell `2027-01-02`, and `Approve & Schedule` (`POST /approve => 200`, `Scheduled*` updated to `1`, job retained in visible `2027-01-02` cell after refetch) with zero console warnings/errors.

## Rulings

- **Ruling (`Retry` on `FAILED` vs `PUBLISH_FAILED`):** Story 5.2 mentions `Retry` on `FAILED` / `PUBLISH_FAILED`, whereas `GenerationService.retryJob` explicitly supports only `PUBLISH_FAILED` (`409 Conflict` for `FAILED`) and Epic 5 forbids changing publishing/retry backend semantics (`INV-3`). Keep `QueueJobDrawer.tsx` rendering `Retry Publish` strictly on `PUBLISH_FAILED`.
- **Ruling (`parseRangeBound` timezone offset):** `GenerationController.parseRangeBound` calls `OffsetDateTime.parse(trimmed).toLocalDateTime()`, matching existing `GenerationService.parseTargetDate`. Leave unchanged for consistency.
- **Ruling (Concurrent Epic 6 working tree):** Do not switch branches in the shared working tree or commit/revert any Epic 6 files; commit Epic 5 cleanly on `feat/epic-5-content-calendar-views` via an isolated temporary worktree.

## Follow-ups (Separate, Not Fixed Here)

- `queue.css` contains a pre-existing `.cal-week-grid` rule inside `@media (max-width: 768px)` that is overridden by `@media (max-width: 1060px)` between 641px and 768px; the new `@media (max-width: 640px)` rule after `1060px` covers narrow/390px viewports.
- `QueueJobDrawer.tsx` has `Escape` close but no focus trap or trigger-focus restoration; `queue.css` uses hex literals matching `DESIGN.md` tokens rather than CSS variables.
- `GenerationController.parseRangeBound` and `GenerationService.parseTargetDate` strip timezone offsets via `.toLocalDateTime()` rather than converting to server zone.
