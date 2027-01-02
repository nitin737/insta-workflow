---
type: epic
title: "Threads Insights UI and Auto-Queue cross-posting"
status: done
covers: []
okrs: ["OKR-1", "OKR-2", "OKR-3"]
invariants: ["INV-1", "INV-2", "INV-3", "INV-4", "INV-5"]
sources:
  - docs/specs/automation_spec.md
  - _bmad-output/epic-threads-publishing/epic-threads-publishing.md
  - _bmad-output/epic-threads-publishing/arch-epic-threads/arch-epic-threads.md
companions:
  - carousel-maker-ui/DESIGN.md
after: []
refined: true
risk: medium
---

# Threads Insights UI and Auto-Queue cross-posting

## Description

Completes the post-epic follow-up for Threads publishing across `insta-api` and `carousel-maker-ui`: wires the already-shipped `?platform=INSTAGRAM|THREADS|ALL` and `?threadsAccountId` analytics APIs into `/insights`, adds opt-in `autoCrossPostToThreads` (with optional `threadsAccountId`) to Instagram `AutoQueueSchedule` via additive Flyway `V14`, and executes a live Playwright visual/responsive/accessibility verification pass across all Threads UI surfaces.

## Outcome

Operators can inspect Instagram, Threads, and combined analytics on `/insights`, opt Instagram Auto-Queue schedules into automatic Threads cross-posting without bypassing human approval, and rely on a live Playwright-verified Threads UI across desktop and mobile viewports.

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-1 | Threads analytics visibility in `/insights` | Backend live, UI IG-only | Platform switcher (`Instagram` / `Threads` / `All`) and `threadsAccountId` filter query `/summary`, `/trends`, `/posts` cleanly | `THREADS` badges, media IDs, and format bucket render cleanly without breaking IG defaults | Zero conflicting account/platform query combos across unit tests and live UI | `carousel-maker-ui` unit tests + live `/insights` check | S1, S3 |
| OKR-2 | Instagram Auto-Queue → Threads opt-in cross-posting | Manual per-job toggle only | `V14` migrates cleanly on H2/PostgreSQL; enabled schedule snapshots `publishToThreads = true` + resolved `threadsAccountId` leaving `threadsStatus = NULL` | Schedule editor exposes toggle + optional Threads account selector with dirty-state tracking | Human approval promotes `threadsStatus` to `PENDING` with zero IG lifecycle interference | `insta-api` `fastTest` + `carousel-maker-ui` tests | S2, S3 |
| OKR-3 | Live Threads UI verification | Stories 3–4 Playwright checks unverified | Desktop (`1440×900`) and mobile (`390×844`) pass across all Threads surfaces | Zero console errors, no horizontal overflow, AA contrast & focus traps verified | Screenshots/report archived with any UI defects resolved | Playwright verification report in S3 receipt | S3 |

## Invariants

- **INV-1 — Legacy analytics compatibility:** Unscoped `/insights` views and API calls shall default to `platform=INSTAGRAM` and never send `instagramAccountId` together with `threadsAccountId` or conflicting `platform` values.
- **INV-2 — Additive schema & H2 portability:** Flyway `V14__auto_queue_threads_crosspost.sql` shall use single-column `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` statements with `TIMESTAMP WITH TIME ZONE`-style portable SQL and leave existing `auto_queue_schedules` behavior unaltered when `auto_cross_post_to_threads` is `FALSE`.
- **INV-3 — Approval gate preserved:** Auto-cross-posted Instagram Auto-Queue jobs shall keep `threads_status = NULL` until human approval (`approveJob`), never auto-publishing unattended.
- **INV-4 — Referential safety on Threads accounts:** `threads_accounts` deletion shall fail with `409 Conflict` when referenced by any `auto_queue_schedules.threads_account_id` row (matching `ON DELETE RESTRICT`).
- **INV-5 — Independent publish lifecycle & secrets:** Neither `/insights` nor Auto-Queue cross-post configuration shall alter `jobs.status` transitions, persist raw tokens in browser storage, or skip `SecretRedactor` scrubbing.

## Requirements

- **REQ-01 — Platform & Threads account API client:** `instaApi.ts` (`fetchAnalyticsSummary`, `fetchAnalyticsPosts`, `fetchAnalyticsTrends`) shall accept optional `platform` (`'INSTAGRAM' | 'THREADS' | 'ALL'`) and `threadsAccountId`, serialize them only when provided, validate `platform`, `threadsAccountId`, and `threadsMediaId` on `AnalyticsPostRow`, and reject conflicting `instagramAccountId` + `threadsAccountId` or mismatched account/platform inputs with `VALIDATION` before calling fetch.
- **REQ-02 — `/insights` platform switcher & account scoping (OKR-1):** `InsightsPage.tsx` shall provide an `Instagram` | `Threads` | `All` platform selector (defaulting to `Instagram`), swap the account filter pills to Threads accounts when `Threads` is selected (hiding account-specific pills on `All` or resetting conflicting account state cleanly on platform switch), and include platform/account in React Query keys so switching refetches `/summary`, `/trends`, and `/posts`.
- **REQ-03 — `THREADS` row/format rendering & graceful empty states (OKR-1):** `InsightsPostExplorer.tsx`, `InsightsFormatBreakdown.tsx`, and `insightsHelpers.ts` shall render a `THREADS` platform badge, display `threadsMediaId` and Threads account handle when available (including orphaned/search matching), format `THREADS` cleanly in format breakdown/labels, and show platform-aware empty/collect copy without regressing Instagram-only views.
- **REQ-04 — Additive `V14` schema & entity mapping:** `V14__auto_queue_threads_crosspost.sql` shall add `auto_cross_post_to_threads BOOLEAN NOT NULL DEFAULT FALSE` and nullable `threads_account_id UUID REFERENCES threads_accounts (id) ON DELETE RESTRICT` to `auto_queue_schedules` using separate single-column `ADD COLUMN IF NOT EXISTS` statements, and `AutoQueueSchedule`, `AutoQueueScheduleResponse`, and `UpsertAutoQueueScheduleRequest` shall expose both fields.
- **REQ-05 — Schedule validation, delete guard & fallback resolution (OKR-2):** `AutoQueueService.upsertSchedule` shall validate any supplied `threadsAccountId` exists (returning `400 Bad Request` otherwise); `ThreadsAccountService.deleteAccount` shall reject deleting a Threads account referenced by `AutoQueueSchedule` with `409 Conflict`; and `AutoQueueService.executeSlotTask` shall, when `schedule.isAutoCrossPostToThreads()` is true, set `job.setPublishToThreads(true)` and snapshot `schedule.getThreadsAccountId()` (falling back to linked `brandKit.getThreadsAccountId()`, then `null` for global `ThreadsProperties` resolution) while leaving `threadsStatus = NULL`.
- **REQ-06 — Schedule editor cross-post UI & spec sync (OKR-2):** `ScheduleEditorTab.tsx`, `useAutoQueueController.ts`, `autoQueueApi.ts`, and `autoQueueHelpers.ts` shall expose an opt-in "Also cross-post to Threads" toggle and optional Threads account selector (defaulting to Brand Kit / global fallback), participate in `isScheduleDraftDirty` baseline comparison, preserve existing IG schedule behavior when disabled, and update `docs/specs/automation_spec.md` in sync.
- **REQ-07 — Live Playwright UI verification pass (OKR-3):** A Playwright pass against the running `carousel-maker-ui` app (with mocked or local `insta-api` routes as available) shall verify Threads Accounts + quota badge, Brand Kit Threads link, `QueueJobDrawer` cross-post & `STORY` disabled state, `/auto-queue?platform=threads` composer, Instagram schedule cross-post toggle, and `/insights` platform switcher at `1440×900` and `390×844`, checking console errors, horizontal overflow, keyboard focus traps, and color contrast.

## Story Coverage Matrix

| Story | Chunky Vertical Slice | Requirements Covered | Binding Invariants | OKRs Moved |
| --- | --- | --- | --- | --- |
| **S1** | Threads Insights UI (`/insights`) | REQ-01, REQ-02, REQ-03 | INV-1, INV-5 | OKR-1 |
| **S2** | Auto-Cross-Post on Instagram `AutoQueueSchedule` (`V14`) | REQ-04, REQ-05, REQ-06 | INV-2, INV-3, INV-4, INV-5 | OKR-2 |
| **S3** | Live Playwright UI verification pass | REQ-07 | INV-1, INV-5 | OKR-3 |

## Done when

- `/insights` filters `/summary`, `/trends`, and `/posts` by `Instagram`, `Threads`, and `All` plus `threadsAccountId` with zero conflicting query combos and passes all unit tests (`OKR-1`, `INV-1`).
- Flyway `V14__auto_queue_threads_crosspost.sql` applies cleanly on H2 (`MODE=PostgreSQL`), `AutoQueueService` snapshots `publishToThreads = true` with `threadsStatus = NULL` on generated jobs when enabled, `ThreadsAccountService` returns `409` on referenced delete, and `docs/specs/automation_spec.md` is updated (`OKR-2`, `INV-2`, `INV-3`, `INV-4`).
- `insta-api` `fastTest --offline` and `carousel-maker-ui` `npm test`, `typecheck`, `lint`, and `build` pass cleanly.
- Live Playwright checks cover all Threads UI surfaces at `1440×900` and `390×844` with findings logged and resolved (`OKR-3`).

## Boundaries

- Non-goal: Modifying `AnalyticsService` Threads metrics formulas or adding multi-post reply chain analytics.
- Non-goal: Auto-approving or auto-publishing generated Auto-Queue jobs without human approval (`INV-3`).
- Non-goal: Live PostgreSQL migration execution or Meta Developer Console App Review (`THREADS_DRY_RUN=false`).

## References

- parent — _bmad-output/epic-threads-publishing/epic-threads-publishing.md
- architecture — _bmad-output/epic-threads-publishing/arch-epic-threads/arch-epic-threads.md
- spec — docs/specs/automation_spec.md
- design — carousel-maker-ui/DESIGN.md

## Notes

- Decision (2027-01-02): Ordered S1 (UI-only, zero migration) → S2 (`V14` backend + schedule editor) → S3 (single live Playwright verification pass across all Threads UI surfaces).
- Decision (2027-01-02): When `autoCrossPostToThreads = true` on `AutoQueueSchedule`, `threadsAccountId` is optional and follows `schedule.threadsAccountId` → `brandKit.threadsAccountId` → global `ThreadsProperties` precedence (matching `ThreadsCredentialResolver`).
