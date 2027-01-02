---
id: 2
type: story
title: "Auto-generated standalone Threads text posts (Threads Auto-Queue)"
parent: epic-threads-publishing
covers: ["REQ-08", "REQ-09", "REQ-10"]
okrs: ["OKR-2"]
invariants: ["INV-1", "INV-2", "INV-5", "INV-6"]
context:
  - insta-api/src/main/resources/db/migration/V7__auto_queue_schedules.sql
  - insta-api/src/main/java/com/instaworkflow/api/dto/MediaFormat.java
  - insta-api/src/main/java/com/instaworkflow/api/service/AutoQueueScheduler.java
  - insta-api/src/main/java/com/instaworkflow/api/service/AutoQueueService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/AutoQueueTopicInventionService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/GitHubDiscoveryService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/GitHubMetadataService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/GeminiErrorParser.java
  - insta-api/src/main/java/com/instaworkflow/api/service/NotificationService.java
  - _bmad-output/epic-threads-publishing/arch-epic-threads/arch-epic-threads.md
  - _bmad-output/epic-threads-publishing/arch-epic-threads/contract.yaml
after: [1]
refined: true
hitl: false
risk: medium
---

# Auto-generated standalone Threads text posts (Threads Auto-Queue)

## Description

Adds a night-before Auto-Queue pipeline in `insta-api` for standalone Threads text posts (`THREADS_TEXT`), mirroring the existing Instagram carousel Auto-Queue workflow without any rendering or media-hosting overhead.

**What changes:**
- **Database (`V12__threads_auto_queue.sql`):** Adds `threads_auto_queue_schedules`, `threads_auto_queue_topics`, and `threads_auto_queue_slots` (leaving `V7` tables untouched).
- **Generation:** Adds `MediaFormat.THREADS_TEXT`, prompt `prompts/threads-text-post-prompt.st`, and `ThreadsTextGenerationService` supporting 6 styles (`HOT_TAKE`, `TIP`, `MINI_STORY`, `QUESTION`, `LIST_SHORT`, and GitHub-grounded `REPO_NOTE`).
- **Scheduling & API:** Adds `ThreadsAutoQueueService` + `ThreadsAutoQueueController` (`/api/v1/threads-auto-queue/*`) and hooks into `AutoQueueScheduler` without acquiring Playwright `browserLock`.

## Requirements

- **REQ-08 — `THREADS_TEXT` format & zero-renderer generation:** `MediaFormat` shall include `THREADS_TEXT` (never routed to `renderer`), and `ThreadsTextGenerationService` shall generate `1..500`-char text posts (`<= 5` unique URLs, at most 1 retry on blank/over-limit output) using `prompts/threads-text-post-prompt.st` and `ChatModel`, saving `Job` rows with `mediaFormat = "THREADS_TEXT"`, `status = COMPLETED`, `publishToThreads = true`, and `threadsStatus = NULL` without calling `RenderingService` or `StorageService`.
- **REQ-09 — `REPO_NOTE` GitHub grounding vs. backlog styles:** WHEN a slot rotates to `REPO_NOTE` with no pending backlog topic, `ThreadsAutoQueueService` shall fall back to `GitHubDiscoveryService.searchTrendingReposOrThrow` with per-`threadsAccountId` non-`FAILED` dedupe and ground `owner/repo` via `GitHubMetadataService`; for `HOT_TAKE`, `TIP`, `MINI_STORY`, `QUESTION`, and `LIST_SHORT`, it shall skip GitHub unconditionally and fail loudly with `slot_state = ERROR`, `error_code = NO_TOPIC`, and a redacted `AUTO_QUEUE_ALERT` webhook when the backlog is empty.
- **REQ-10 — Threads Auto-Queue scheduler, endpoints & quota handling (OKR-2):** `ThreadsAutoQueueController` shall expose `/api/v1/threads-auto-queue/{schedules,slots,topics}` (including `trigger-next`, `skip`, `regenerate`, `invent-and-generate`, and button-click-only `/topics/invent`), mapping Gemini `429` via `GeminiErrorParser`, and `AutoQueueScheduler` shall poll due Threads schedules using `app.auto-queue.inter-job-delay-ms` without touching Playwright `browserLock`.

## Invariants & Boundaries

- Binding invariants: `INV-1` (additive `V12`), `INV-2` (independent `threads_status`), `INV-5` (zero `renderer`/Playwright/`StorageService` calls), `INV-6` (`SecretRedactor` scrubbing).
- Must not change: Existing `V7` `auto_queue_*` tables, Instagram carousel Auto-Queue behavior, or `AutoQueueTopicInventionService` safety rule (never called automatically overnight).

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| REQ-08 | Mocked `ChatModel` returns 540 chars then 320 chars | Retries once, saves valid `THREADS_TEXT` job (`COMPLETED`), zero `RenderingService` / `StorageService` calls | Unit test |
| REQ-08 | Gemini returns HTTP `429` | Mapped via `GeminiErrorParser` (`429` + `Retry-After` on manual trigger; slot `ERROR` on scheduled run) | Unit test |
| REQ-09 | `REPO_NOTE` slot with empty backlog vs. `TIP` slot with empty backlog | `REPO_NOTE` uses GitHub discovery + dedupe; `TIP` sets `ERROR / NO_TOPIC` + fires alert webhook | Service test |
| REQ-10 | End-to-end `trigger-next` → approve → `PublisherScheduler` dry-run | Slot reaches `READY`, job approves with `threadsStatus=PENDING`, dry-run validates `TEXT` payload | Integration test (H2) |

Verify: Run `.\gradlew.bat test --offline` in `insta-api/` covering `ThreadsTextGenerationServiceTest` and `ThreadsAutoQueueServiceTest`.

## References

- parent — _bmad-output/epic-threads-publishing/epic-threads-publishing.md, section Requirements
- architecture — _bmad-output/epic-threads-publishing/arch-epic-threads/arch-epic-threads.md (AD-1, AD-5, AD-7)
- contract — _bmad-output/epic-threads-publishing/arch-epic-threads/contract.yaml

## Notes

- Decision (2027-01-02): Renumbered from `V10__threads_auto_queue.sql` to `V12__threads_auto_queue.sql` because `epic-insights-metrics` shipped `V10__backfill_post_insight_metadata.sql` and `V11__add_post_insights_lookup_indexes.sql`.
