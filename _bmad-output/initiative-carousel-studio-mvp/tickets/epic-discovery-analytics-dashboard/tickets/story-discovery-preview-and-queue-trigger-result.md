---
type: story-result
parent: "epic-discovery-analytics-dashboard"
ticket: "story-discovery-preview-and-queue-trigger"
status: built
interactive: false
review: none
baseline_revision: "3c528ebdf517133a8a9d651c2cb29d54576699c3"
branch: "feat/epic-6-discovery-analytics-dashboard"
commit: "1aaf18cab99e2a3869bbcbccc3d2fb63f574ddc2"
---

# Story 6.2 Result — Discovery preview endpoint, candidates UI, and `/queue` trigger handoff

## Summary

Implemented Story 6.2 end-to-end across `insta-api`, `carousel-maker-ui`, and `docs/specs/automation_spec.md`:
- Enabled wildcard CORS (`@CrossOrigin(origins = "*")`) on `DiscoveryController`, matching `GenerationController` and `AnalyticsController`.
- Left `GitHubMetadataService.searchTrendingRepos(...)` silent `List.of()` fallback **unchanged** for `POST /api/v1/discovery/trigger` and scheduled discovery (`INV-1`). Added a dedicated failing lookup `searchTrendingReposOrThrow(String language, int minStars, int limit)` with typed `DiscoveryDisabledException` and `DiscoverySearchException`, using existing 3s connect / 5s read timeouts and server-side `app.github.token` (`INV-4`). Error messages never echo upstream response bodies, headers, or `GITHUB_TOKEN`.
- Added `GitHubDiscoveryService.DiscoveryCandidate(fullName, sourceUrl, language, alreadyCovered)` and `previewCandidates(pillar, tone, limit)` (package-private `mapPillarToLanguage`, keeping `rust -> Rust`, `ai|python -> Python`, `java -> Java`, else `Go`; blank/null `pillar` falls back to `"Go Bites"` -> `Go`; `alreadyCovered` via `jobRepository.existsByTopicIgnoreCase(fullName)`; never filters out covered repos; zero `Job` rows created; zero `submitGenerationAsync` calls; zero per-repo GitHub API calls).
- Added `GET /api/v1/discovery/preview` on `DiscoveryController` with optional `pillar` (default `"Go Bites"`), `tone` (default `"educational"`), `limit` (default `5`), rejecting `limit < 1 || limit > 10` with `400 Bad Request` `{"error": "'limit' must be between 1 and 10."}`, mapping disabled config to `503 Service Unavailable` `{"error": "GitHub discovery is disabled."}`, and mapping upstream HTTP/429/403/timeout/network/malformed-JSON/missing-`items` failures to `502 Bad Gateway` `{"error": "GitHub discovery search failed: ..."}`.
- Extended `carousel-maker-ui/src/services/instaApi.ts` with `DiscoveryCandidate`, strict validators, client-side `limit` validation (`1..10`), `fetchDiscoveryPreview`, and `triggerDiscovery` (`202` check + `validateCarouselJobList`).
- Added pure discovery helpers to `carousel-maker-ui/src/utils/insightsHelpers.ts` and mounted the GitHub Discovery Radar workbench inside the Story 6.1 `data-slot="discovery-radar"` slot on `InsightsPage.tsx` (styled in `src/styles/insights.css` with `DESIGN.md` tokens). Verified `AutoGeneratorPage.tsx` already accepts `{ repoUrl, pillar, tone }` non-destructively via `location.state`, so zero changes were needed there.
- Synced `docs/specs/automation_spec.md` for CORS on `AnalyticsController`/`DiscoveryController`, `avgEngagementByTone`, and `GET /api/v1/discovery/preview` while leaving the 2 pre-existing dirty Epic 5 lines unstaged and untouched.

## Changed Files (committed in `1aaf18cab99e2a3869bbcbccc3d2fb63f574ddc2`)

### Backend (`insta-api/`)
- `insta-api/src/main/java/com/instaworkflow/api/controller/DiscoveryController.java` — Added `@CrossOrigin(origins = "*")` and `GET /api/v1/discovery/preview` with `400`/`502`/`503` error envelope mapping; kept `POST /api/v1/discovery/trigger` unchanged.
- `insta-api/src/main/java/com/instaworkflow/api/service/GitHubDiscoveryService.java` — Added `DiscoveryCandidate` record and `previewCandidates(pillar, tone, limit)`; changed `mapPillarToLanguage` to package-private with identical mapping.
- `insta-api/src/main/java/com/instaworkflow/api/service/GitHubMetadataService.java` — Added `DiscoveryDisabledException`, `DiscoverySearchException`, `isTimeoutCause`, and `searchTrendingReposOrThrow(language, minStars, limit)`. Left `searchTrendingRepos(...)` silent `List.of()` fallback untouched.
- `insta-api/src/test/java/com/instaworkflow/api/DiscoveryPreviewTests.java` — New 11-test suite using `WebApplicationContext` MockMvc for `OPTIONS` CORS and an in-process `HttpServer` + real `GitHubMetadataService` + real H2 `JobRepository` + mocked `GenerationService` for `200`, blank pillar default, `400`, `503`, `502` (429, timeout, malformed JSON, missing `items`), `200 []`, trigger `202 []` regression, and `GITHUB_TOKEN` non-leakage.

### Frontend (`carousel-maker-ui/`)
- `carousel-maker-ui/src/services/instaApi.ts` — Added `DEFAULT_DISCOVERY_LIMIT`, `MIN_DISCOVERY_LIMIT`, `MAX_DISCOVERY_LIMIT`, `DiscoveryCandidate`, `DiscoveryQueryParams`, `validateDiscoveryLimit`, `validateDiscoveryCandidate`, `validateDiscoveryCandidateList`, `buildDiscoveryPreviewUrl`, `fetchDiscoveryPreview`, and `triggerDiscovery`.
- `carousel-maker-ui/src/utils/insightsHelpers.ts` — Added `DISCOVERY_QUICK_LANGS`, `DISCOVERY_PILLAR_SUGGESTIONS`, `DISCOVERY_TONE_OPTIONS`, `mapPillarToDiscoveryLanguage`, `formatDiscoveryLangCode`, `summarizeDiscoveryCoverage`, `buildCandidateAutoHandoff`, `isSafeExternalHttpUrl`, and `parseDiscoveryLimitInput`.
- `carousel-maker-ui/src/pages/InsightsPage.tsx` — Mounted GitHub Discovery Radar workbench inside `data-slot="discovery-radar"`; wired quick language pills, pillar/tone breakdown row clicks to sync discovery inputs, datalist/select/number controls, endpoint display bar, coverage meter, candidate cards (`fullName`, safe external `sourceUrl`, `language`, `alreadyCovered` badge, non-destructive `Open in /auto →`), `202` batch trigger success banner with queued count/topic chips and direct `View in /queue →` link, distinct `200 []` empty state, and `INV-5` inline error banner with `Retry`.
- `carousel-maker-ui/src/styles/insights.css` — Added Discovery Radar styles using `DESIGN.md` Go-AI Tech Neon tokens, scanline animation (with `prefers-reduced-motion` guard), responsive breakpoints (`<=1120px`, `<=740px`), and `>=44px` mobile touch targets.
- `carousel-maker-ui/tests/discovery.test.ts` — New 8-test `node --test` suite covering candidate list validation, `limit` bounds validation, `400`/`502`/`503` error envelope extraction, `triggerDiscovery` `202` validation (including `[]`), language mapping, coverage counts, safe URL check, limit parsing, and non-destructive candidate `/auto` handoff.

### Documentation
- `docs/specs/automation_spec.md` — Staged and committed ONLY the 2 Story 6.2 hunks (CORS on `AnalyticsController`/`DiscoveryController`, `GET /api/v1/discovery/preview` contract, `POST /api/v1/discovery/trigger` fallback note, and `avgEngagementByTone` on `GET /api/v1/analytics/summary`). Pre-existing Epic 5 `?from=&to=` and `createdAt` edits remain unstaged in the working tree.

## Acceptance Criteria & Invariant Proof Table

| ID | Criterion | Evidence / Implementation | Verification Result |
| --- | --- | --- | --- |
| E06-REQ-01 | `DiscoveryController` allows `Access-Control-Allow-Origin: *` | `@CrossOrigin(origins = "*")` on `DiscoveryController` | PASS — `DiscoveryPreviewTests.optionsPreflightOnPreviewAllowsWildcardCors` (`OPTIONS` with `Origin: http://localhost:3000` returns `200` + `Access-Control-Allow-Origin: *`) |
| E06-REQ-03 | `GET /api/v1/discovery/preview` returns bare `{ fullName, sourceUrl, language, alreadyCovered }` array without creating jobs or calling per-repo APIs; blank `pillar` defaults to `"Go Bites"` -> `"Go"` | `DiscoveryController.previewDiscovery`, `GitHubDiscoveryService.previewCandidates`, `GitHubMetadataService.searchTrendingReposOrThrow` | PASS — `DiscoveryPreviewTests.previewReturnsBareArrayMarksAlreadyCoveredAndCreatesNoJobs` and `blankPillarDefaultsToGoBitesAndGoLanguage` (`jobRepository.count()` unchanged, `verifyNoInteractions(mockGenerationService)`) |
| E06-REQ-03 | `limit < 1` or `limit > 10` returns `400` with `{"error": "'limit' must be between 1 and 10."}` | `DiscoveryController.previewDiscovery` explicit bounds check | PASS — `DiscoveryPreviewTests.invalidLimitReturnsBadRequestWithoutSilentlyClamping` (`0` and `11`, zero upstream GitHub calls) |
| E06-REQ-03 | `app.github.grounding-enabled=false` -> `503`; GitHub 429/timeout/malformed JSON/missing `items` -> `502`; `items: []` -> `200 []` | `DiscoveryDisabledException` -> `503`; `DiscoverySearchException` -> `502`; empty list -> `200 []` | PASS — 6 dedicated tests in `DiscoveryPreviewTests` against local `HttpServer` |
| E06-REQ-03 (regression) / INV-1 | `POST /api/v1/discovery/trigger` keeps silent `List.of()` fallback (`202 []`) | `searchTrendingRepos(...)` left untouched | PASS — `DiscoveryPreviewTests.triggerEndpointPreservesSilentFallbackOnGitHubFailure` |
| E06-REQ-06 | `/insights` discovery preview UI with quick pills, controls, coverage meter, candidate cards, `alreadyCovered` badges, and non-destructive `/auto` handoff | `InsightsPage.tsx`, `insightsHelpers.ts`, `instaApi.ts` | PASS — `tests/discovery.test.ts`, `tsc --noEmit`, `oxlint`, `vite build` |
| E06-REQ-07 | Async `POST /api/v1/discovery/trigger` (`202`), queued job count/topic chips, and direct `/queue` link | `triggerDiscovery` + `InsightsPage.tsx` `.insights-success-banner` with `<Link to="/queue">` | PASS — `tests/discovery.test.ts` (`triggerDiscovery` `202` + `[]` + non-202 rejection), `tsc`, `oxlint`, `vite build` |
| E06-REQ-08 / INV-5 | Distinct `200 []` empty state vs inline error banner with `Retry` preserving local drafts and Brand Kits | `InsightsPage.tsx` `.insights-discovery-zero` vs `.insights-error-banner` (`role="alert"`) | PASS — `tests/discovery.test.ts` (`400`/`502`/`503` extraction) + code review |
| INV-4 | `GITHUB_TOKEN` stays server-side; zero secrets or auth prompts in UI/responses | Safe error formatting in `GitHubMetadataService.searchTrendingReposOrThrow`; `Select-String` scan on UI files | PASS — `DiscoveryPreviewTests` asserts token absent from every response (even when upstream echoes it); UI scan returned 0 matches |

## Verification Outputs

### Backend (`insta-api/`)
- Command: `.\gradlew.bat test`
  - Sandboxed first attempt: exit `1` — `FileNotFoundException: C:\Users\nitin\scoop\apps\gradle\current\.gradle\wrapper\dists\gradle-9.3.1-bin\...\gradle-9.3.1-bin.zip.lck (Access is denied)`.
  - Unsandboxed run: **`GRADLE_EXIT=0`**, `BUILD SUCCESSFUL in 1m 15s`.
  - JUnit suite totals (`insta-api/build/test-results/test/TEST-*.xml`):
    - `AnalyticsSummaryTests`: 3 tests, 0 failures, 0 errors, 0 skipped
    - `DiscoveryPreviewTests`: 11 tests, 0 failures, 0 errors, 0 skipped
    - `GenerationCalendarRangeTests`: 4 tests, 0 failures, 0 errors, 0 skipped
    - `GenerationPublishEndpointsTests`: 9 tests, 0 failures, 0 errors, 0 skipped
    - `GenerationUploadEndpointTests`: 12 tests, 0 failures, 0 errors, 0 skipped
    - `InstaApiApplicationTests`: 1 test, 0 failures, 0 errors, 0 skipped
    - `InstagramPublisherServiceTests`: 19 tests, 0 failures, 0 errors, 0 skipped
    - `PipelineFeatureTests`: 7 tests, 0 failures, 0 errors, 0 skipped
    - `PublishingAndUploadBoundaryE2eTests`: 5 tests, 0 failures, 0 errors, 0 skipped
    - **Total: 71 tests, 0 failures, 0 errors, 0 skipped**

### Frontend (`carousel-maker-ui/`)
- `node --test tests/*.test.ts` — **`TEST_EXIT=0`** (165 tests, 46 suites, 165 pass, 0 fail, 792.75ms)
- `npx tsc --noEmit` — **`TSC_EXIT=0`**
- `npm run lint` (`oxlint`) — **`LINT_EXIT=0`** (`Found 0 warnings and 0 errors. Finished in 92ms on 61 files with 91 rules using 14 threads.`)
- `npm run build` (`vite build`) — **`BUILD_EXIT=0`** (`✓ 424 modules transformed`, built in `822ms`; `dist/assets/index-7KX81e5I.js 668.09 kB`)

### Secret / Auth Scan (`INV-4`)
- `Select-String` across `InsightsPage.tsx`, `insightsHelpers.ts`, `insights.css` for `GITHUB_TOKEN|ACCESS_TOKEN|API_KEY|API_SECRET|CLOUDINARY|GEMINI|Bearer|Authorization|password|login|sign in`: **0 matches**.

## Concerns & Incidental Findings

1. **Pre-existing dirty Epic 5 and BMAD tracking files left untouched:** `carousel-maker-ui/src/components/QueueCalendarViews.tsx`, `carousel-maker-ui/src/pages/QueuePage.tsx`, `carousel-maker-ui/src/styles/queue.css`, `carousel-maker-ui/src/utils/queueHelpers.ts`, `carousel-maker-ui/tests/calendarQueue.test.ts`, the 2 Epic 5 lines in `docs/specs/automation_spec.md` (`?from=&to=` and `createdAt`), 3 Epic 5 result files, 2 Epic 6 tracking/result files, and `_bmad-output/initiative-carousel-studio-mvp/.memlog.md` + `initiative-carousel-studio-mvp.md` were NOT modified or staged.
2. **Untracked result file:** This result markdown file records the exact code commit SHA `1aaf18cab99e2a3869bbcbccc3d2fb63f574ddc2` and sits outside that commit.
3. **Browser smoke check not executed in headless subagent:** Manual live browser click-through against a running `insta-api` instance was not run in this environment; backend integration tests (including real local HTTP + timeout simulation) and frontend unit/type/lint/build checks all passed cleanly.
4. **Breakdown row click behavior change (intentional per Story 6.2):** Clicking a pillar or tone breakdown row on `/insights` now syncs the discovery pillar/tone input (as requested in Story 6.2), while Hero `Use Recommended` / `Open in /auto` buttons and candidate card `Open in /auto →` buttons provide direct non-destructive navigation to `/auto`.
5. **Pre-existing `vite build` chunk size warning:** `dist/assets/index-7KX81e5I.js` exceeds 500 kB (668.09 kB minified / 193.18 kB gzip); unrelated to Story 6.2.
