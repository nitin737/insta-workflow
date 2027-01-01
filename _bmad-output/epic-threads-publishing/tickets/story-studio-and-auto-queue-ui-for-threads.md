---
id: 3
type: story
title: "Studio and Auto-Queue UI for Threads"
parent: epic-threads-publishing
covers: ["REQ-11", "REQ-12", "REQ-13"]
okrs: ["OKR-3"]
invariants: ["INV-2", "INV-3"]
context:
  - carousel-maker-ui/DESIGN.md
  - carousel-maker-ui/src/utils/publishLinter.ts
  - carousel-maker-ui/src/components/InstagramAccountsModal.tsx
  - carousel-maker-ui/src/components/BrandKitBar.tsx
  - carousel-maker-ui/src/components/QueueJobDrawer.tsx
  - carousel-maker-ui/src/components/PublishToInstagramAction.tsx
  - carousel-maker-ui/src/pages/AutoQueuePage.tsx
  - carousel-maker-ui/src/components/autoQueue/SlotReviewPane.tsx
  - _bmad-output/epic-threads-publishing/arch-epic-threads/arch-epic-threads.md
  - _bmad-output/epic-threads-publishing/arch-epic-threads/contract.yaml
after: [1, 2]
refined: true
hitl: false
risk: medium
---

# Studio and Auto-Queue UI for Threads

## Description

Adds creator-facing Threads controls to `carousel-maker-ui`, reusing existing account modal styling, Brand Kit controls, publish drawer patterns, and `/auto-queue` review desk components.

**What changes:**
- **Accounts & Brand Kits:** Adds Threads account management (no raw tokens in browser storage) and optional linked Threads account selection in `BrandKitBar`.
- **Cross-post controls & linting:** Adds `lintThreadsText()` in `publishLinter.ts` (`<= 500` chars, `<= 5` unique URLs) and opt-in cross-post UI in `QueueJobDrawer` / `PublishToInstagramAction` (`STORY` disabled) with independent Threads status badge and Retry button.
- **`/auto-queue` switcher:** Adds an `Instagram` | `Threads` switcher in `AutoQueuePage.tsx` reusing existing toolbar/review/schedule/backlog/invention modals and rendering an editable plain-text `500`-char composer in `SlotReviewPane` for `THREADS_TEXT`.

## Requirements

- **REQ-11 — Threads accounts & Brand Kit UI:** `carousel-maker-ui` shall provide Threads account create, edit/rotate, disconnect, and delete flows against `/api/v1/threads-accounts` without persisting access tokens in browser storage, plus optional linked `threadsAccountId` selection in `BrandKitBar`.
- **REQ-12 — Cross-post controls & `lintThreadsText`:** `QueueJobDrawer` / `PublishToInstagramAction` shall render an opt-in "Also publish to Threads" toggle (disabled with explanation for `STORY`), an editable `threadsText` box showing live `X / 500` chars and URL count via `publishLinter.ts` (blocking Threads publish if `> 500` chars or `> 5` unique URLs), and an independent Threads status badge + Retry action.
- **REQ-13 — `/auto-queue` Threads switcher & text review pane (OKR-3):** `AutoQueuePage` shall offer an `Instagram` | `Threads` switcher wired to `/api/v1/threads-auto-queue/*`, reusing existing Auto-Queue components and rendering an editable plain-text `500`-char composer inside `SlotReviewPane` when reviewing `THREADS_TEXT` slots.

## Invariants & Boundaries

- Binding invariants: `INV-2` (UI shows Threads status independently of Instagram status), `INV-3` (zero raw access tokens persisted in localStorage/IndexedDB).
- Must not change: Existing Instagram-only Studio, Brand Kit, Queue Drawer, and `/auto-queue` workflows.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| REQ-11 | Add Threads account + link to Brand Kit | Account appears with derived health badge; no token stored in browser storage | Live UI + DevTools check |
| REQ-12 | Enter `501` chars or `6` unique URLs; open a `STORY` job | `lintThreadsText` flags error and blocks Threads submit; `STORY` toggle disabled | Unit test (`publishLinter.ts`) + UI check |
| REQ-13 | Switch `/auto-queue` to `Threads` and open a `THREADS_TEXT` slot | Editable plain-text `X / 500` composer loads without slide preview chrome | Live UI check |

Verify: Run unit tests, `oxlint`, and production build inside `carousel-maker-ui/`.

## References

- parent — _bmad-output/epic-threads-publishing/epic-threads-publishing.md, section Requirements
- design — carousel-maker-ui/DESIGN.md
- architecture — _bmad-output/epic-threads-publishing/arch-epic-threads/arch-epic-threads.md
- contract — _bmad-output/epic-threads-publishing/arch-epic-threads/contract.yaml
