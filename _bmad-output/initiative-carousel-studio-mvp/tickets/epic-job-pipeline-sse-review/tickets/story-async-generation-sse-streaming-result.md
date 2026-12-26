---
title: "Async POST /api/v1/carousels trigger and live SSE status streaming in /queue"
ticket: "1"
status: built
interactive: true
review: "medium"
baseline_revision: "059562f"
---

# Async POST /api/v1/carousels trigger and live SSE status streaming in /queue — Result

## Verification & AC Proof

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E04-REQ-01 | `carousel-maker-ui/src/services/instaApi.ts` (`submitCarouselJob` enforcing HTTP `202 Accepted`), `carousel-maker-ui/src/pages/QueuePage.tsx` (**New Generation Job** form + `isSubmittingJobRef`) | `node --test` (`jobPipelineSse.test.ts`); live Chrome CDP (`BLANK_VALIDATION_OK`) | Validates blank `topic`/`pillar`/`tone` before fetch, POSTs JSON matching `GenerationRequest.java`, rejects non-`202` with `INVALID_RESPONSE`, prepends `PENDING` job into queue cache, and clears errors on field edit without affecting existing rows. |
| E04-REQ-02 | `carousel-maker-ui/src/services/instaApi.ts` (`parseJobStatusEvent`, `subscribeToJobEvents`), `carousel-maker-ui/src/hooks/useJobEvents.ts`, `QueuePage.tsx` | `node --test`; live Chrome CDP (`SSE_LIVE_TRANSITION_OK`) | Parses named `'status'` SSE frames (ignoring malformed or mismatched `jobId` frames), updates badge + live progress message + React Query cache immediately (`GENERATING` → `COMPLETED`), including `errorMessage` on `FAILED`/`PUBLISH_FAILED`. |
| E04-REQ-03 | `instaApi.ts` (`try/catch` around `EventSource` factory, idempotent cleanup), `useJobEvents.ts` (`fallbackControllersRef`, `fallbackIdsRef` pruning & unmount abort), `QueuePage.tsx` (`isInFlight && fallbackError`) | `node --test`; live Chrome CDP (`SSE_FALLBACK_HYDRATE_OK`) | Closes `EventSource` cleanly on terminal/approved statuses, unmount, and errors; aborts stale fallback `GET /api/v1/carousels/{jobId}` fetches on retry/unmount/transition; updates fallback text accurately (`refreshing…` → `refreshed.`) and clears banners once terminal. |
| E04-REQ-07 | `carousel-maker-ui/src/pages/QueuePage.tsx`, `carousel-maker-ui/src/utils/queueHelpers.ts` | `node --test` (`queueHelpers.test.ts`, `instaApi.test.ts`) | All existing `approve`, `schedule`, `publish-now`, `retry`, dry-run badges, and routes (`/`, `/auto`, `/queue`) remain intact (`INV-1`, `INV-3`). |
| E04-REQ-08 | `carousel-maker-ui/src/pages/QueuePage.tsx`, `carousel-maker-ui/src/styles/queue.css` | Live Chrome CDP (`EMPTY_STATE_OK`, `CONSOLE_ERRORS []`) | Renders loading shimmer cards (`prefers-reduced-motion` aware), empty-queue starter pointing to **New Generation Job**, and non-destructive offline banner with **Retry Load**. |

## Verification Commands

- `node --test` (in `carousel-maker-ui`): exited `0` (`125 pass, 0 fail, 33 suites`)
- `tsc --noEmit` (in `carousel-maker-ui`): exited `0`
- `npm run lint` (`oxlint`, in `carousel-maker-ui`): exited `0` (`0 warnings and 0 errors`, 52 files)
- `npm run build` (`vite build`, in `carousel-maker-ui`): exited `0` (`1.25s`)
- Live headless Chrome CDP (`verify_queue_sse_4_1_cdp.mjs` against `vite preview`): exited `0`, `LIVE_CDP_4_1=PASS`, `0` console errors, `0` page errors

## Review

- **Level:** `medium` (fresh read-only `research` subagent; session model fallback — no custom `review_model` configured).
- **Verdict:** `PASS WITH FINDINGS` (`0` `[HIGH]`, `4` `[MEDIUM]`, `4` `[LOW]`). All 8 confirmed findings fixed in one pass and re-verified:
  1. `[MEDIUM]` Pruned `fallbackIdsRef` and `fallbackErrors` when jobs leave in-flight via refetch, and gated fallback banner rendering on `isInFlight && fallbackError`.
  2. `[MEDIUM]` Added `fallbackControllersRef` (`AbortController`) to abort stale `fetchCarouselJobById` calls on retry/transition/unmount, cleared `fallbackIdsRef` on unmount, and fixed premature `'refreshed via HTTP.'` wording (`'refreshing via HTTP…'` → `'refreshed via HTTP.'`).
  3. `[MEDIUM]` Wrapped `EventSource` `factory(url)` in `try/catch` and dropped mismatched `parsed.jobId !== expectedJobId` SSE frames in `subscribeToJobEvents`.
  4. `[MEDIUM]` Added synchronous `isSubmittingJobRef` double-submit guard in `handleSubmitNewJob`.
  5. `[LOW]` Validated HTTP `202 Accepted` status code in `submitCarouselJob`.
  6. `[LOW]` Widened the `Target Date` column (`minmax(195px, 1.3fr)`) and adjusted the breakpoint to `1200px` in `queue.css` so `datetime-local` never clips.
  7. `[LOW]` Updated `errorMessage` on both `FAILED` and `PUBLISH_FAILED` inside `handleStatusEvent`.
  8. `[LOW]` Cleared `submitError` on `targetDate` and `templateName` edits.
  9. Added unit tests for synchronous `EventSource` constructor throws, mismatched `jobId` frames, and non-`202` `submitCarouselJob` rejection.
- **Deferred:** QA score/notes, safe `pdfUrl` link inspection, and shared `reopenJobInStudio` belong to **Story `4.2`**.
