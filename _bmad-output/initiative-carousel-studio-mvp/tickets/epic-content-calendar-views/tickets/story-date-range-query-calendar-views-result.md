---
title: "Date-range GET /api/v1/carousels query, status filters, and calendar views"
ticket: "1"
status: built
interactive: false
review: "medium"
baseline_revision: "3a5daeaf6d7e0aa2db5a8ad22942e8636fa79034"
existing_implementation_commit: "477f1169d1b09cb6ac1b22eeff26fbdc0b34c23c"
---

# Date-range GET /api/v1/carousels query, status filters, and calendar views — Result

## Verification & AC Proof

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E05-REQ-01 | `insta-api/src/main/java/com/instaworkflow/api/controller/GenerationController.java:46-105`, `JobRepository.java:33-53`, `GenerationService.java:118-124` (from `477f116`); `docs/specs/automation_spec.md:72` synced | `insta-api` `.\gradlew.bat test` (`GenerationCalendarRangeTests.java:92-205`) | Preserves top-20 default when `from`/`to` omitted; filters `[from, to)` on `scheduledAt` or unscheduled `createdAt` when ranged; returns HTTP `400` on single/invalid/equal/inverted bounds. Note: `parseRangeBound` strips offsets via `OffsetDateTime.parse(...).toLocalDateTime()`, matching existing `GenerationService.parseTargetDate`. |
| E05-REQ-02 | `GenerationController.java:204,224`, `carousel-maker-ui/src/services/instaApi.ts:520-522`, `queueHelpers.ts:32`, `docs/specs/automation_spec.md:75` | `node --test tests/calendarQueue.test.ts` (`fetchCarouselJobs` suite); `insta-api` `.\gradlew.bat test` | Additive `createdAt` returned on `CarouselResponse` and parsed when present while keeping legacy payloads valid (`INV-1`). |
| E05-REQ-03 | `carousel-maker-ui/src/pages/QueuePage.tsx`, `queueHelpers.ts:357-436` (`isDerivedScheduled`, `matchesQueueFilter`, `computeQueueFilterCounts`) | `node --test tests/calendarQueue.test.ts` (`Story 5.1 — derived Scheduled & status filters`) | Summary counters and filter pills for `All`, `Awaiting`, `Approved`, derived `Scheduled` (`APPROVED` + non-empty `scheduledAt`), `Published`, and `Failed` (`FAILED` / `PUBLISH_FAILED`). `JobStatus.java` untouched (9 original values). |
| E05-REQ-04 | `QueuePage.tsx` (`monthGridRange` for `month`, `weekRange` for `week`, `monthRange` for `timeline`/`list`, `resolvedDeepLinkRef` + `fetchCarouselJobById` deep-link anchor), `QueueCalendarViews.tsx`, `queueHelpers.ts` (`getMonthGridRange`, `resolveJobCalendarAnchor`), `queue.css` (`@media (max-width: 640px)` 1-col week stack) | `node --test tests/calendarQueue.test.ts` (14/14 pass); `tsc --noEmit` (exit 0); `npm run lint` (0 errors); `npm run build` (pass) | Mon–Sun `Month`, `Week`, `Timeline`, and `List` views with `Prev`/`Next`/`Today` pagination; visible month-grid leading/trailing cells included in fetch; `/queue?jobId=` jumps to off-month job anchor once without stale 5-min cache. Live browser visual layout NOT VERIFIED. |
| E05-REQ-05 | `QueuePage.tsx:868-927`, `QueueCalendarViews.tsx:41-99` (`QueueCalendarSkeleton`, `queue-empty-state`, `queue-load-error`) | Code audit (`477f116`) + `npm run build` | Skeleton placeholders during load, empty-range state with `Reset Filters` / `Jump to Today`, and non-destructive offline inline error banner with `Retry Load` (`INV-5`). Live browser offline simulation NOT VERIFIED. |

## Verification Commands

- `insta-api`: `.\gradlew.bat test` — `BUILD SUCCESSFUL` (`8 actionable tasks: 8 up-to-date`; Java files unchanged since `477f116`)
- `carousel-maker-ui`: `node --test tests/*.test.ts` — exit `0` (`149/149` passed, `39` suites) prior to concurrent Epic 6 edits; `node --test tests/calendarQueue.test.ts` — exit `0` (`14/14` passed, `4` suites) after final review fix
- `carousel-maker-ui`: `npx tsc --noEmit` — exit `0`
- `carousel-maker-ui`: `npm run lint` (`oxlint`) — exit `0` (`0 warnings and 0 errors`)
- `carousel-maker-ui`: `npm run build` (`vite build`) — exit `0` (`577ms`)

## Review

Medium two-pass independent review completed over the Epic 5 diff since `3a5daea`. Found one confirmed defect (5-minute `staleTime` on `['carousel-job-deeplink', highlightedJobIdFromUrl]` could jump revisited deep-links to a pre-reschedule month); fixed by setting `staleTime: 0` and `gcTime: 0` in `QueuePage.tsx` and re-verified (`14/14` `calendarQueue.test.ts`, `tsc`, `oxlint`, `vite build` exit `0`). Live browser visual/drag checks recorded as `NOT VERIFIED`.
