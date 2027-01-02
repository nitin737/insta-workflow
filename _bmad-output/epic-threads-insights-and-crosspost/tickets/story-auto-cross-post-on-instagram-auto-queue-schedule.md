---
id: 2
type: story
title: "Auto-Cross-Post on Instagram AutoQueueSchedule"
parent: epic-threads-insights-and-crosspost
covers: ["REQ-04", "REQ-05", "REQ-06"]
okrs: ["OKR-2"]
invariants: ["INV-2", "INV-3", "INV-4", "INV-5"]
context:
  - insta-api/src/main/resources/db/migration/V7__auto_queue_schedules.sql
  - insta-api/src/main/java/com/instaworkflow/api/entity/AutoQueueSchedule.java
  - insta-api/src/main/java/com/instaworkflow/api/repository/AutoQueueScheduleRepository.java
  - insta-api/src/main/java/com/instaworkflow/api/dto/autoqueue/AutoQueueScheduleResponse.java
  - insta-api/src/main/java/com/instaworkflow/api/dto/autoqueue/UpsertAutoQueueScheduleRequest.java
  - insta-api/src/main/java/com/instaworkflow/api/service/AutoQueueService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/ThreadsAccountService.java
  - carousel-maker-ui/src/services/autoQueueApi.ts
  - carousel-maker-ui/src/utils/autoQueueHelpers.ts
  - carousel-maker-ui/src/hooks/useAutoQueueController.ts
  - carousel-maker-ui/src/components/auto-queue/ScheduleEditorTab.tsx
  - docs/specs/automation_spec.md
after: [1]
refined: true
hitl: false
risk: medium
---

# Auto-Cross-Post on Instagram AutoQueueSchedule

## Description

Adds an opt-in `autoCrossPostToThreads` flag and optional `threadsAccountId` to Instagram `AutoQueueSchedule` via additive Flyway `V14`. Generated jobs snapshot `publishToThreads = true` and the resolved `threadsAccountId` while keeping `threadsStatus = NULL` until human approval.

## Requirements

- **REQ-04 — Additive `V14` schema & entity mapping:** `V14__auto_queue_threads_crosspost.sql` shall add `auto_cross_post_to_threads BOOLEAN NOT NULL DEFAULT FALSE` and nullable `threads_account_id UUID REFERENCES threads_accounts (id) ON DELETE RESTRICT` to `auto_queue_schedules` using separate single-column `ADD COLUMN IF NOT EXISTS` statements; `AutoQueueSchedule`, `AutoQueueScheduleResponse`, and `UpsertAutoQueueScheduleRequest` shall expose both fields.
- **REQ-05 — Schedule validation, delete guard & fallback resolution (OKR-2):** `AutoQueueService.upsertSchedule` shall validate any supplied `threadsAccountId` exists (returning `400 Bad Request` otherwise); `ThreadsAccountService.deleteAccount` shall reject deleting a Threads account referenced by `AutoQueueSchedule` with `409 Conflict`; and `AutoQueueService.executeSlotTask` shall, when `schedule.isAutoCrossPostToThreads()` is true, set `job.setPublishToThreads(true)` and snapshot `schedule.getThreadsAccountId()` (falling back to linked `brandKit.getThreadsAccountId()`, then `null` for global `ThreadsProperties` resolution) while leaving `threadsStatus = NULL`.
- **REQ-06 — Schedule editor cross-post UI & spec sync (OKR-2):** `ScheduleEditorTab.tsx`, `useAutoQueueController.ts`, `autoQueueApi.ts`, and `autoQueueHelpers.ts` shall expose an opt-in "Also cross-post to Threads" toggle and optional Threads account selector (defaulting to Brand Kit / global fallback), participate in `isScheduleDraftDirty` baseline comparison, preserve existing IG schedule behavior when disabled, and update `docs/specs/automation_spec.md` in sync.

## Invariants & Boundaries

- Binding invariants: `INV-2`, `INV-3`, `INV-4`, `INV-5`
- Must not change: `V7__auto_queue_schedules.sql`, existing `threads_auto_queue_*` tables, or human approval semantics in `GenerationService.approveJob`.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| REQ-04 | `V14` runs on H2 (`MODE=PostgreSQL`) | `auto_queue_schedules` has both columns defaulting to `FALSE`/`NULL` | `fastTest` boot + migration |
| REQ-05 | Upsert schedule with nonexistent `threadsAccountId` | `400 Bad Request` | `WebApplicationContext` MockMvc test |
| REQ-05 | Delete Threads account referenced by `AutoQueueSchedule` | `409 Conflict` | Unit/integration test |
| REQ-05 | Execute slot task with `autoCrossPostToThreads = true` | Job has `publishToThreads = true`, resolved `threadsAccountId`, `threadsStatus = NULL` | `AutoQueueServiceTest` |
| REQ-06 | Toggle cross-post / pick Threads account in `ScheduleEditorTab` | Marks form dirty and sends payload on save | `carousel-maker-ui` tests + build |

Verify: Run `.\insta-api\gradlew.bat -p insta-api fastTest --offline` and `carousel-maker-ui` `npm test`, `typecheck`, `lint`, and `build`.

## References

- parent — _bmad-output/epic-threads-insights-and-crosspost/epic-threads-insights-and-crosspost.md
- spec — docs/specs/automation_spec.md
