---
title: "Studio and Auto-Queue UI for Threads"
ticket: 3
status: built
interactive: true
review: medium
baseline_revision: "a0258997ed8311ac6f1d36e7caddcbfb1d2dabaa"
---

# Result — Story 3: Studio and Auto-Queue UI for Threads

## Delivered

- **Backend support (`insta-api`):**
  - `BrandKitController.java`: persists, tenant-validates, and returns `threadsAccountId`.
  - `ThreadsPublishController.java`: added `PATCH /api/v1/carousels/{jobId}/threads-text` (`400` on invalid/`>500` chars/`>5` URLs, `409` while `PUBLISHING`/`PUBLISHED`) and optional `queueOnly`/`markPending` flags on `POST /publish-threads` so Studio scheduling/draft state is respected.
  - Updated `_bmad-output/epic-threads-publishing/arch-epic-threads/contract.yaml` with `PATCH /threads-text`, `UpdateThreadsTextRequest`, and `queueOnly`/`markPending`.
- **API client & linter (`carousel-maker-ui`):**
  - `src/services/threadsApi.ts`: typed client for `/api/v1/threads-accounts`, cross-post/retry/draft-text, and `/api/v1/threads-auto-queue/*`.
  - `src/utils/publishLinter.ts`: `lintThreadsText()` + `countUniqueThreadsUrls()` matching `ThreadsTextHelper.java` (`500` chars, `5` unique URLs).
  - `src/utils/queueHelpers.ts`, `src/services/instaApi.ts`, `src/utils/brandKitStore.ts`: preserved `threads*` job fields and `brandKit.threadsAccountId`.
- **Accounts & Brand Kits (REQ-11):**
  - `src/components/ThreadsAccountsSection.tsx` inside `InstagramAccountsModal.tsx` via `Instagram` | `Threads` switcher (ephemeral token inputs cleared on close/cancel/success/unmount; reuses `buildPatchMetadataPayload`/`buildRotateTokenPayload` for sub-minute timestamp diffing; resets to `instagram` tab on IG rotate deep-link).
  - `src/components/BrandKitBar.tsx`: optional Linked Threads Account selector with offline/unavailable fallback option.
- **Cross-post controls (REQ-12):**
  - `src/components/ThreadsCrossPostSection.tsx` inside `QueueJobDrawer.tsx` (`STORY` disabled, independent `threadsStatus` badge + Retry, live `X / 500` + URL lint, offline/unavailable account fallback, hides IG `Publish Now` on `THREADS_TEXT`).
  - `src/components/PublishToInstagramAction.tsx`: opt-in Threads toggle + text override (`STORY` disabled); commits IG upload result/invalidation before calling `publishJobToThreads` with `queueOnly`/`markPending` and non-blocking Threads feedback.
- **`/auto-queue` Threads switcher & composer (REQ-13):**
  - `src/pages/AutoQueuePage.tsx`: URL-derived `Instagram` | `Threads` `SegmentedControl` (`?platform=threads`).
  - `src/components/auto-queue/ThreadsTextSlotComposer.tsx`: editable plain-text `X / 500` composer with Save Draft (`PATCH /threads-text`) and dirty-state callback; wired into both `SlotReviewPane.tsx` and `ThreadsAutoQueuePanel.tsx`.
  - `src/components/auto-queue/ThreadsAutoQueuePanel.tsx`: Review Desk, Topic Backlog, Schedule editor (synced with fetched schedule + Pause/Resume driven by server `enabled`), Gemini topic invention preview modal saving previewed items via `createThreadsTopics`, dirty-draft Approve guard, `['carousel-jobs']` invalidation, and slot lock guards.
- **Tests:** `carousel-maker-ui/tests/publishLinter.test.ts`, `carousel-maker-ui/tests/threadsApi.test.ts`, and extended `insta-api/src/test/java/com/instaworkflow/api/ThreadsAutoQueueWebAppTests.java`.

## Verification & AC Proof

| ID | Implementation | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| REQ-11 | `ThreadsAccountsSection.tsx`, `InstagramAccountsModal.tsx`, `BrandKitBar.tsx`, `BrandKitController.java`, `brandKitStore.ts` | `carousel-maker-ui` `npm test`, `typecheck`, `lint`, `build`; `insta-api` `ThreadsAutoQueueWebAppTests` + `*BrandKit*` | PASS — BrandKit persists `threadsAccountId`, ephemeral tokens never stored in browser; live UI DevTools check `NOT VERIFIED`. |
| REQ-12 | `publishLinter.ts`, `ThreadsCrossPostSection.tsx`, `QueueJobDrawer.tsx`, `PublishToInstagramAction.tsx`, `ThreadsPublishController.java` | `publishLinter.test.ts` (`500`/`501` chars, `5`/`6` unique URLs, blank optional vs required); `ThreadsAutoQueueWebAppTests` (`queueOnly`, `PATCH /threads-text` `200`/`400`/`409`) | PASS — exit 0. |
| REQ-13 | `AutoQueuePage.tsx`, `SlotReviewPane.tsx`, `ThreadsTextSlotComposer.tsx`, `ThreadsAutoQueuePanel.tsx` | `carousel-maker-ui` `npm test` (330/330), `typecheck`, `oxlint --deny-warnings` (0 warnings/0 errors), `vite build` | PASS — live browser visual/responsive/keyboard check `NOT VERIFIED`. |
| INV-2 | `ThreadsCrossPostSection.tsx`, `QueueJobDrawer.tsx`, `ThreadsPublishController.java` | Code inspection + unit/WebApp tests | PASS — independent `threadsStatus` badge & Retry; IG `Publish Now` hidden for `THREADS_TEXT`. |
| INV-3 | `ThreadsAccountsSection.tsx` | Code inspection | PASS — token state strictly ephemeral, cleared on close/cancel/success/unmount. |
| OKR-3 | All Story 3 UI files | `npm test` (330/330), `typecheck` (0), `lint` (0/0), `build` (0) | PASS — Playwright live UI/contrast check `NOT VERIFIED`. |

## Review

- **Level:** `medium` (independent read-only `research` subagent, fallback to session model).
- **Verdict after fix pass:** Initial review returned `NEEDS FIXES` (3 HIGH, 4 MEDIUM, 2 LOW). All 9 findings were addressed in one pass (with the intentional reuse trade-off noted under Rulings).
- **Rejected findings:** None.
- **Unverified / live risks:** Live Playwright visual/responsive (`390×844` / `1440×900`), AA contrast, and focus-trap checks (`NOT VERIFIED`).

## Rulings

- `Ruling:` Kept `ThreadsAutoQueuePanel.tsx` as a focused component reusing `aq-*` design tokens and `ThreadsTextSlotComposer` instead of refactoring all 5 Instagram Auto-Queue components (`AutoQueueToolbar`, `ReviewDesk`, `ScheduleEditorTab`, `TopicBacklogTab`, `InventTopicsPreviewModal`) — avoids touching tight IG `DeckFormat`/`slideCount`/`InstagramAccount` coupling and protects existing IG flows from regressions — cost if wrong: minor duplication of tab chrome until a future shared abstraction.
- `Ruling:` Used neutral button label `'Queue / Publish to Threads'` in `ThreadsCrossPostSection` instead of adding `threadsDryRun` to `CarouselResponse` — avoids misleadingly displaying Instagram's `job.dryRun` flag — cost if wrong: operators check the inline feedback banner or `/publish-threads` response to confirm dry-run vs. live mode.
