---
title: "Build publish and schedule queue UI in carousel-maker-ui"
ticket: "3"
status: done
interactive: true
review: "medium"
baseline_revision: "51bc3ab796277939cb0b58dc3a75fb8032fdef73"
---

# Build publish and schedule queue UI in carousel-maker-ui — Result

## Verification & AC Proof

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| REQ-11 | `carousel-maker-ui/src/utils/queueHelpers.ts:44-63,94-113,155-182`, `carousel-maker-ui/src/AppRouter.tsx:7-38`, `carousel-maker-ui/src/pages/QueuePage.tsx:222-391`, `carousel-maker-ui/src/styles/queue.css`, `carousel-maker-ui/nginx.conf`, `carousel-maker-ui/Dockerfile:13` | `tests/queueHelpers.test.ts` (`normalizeHashRoutePath`, `getHttpsThumbnailUrl`, `formatScheduledAt`, `validateCarouselJobList`); headless Chrome CDP (`verify_queue_browser.mjs`) | Passed: `/queue` normalized to `#/queue`, `/#/queue` loaded directly, `http://` thumbnail rejected with `No HTTPS preview`, `https://` rendered `<img>`, status badges, `scheduledAt` (including fractional seconds), `DRY RUN`/`LIVE`, `instagramMediaId`, and `errorMessage` rendered; `nginx.conf` added for Docker SPA fallback. |
| REQ-12 | `carousel-maker-ui/src/services/instaApi.ts:535-566`, `carousel-maker-ui/src/pages/QueuePage.tsx:144-164,415-460` | `tests/queueHelpers.test.ts` (`posts approve requests with optional scheduledAt and blocks invalid schedules before fetch`); headless Chrome CDP | Passed: sent `POST /api/v1/carousels/{id}/approve` with `{"scheduledAt":"2026-12-27T11:45:00"}` (and `{}` when blank), rejected timezone-suffixed invalid timestamps before fetch, updated row to `APPROVED`, and invalidated `['carousel-jobs']`. |
| REQ-13 | `carousel-maker-ui/src/services/instaApi.ts:568-601`, `carousel-maker-ui/src/pages/QueuePage.tsx:52-53,103-142,166-195,462-510`, `carousel-maker-ui/src/utils/queueHelpers.ts:184-215` | `tests/queueHelpers.test.ts` (`classifyPublishOutcome`, `publish-now`, `retry`); headless Chrome CDP | Passed: rapid double-click on **Publish Now** sent 1 POST (`inFlightJobsRef` + `disabled`), HTTP 200 `PUBLISH_FAILED` routed to inline error alert (not green notice), default **Retry** sent `/retry`, and **Reset Container** toggle sent `/retry?resetContainer=true`. |
| REQ-21 | `carousel-maker-ui/src/pages/QueuePage.tsx:130-132,262-276,396-409` | `tests/queueHelpers.test.ts` (HTTP `409`, `NETWORK`); headless Chrome CDP (`409` + HTTP 200 `PUBLISH_FAILED`) | Passed: inline error rendered per job without discarding the 5 loaded rows; empty `.queue-job-list` omitted on initial load failure. |
| INV-4 | `docker-compose.yml`, `insta-api/` | `git diff --stat 51bc3ab796277939cb0b58dc3a75fb8032fdef73` | Passed: zero changes to `insta-api`, `auth-service`, or disabled `renderer`. |
| INV-5 | `carousel-maker-ui/src/App.tsx`, `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx`, `carousel-maker-ui/tests/instaApi.test.ts` | `node --test tests/*.test.ts` (`67/67`), headless Chrome navigation to `/` and `/auto` | Existing routes, `localStorage` keys, `fetchGeneratedCarouselJson`, and PNG/ZIP/PDF exports remain intact with `0` console/page errors. |
| OKR-3 | See REQ-11, REQ-12, REQ-13, REQ-21 rows above | `node --test` (`67/67`), `tsc --noEmit`, `oxlint`, `vite build`, mocked CDP, owner live test (`2026-12-25`) | Verified: `/queue` lists/approves/schedules/publishes/retries with inline errors; owner confirmed Story 3 tested live and looks good (`2026-12-25`). |

## Verification Commands

- `node --test tests/*.test.ts` (in `carousel-maker-ui/`, post-fix): exit `0` — **67 tests, 21 suites, 67 pass, 0 fail, 0 skipped**.
- `.\node_modules\.bin\tsc.cmd --noEmit` (in `carousel-maker-ui/`, post-fix): exit `0`.
- `npm run lint` (in `carousel-maker-ui/`, post-fix): exit `0` — **0 warnings, 0 errors** across 33 files (`oxlint`).
- `npm run build` (in `carousel-maker-ui/`, post-fix): exit `0` — built in `1.71s`.
- Headless Chrome CDP (`verify_queue_browser.mjs` against built `dist/` with mocked `localhost:8081` API, post-fix): exit `0` — **0 console errors, 0 page errors**.
- **Owner-verified live (`2026-12-25`):** User confirmed Story 3 (`/queue`) has been tested and looks good (previously unverified against live `insta-api` + PostgreSQL / Docker `nginx`).

## Review

- **Level:** `medium` (fresh read-only `research` subagent; session model fallback, no custom `review_model` set).
- **Verdict:** 0 Critical/High; **2 Medium** and **2 Low** findings confirmed and fixed in one pass; **1 Low** noted out of scope (0 rejected):
  1. **[Medium]** `publish-now` returning HTTP `200` with `status: PUBLISH_FAILED` rendered a green success notice — added `classifyPublishOutcome` in `queueHelpers.ts` and updated `runJobAction` in `QueuePage.tsx` to route `PUBLISH_FAILED`/`FAILED` to `actionErrors[jobId]` (+ unit tests and headless Chrome check).
  2. **[Medium]** Direct `/queue` path returned `404` under `nginx:1.27-alpine` in `carousel-maker-ui/Dockerfile` — added `carousel-maker-ui/nginx.conf` (`try_files $uri /index.html;`) and copied it in `Dockerfile`.
  3. **[Low]** `LOCAL_DATETIME_RE` rejected fractional seconds from Java `LocalDateTime` — added `DISPLAY_LOCAL_DATETIME_RE` for `formatScheduledAt` and `toDatetimeLocalValue` while keeping `normalizeScheduledAtInput` strict (+ unit tests).
  4. **[Low]** Empty `.queue-job-list` rendered when initial load failed — guarded ternary with `jobList.length > 0 ? (...) : null`.
  5. **[Low — unchanged backend]** Clearing an existing `scheduledAt` on a `COMPLETED` job sends `{}` and `GenerationService.approveJob` retains the prior schedule when `scheduledAt == null`; UI displays the returned server value truthfully.

## Notes

- `Ruling: Added carousel-maker-ui/nginx.conf with try_files $uri /index.html; in Dockerfile - satisfies REQ-11 direct /queue navigation in Docker Compose as well as Vite dev mode - low risk, also fixes pre-existing /auto 404 in nginx.`
- `Ruling: tickets.py mark hit Windows sandbox rename lock ([WinError 5] Access is denied on .tk-* temp file), so status: built was written directly in this result file frontmatter.`
- Environment note: `npm ci` was interrupted by a file lock from a running Vite dev server (`pid 34604`), so `npm install --no-audit --no-fund` was run to restore `carousel-maker-ui/node_modules`; `package-lock.json` is unchanged.
