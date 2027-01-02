---
title: "Auto-generated standalone Threads text posts (Threads Auto-Queue)"
ticket: 2
status: built
interactive: true
review: medium
baseline_revision: "4c6ae902f24b010ee0299d4b366005794b861a40"
---

# Result — Story 2: Auto-generated standalone Threads text posts (Threads Auto-Queue)

## Spec Amendments Completed

- Renumbered Stories 2 and 4 migrations from `V10`/`V11` to `V12__threads_auto_queue.sql` and `V13__threads_insights.sql` across:
  - `_bmad-output/epic-threads-publishing/epic-threads-publishing.md`
  - `_bmad-output/epic-threads-publishing/arch-epic-threads/arch-epic-threads.md` (including section headings)
  - `_bmad-output/epic-threads-publishing/tickets/story-auto-generated-threads-text-posts.md`
  - `_bmad-output/epic-threads-publishing/tickets/story-threads-insights-and-quota-visibility.md`
  - `docs/plan/feature-threads-publishing-1.md`
- Verified Story 1 receipt recorded from commit `7c66ad4` in `_bmad-output/epic-threads-publishing/tickets/story-threads-account-registry-and-media-publishing-result.md` (`status: done`).
- Synced `docs/specs/automation_spec.md` with `V12__threads_auto_queue.sql`.

## Delivered

- **Migration:** `insta-api/src/main/resources/db/migration/V12__threads_auto_queue.sql` (`threads_auto_queue_schedules`, `threads_auto_queue_topics`, `threads_auto_queue_slots`, `slot_label VARCHAR(64)`).
- **Format & pipeline guards:** `MediaFormat.THREADS_TEXT` (`rendererFormat()` throws `IllegalStateException`); rejected on Instagram `/carousels`, `/upload`, `executeJobPipeline`, `InstagramPublisherService`, `VisionQaService`, and `/publish-now`. Added Threads fields (`publishToThreads`, `threadsAccountId`, `threadsStatus`, `threadsText`, `threadsMediaId`, `threadsErrorMessage`) to `GenerationController.CarouselResponse`.
- **Generation:** `ThreadsPostStyle`, `prompts/threads-text-post-prompt.st`, and `ThreadsTextGenerationService` (`1..500` chars, `<= 5` unique URLs, max 1 retry, fence/quote stripping, `GeminiErrorParser` `429` mapping).
- **Auto-Queue & API:** `ThreadsAutoQueueSchedule`, `ThreadsAutoQueueTopic`, `ThreadsAutoQueueSlot`, `ThreadsAutoQueueSlotState`, repositories, DTOs (`dto/threadsautoqueue/*`), `ThreadsAutoQueueService` (no Playwright lock, `REPO_NOTE` GitHub grounding + `GROUNDING_FAILED` guard, backlog topic release on failure, per-`threadsAccountId` non-`FAILED` dedupe, `NO_TOPIC` alerts), `ThreadsAutoQueueController` (`/api/v1/threads-auto-queue/*`), `GenerationControllerAdvice` registration, `AutoQueueScheduler` hook, `ThreadsAccountService` delete guard, `GenerationService.approveJob`/`unapproveJob`/`deleteJob` hooks, and `JobRepository` updates.
- **Tests:** `ThreadsTextGenerationServiceTest`, `ThreadsAutoQueueServiceTest`, and `ThreadsAutoQueueWebAppTests` (`@SpringBootTest` + full `WebApplicationContext` MockMvc covering all 13 endpoints).

## Verification & AC Proof

| ID | Implementation | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| REQ-08 | `MediaFormat.java`, `ThreadsTextGenerationService.java`, `prompts/threads-text-post-prompt.st`, `GenerationService.java` | `.\insta-api\gradlew.bat -p insta-api fastTest --offline` (`ThreadsTextGenerationServiceTest`, `ThreadsAutoQueueWebAppTests`) | PASS — 1 retry on 540→320 chars, `>5` URLs rejected, `429` mapped via `GeminiErrorParser`, `THREADS_TEXT` rejected on `/carousels` and `rendererFormat()`. |
| REQ-09 | `ThreadsAutoQueueService.java`, `GitHubDiscoveryService.java`, `ThreadsAutoQueueTopicRepository.java` | `ThreadsAutoQueueServiceTest.repoNoteUsesGitHubDiscoveryAndDedupeWhileTipFailsLoudlyWithNoTopicAlert` + `unapproveClearsPendingThreadsStatusAndRepoNoteFailsLoudlyWhenGroundingEmptyAndReleasesTopic` | PASS — `REPO_NOTE` uses GitHub discovery + per-`threadsAccountId` non-`FAILED` dedupe; empty `fetchRepoStats` fails `GROUNDING_FAILED` & releases topic; `TIP` skips GitHub, sets `ERROR / NO_TOPIC`, fires webhook. |
| REQ-10 | `ThreadsAutoQueueController.java`, `AutoQueueScheduler.java`, `GenerationControllerAdvice.java`, `JobRepository.java`, `GenerationService.java` | `ThreadsAutoQueueServiceTest` + `ThreadsAutoQueueWebAppTests` | PASS — All 13 endpoints tested under full `WebApplicationContext` MockMvc; `429` + `Retry-After` mapped; `trigger-next` → `READY` → `approve` (`threadsStatus=PENDING`) → dry-run `PublisherScheduler` skips IG; `unapprove` clears `PENDING`. |
| INV-1 | `V12__threads_auto_queue.sql` | `fastTest --offline` (Flyway on H2 `MODE=PostgreSQL`) | PASS — V1..V12 apply cleanly with `ddl-auto=validate`; `uk_threads_aq_sched_tenant_account` enforced. |
| INV-2 | `JobRepository.java`, `GenerationService.java`, `PublisherScheduler.java` | `ThreadsAutoQueueServiceTest.endToEndTriggerApproveAndPublisherDryRunValidatesTextWithoutCallingInstagram` | PASS — IG `findReadyToPublish` excludes `THREADS_TEXT`; `unapprove` clears `PENDING` `threadsStatus`. |
| INV-5 | `MediaFormat.java`, `ThreadsTextGenerationService.java`, `GenerationService.java` | `ThreadsTextGenerationServiceTest` + `ThreadsAutoQueueWebAppTests` | PASS — Zero `RenderingService`/`StorageService`/Playwright calls; `/carousels` and `/upload` reject `THREADS_TEXT`. |
| INV-6 | `ThreadsTextGenerationService.java`, `ThreadsAutoQueueService.java`, `ThreadsAutoQueueController.java` | Code inspection + `SecretRedactor.redact(...)` on all error/alert paths | PASS. |
| OKR-2 | `ThreadsTextGenerationService.java` + `ThreadsAutoQueueService.java` | Full `.\insta-api\gradlew.bat -p insta-api fastTest --offline` | PASS — 285/285 passed (0 failures, 0 errors, 0 skipped); live PostgreSQL/Meta/Gemini/GitHub calls `NOT VERIFIED`. |

## Review

- **Level:** `medium` (independent read-only `research` subagent, fallback to session model).
- **Verdict after fix pass:** Initial review returned `NEEDS FIXES` (3 HIGH, 5 MEDIUM, 4 LOW). All 12 confirmed findings were fixed in one pass and verified with the full `fastTest --offline` suite (including new full-`WebApplicationContext` MockMvc test `ThreadsAutoQueueWebAppTests`).
- **Rejected findings:** None.
- **Unverified / live risks:** Live PostgreSQL migration checksum/execution for `V12` after `V10`/`V11`, and real Meta Threads / Gemini / GitHub API responses (`NOT VERIFIED`).

## Rulings

- `Ruling:` `POST /api/v1/threads-auto-queue/topics/invent` defaults `persist` to `false` when omitted — matches `contract.yaml` ("Suggested topic list") and avoids unintended backlog writes from preview modals — cost if wrong: callers expecting persistence must pass `"persist": true`.
- `Ruling:` Added `threads*` fields to `GenerationController.CarouselResponse` (additive JSON fields) — lets `/api/v1/threads-auto-queue/slots` expose generated `threadsText` without inventing a duplicate job DTO — cost if wrong: minor payload growth on existing carousel endpoints.
- `Ruling:` Built and committed directly on `main` — matches recent epic commit history (`4c6ae90`, `7c66ad4`) — cost if wrong: requires revert/cherry-pick to move to a feature branch.
