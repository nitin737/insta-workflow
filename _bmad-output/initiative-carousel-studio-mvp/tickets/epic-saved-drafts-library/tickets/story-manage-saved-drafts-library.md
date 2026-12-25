---
id: 2
type: story
title: "Manage saved drafts with search, sort, rename, duplicate, and delete"
parent: "epic-saved-drafts-library"
covers: ["E01-REQ-04", "E01-REQ-05", "E01-REQ-06", "E01-REQ-07", "E01-REQ-12"]
okrs: ["OKR-1"]
invariants: ["INV-1", "INV-2", "INV-5"]
context:
  - carousel-maker-ui/DESIGN.md
  - carousel-maker-ui/src/index.css
  - carousel-maker-ui/src/styles/publish-modal.css
  - carousel-maker-ui/src/components/EditorPanel.tsx
  - carousel-maker-ui/src/App.tsx
  - carousel-maker-ui/src/pages/AutoGeneratorPage.tsx
after: [1]
refined: true
hitl: false
risk: low
---

# Manage saved drafts with search, sort, rename, duplicate, and delete

## Description

**Main point:** Extends Story 1.1's shared `IndexedDB` `DraftRepository`, active-draft state, and library panel entry points on Classic Studio (`/`) and Auto-Generate (`/auto`) so creators can search, sort, rename, duplicate, and delete saved drafts cleanly.

- **Discovery & ordering:** Drafts render sorted by `updatedAt` descending with live case-insensitive search across `name`, `topic`, `pillar`, and `tone`, plus clear empty states.
- **Lifecycle actions:** Supports duplicating a draft with `<name> (Copy)`, inline renaming with blank-name validation, and deleting with confirmation while preserving the active on-screen canvas if the active draft is deleted.
- **Persistence:** Every mutation persists immediately through Story 1.1's `DraftRepository` and survives full page reloads and route switches.

## Requirements

- **E01-REQ-04 — Duplicate draft:** WHEN a creator duplicates a saved draft in the Draft Library, the `DraftRepository` shall append a new record with a unique `id`, `<name> (Copy)` label, identical content/metadata (including `brandKitId` and `slides`), and fresh `createdAt`/`updatedAt` timestamps without modifying the source draft.
- **E01-REQ-05 — Rename draft:** WHEN a creator submits a new name for a saved draft, the `DraftRepository` shall persist the trimmed name and updated `updatedAt` timestamp in `IndexedDB`.
- **E01-REQ-05 (blank guard) — Reject blank rename:** IF a submitted draft rename is empty or whitespace-only, THEN the UI shall reject the rename with an inline validation message and leave the stored name unchanged.
- **E01-REQ-06 — Delete draft:** WHEN a creator confirms deletion of a saved draft, the `DraftRepository` shall remove only that record from `IndexedDB`.
- **E01-REQ-06 (active draft) — Preserve canvas on active delete:** IF the deleted draft is currently active in the workspace, THEN the editor shall clear its active-draft reference while keeping the current on-screen canvas content and preview intact.
- **E01-REQ-07 — Search and sort library:** WHEN the Draft Library view renders, it shall list drafts sorted by `updatedAt` descending and filter case-insensitively across `name`, `topic`, `pillar`, and `tone`, displaying an explicit empty state when zero drafts exist or match the query.
- **E01-REQ-12 (OKR-1) — Reload persistence after mutations:** WHEN a creator duplicates, renames, or deletes a draft and reloads the page or switches between `/` and `/auto`, the Draft Library shall reflect the exact persisted `IndexedDB` state.

## Invariants & Boundaries

- Binding invariants: `INV-1` (existing Studio & API compatibility), `INV-2` (export fidelity — no library chrome in PNG/ZIP/PDF/upload), `INV-5` (graceful backend degradation — local library unaffected by backend errors).
- Must not change: Story 1.1's `CarouselDraft` schema, `importCarouselDraft` signature, `localStorage` keys, `insta-api`, `renderer`, or `/queue`.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E01-REQ-04 | Duplicate draft `"Cobra"` | New draft `"Cobra (Copy)"` created with distinct `id` and matching fields; source unchanged | `node --test` + live browser check |
| E01-REQ-05 | Rename `"Cobra"` to `"Cobra CLI"` | Stored name updates to `"Cobra CLI"` and moves to top by `updatedAt` | `node --test` + live browser check |
| E01-REQ-05 (blank guard) | Submit `"   "` as rename | Inline error shown; stored name remains unchanged | `node --test` + live browser check |
| E01-REQ-06 | Delete non-active draft after confirm | Only target record removed; other drafts and active canvas unchanged | `node --test` + live browser check |
| E01-REQ-06 (active draft) | Delete currently active draft after confirm | Record removed from library; active-draft link cleared; canvas content stays intact | Live browser UI check |
| E01-REQ-07 | 3 drafts with distinct `name`/`topic`/`pillar`/`tone`; query `"rust"` and `"zzz-none"` | Sorted newest-first; `"rust"` matches relevant draft; `"zzz-none"` renders empty state | `node --test` + live browser check |
| E01-REQ-12 | Duplicate, rename, delete, then reload and switch `/` ↔ `/auto` | Exact resulting list persisted identically across reloads and routes | Live browser reload check |

Verify: Run `node --test`, `npx tsc --noEmit`, `npm run lint`, and `npm run build` in `carousel-maker-ui` (all exit `0`); in live preview exercise search, sort, rename (including blank reject), duplicate, and active-draft delete, then hard-reload and confirm state matches.

## References

- parent — `_bmad-output/initiative-carousel-studio-mvp/tickets/epic-saved-drafts-library/epic-saved-drafts-library.md`, section Requirements
- design — `carousel-maker-ui/DESIGN.md`
- styles — `carousel-maker-ui/src/index.css`, `carousel-maker-ui/src/styles/publish-modal.css`
- code — `carousel-maker-ui/src/App.tsx`, `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx`, `carousel-maker-ui/src/components/EditorPanel.tsx`
- prerequisite — Story 1.1 (`story-persist-named-drafts-indexeddb.md`)

## Notes

- Decision: 2026-12-25 — Consumes Story 1.1's `IndexedDB` `DraftRepository`, active-draft state, and library entry points; no new third-party UI library required.
