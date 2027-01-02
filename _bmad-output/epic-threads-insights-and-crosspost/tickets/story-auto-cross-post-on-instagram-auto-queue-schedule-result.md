---
title: "Auto-Cross-Post on Instagram AutoQueueSchedule"
ticket: 2
status: done
interactive: true
review: medium
baseline_revision: "c8a560cd448ecf939a96dd08ec19ce503eaedfad"
covers: ["REQ-04", "REQ-05", "REQ-06"]
okrs: ["OKR-2"]
invariants: ["INV-2", "INV-3", "INV-4", "INV-5"]
---

# Story 2 Result — Auto-Cross-Post on Instagram AutoQueueSchedule

## Changes Made
- `insta-api/src/main/resources/db/migration/V14__auto_queue_threads_crosspost.sql`: Added `auto_cross_post_to_threads BOOLEAN NOT NULL DEFAULT FALSE`, nullable `threads_account_id UUID REFERENCES threads_accounts (id) ON DELETE RESTRICT` (separate single-column `ADD COLUMN IF NOT EXISTS` statements for H2 `MODE=PostgreSQL`), and `idx_auto_queue_sched_threads_account`.
- `insta-api/src/main/java/com/instaworkflow/api/entity/AutoQueueSchedule.java`, `AutoQueueScheduleRepository.java`, `UpsertAutoQueueScheduleRequest.java` (with backward-compatible 7-arg constructor), `AutoQueueScheduleResponse.java`: Exposed both fields and added `existsByThreadsAccountId`.
- `insta-api/src/main/java/com/instaworkflow/api/service/AutoQueueService.java`: Validated supplied `threadsAccountId` (`400 Bad Request` if missing), preserved both cross-post fields on legacy partial `PUT` omitting both, cleared `threadsAccountId` on explicit disable or explicit `threadsAccountId: null`, and in `executeSlotTask` set `job.publishToThreads=true` + resolved `threadsAccountId` (`schedule` → `brandKit` → `null`) while leaving `threadsStatus = NULL` until human approval.
- `insta-api/src/main/java/com/instaworkflow/api/service/ThreadsAccountService.java`: Added `autoQueueScheduleRepository.existsByThreadsAccountId(id)` guard returning `409 Conflict`.
- `carousel-maker-ui/src/services/autoQueueApi.ts`, `src/utils/autoQueueHelpers.ts`, `src/hooks/useAutoQueueController.ts`, `src/components/auto-queue/ScheduleEditorTab.tsx`, `src/components/AutoQueuePanel.tsx`: Added opt-in "Also cross-post to Threads" toggle, optional Threads account selector (with unavailable-account fallback option), dirty-state tracking, and `threadsAccountId: null` on save when disabled.
- `docs/specs/automation_spec.md`: Updated Auto-Queue endpoints and Flyway migration list with `V14__auto_queue_threads_crosspost.sql`.
- Tests: `AutoQueueThreadsCrossPostWebAppTests.java`, `carousel-maker-ui/tests/autoQueueApi.test.ts`, `carousel-maker-ui/tests/autoQueueHelpers.test.ts`.

## Verification
- `.\insta-api\gradlew.bat -p insta-api fastTest --offline`: exit 0 (292/292 passed, 0 failures, 0 errors, 0 skipped, 44 suites)
- `carousel-maker-ui`: `npm test` exit 0 (**335/335 passed**), `typecheck` exit 0, `oxlint --deny-warnings` exit 0 (0/0), `vite build` exit 0
- **NOT VERIFIED (scheduled for Story 3 / external):** Live PostgreSQL `V14` execution; live Playwright rendering of `ScheduleEditorTab` cross-post controls.

## Review
- Independent medium-depth two-pass review (`research` subagent `5661e627-cb64-47d0-a927-a8db274121ae`) returned `NEEDS FIXES` (0 BLOCKER/HIGH, 1 MEDIUM partial-`PUT` wipe bug, 1 LOW UI fallback option).
- Fixed both findings in one pass (preserved `threadsAccountId` on legacy partial `PUT` omitting both fields; added unavailable-account fallback `<option>` in `ScheduleEditorTab`) and added assertions in `AutoQueueThreadsCrossPostWebAppTests.java`.
- Re-ran both full suites fresh after fixes (`fastTest` exit 0, `carousel-maker-ui` `test=0`, `typecheck=0`, `lint=0`, `build=0`).
