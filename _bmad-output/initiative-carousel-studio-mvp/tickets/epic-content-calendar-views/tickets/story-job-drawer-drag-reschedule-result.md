---
title: "Slide-over job drawer and drag-and-drop rescheduling via approveJob"
ticket: "2"
status: built
interactive: false
review: "medium"
baseline_revision: "3a5daeaf6d7e0aa2db5a8ad22942e8636fa79034"
existing_implementation_commit: "477f1169d1b09cb6ac1b22eeff26fbdc0b34c23c"
---

# Slide-over job drawer and drag-and-drop rescheduling via approveJob — Result

## Verification & AC Proof

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E05-REQ-06 | `carousel-maker-ui/src/components/QueueJobDrawer.tsx:182-500` (from `477f116`) | Code audit (`477f116`) + `npx tsc --noEmit` + `npm run build` | Displays raw `JobStatus`, derived `Scheduled*` badge and rule note, `qaScore`/`qaNotes`, inline error details, quick preset chips, `datetime-local` input, `Retry Publish` (on `PUBLISH_FAILED` only — see Ruling below), and `Reopen in Studio`. Live browser drawer check NOT VERIFIED. |
| E05-REQ-07 | `QueueCalendarViews.tsx` (`CAROUSEL_JOB_DRAG_MIME = 'application/x-carousel-job-id'` + `draggedJobId` guard), `QueuePage.tsx` (`monthGridRange` fetch so outside-month drops remain visible after refetch, `executeRescheduleWithRollback`), `queueHelpers.ts:637-697`, `instaApi.ts:770-797` | `node --test tests/calendarQueue.test.ts` (`Story 5.2 — reschedule helpers, presets & rollback safety`, 4/4 pass); `tsc --noEmit` (exit 0); `npm run lint` (0 errors); `npm run build` (pass) | Dragging an event pill onto a day opens the drawer pre-filled with the dropped date and existing time (`09:00` default); external plain-text drags no longer highlight drop targets; saving calls `POST /api/v1/carousels/{jobId}/approve` and refreshes the active visible range; failed saves keep the job in its prior slot and surface an inline error (`INV-3`, `INV-5`). Live browser HTML5 DnD check NOT VERIFIED. |

## Rulings

- **`Retry` on `FAILED` vs `PUBLISH_FAILED`:** Story 5.2 lists `Retry` on `FAILED` / `PUBLISH_FAILED`, whereas `GenerationService.retryJob()` returns `409 Conflict` for any status other than `PUBLISH_FAILED`. Keeping `Retry Publish` strictly on `PUBLISH_FAILED` preserves backend contract and `INV-3`.

## Verification Commands

- `carousel-maker-ui`: `node --test tests/*.test.ts` — exit `0` (`149/149` passed, `39` suites) prior to concurrent Epic 6 edits; `node --test tests/calendarQueue.test.ts` — exit `0` (`14/14` passed, `4` suites) after final review fix
- `carousel-maker-ui`: `npx tsc --noEmit` — exit `0`
- `carousel-maker-ui`: `npm run lint` (`oxlint`) — exit `0` (`0 warnings and 0 errors`)
- `carousel-maker-ui`: `npm run build` (`vite build`) — exit `0` (`577ms`)
- `insta-api`: `.\gradlew.bat test` — `BUILD SUCCESSFUL` (`8 up-to-date`; `approveJob` semantics untouched)

## Review

Medium two-pass independent review completed over the Epic 5 diff since `3a5daea`. Verified custom MIME guard, outside-month grid refetch alignment, and `approveJob` rollback safety. Confirmed one deep-link cache defect in `QueuePage.tsx` (fixed with `staleTime: 0`, `gcTime: 0`). Live browser HTML5 drag-and-drop and visual responsive checks recorded as `NOT VERIFIED`.
