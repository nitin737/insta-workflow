---
id: 1
type: story
title: "Persist named drafts in IndexedDB with Save, Save as New, and Reopen on / and /auto"
parent: "epic-saved-drafts-library"
covers: ["E01-REQ-01", "E01-REQ-02", "E01-REQ-03", "E01-REQ-08", "E01-REQ-09", "E01-REQ-10", "E01-REQ-11", "E01-REQ-12", "E01-REQ-13"]
okrs: ["OKR-1"]
invariants: ["INV-1", "INV-2", "INV-4", "INV-5"]
context:
  - carousel-maker-ui/DESIGN.md
  - carousel-maker-ui/src/index.css
  - carousel-maker-ui/src/styles/publish-modal.css
  - carousel-maker-ui/src/components/EditorPanel.tsx
  - carousel-maker-ui/src/App.tsx
  - carousel-maker-ui/src/pages/AutoGeneratorPage.tsx
  - carousel-maker-ui/src/utils/slideFormHelpers.ts
  - carousel-maker-ui/src/utils/slideHelpers.ts
  - carousel-maker-ui/src/types/carousel.ts
after: []
refined: true
hitl: false
risk: low
---

# Persist named drafts in IndexedDB with Save, Save as New, and Reopen on / and /auto

## Description

**Main point:** Creators on Classic Studio (`/`) and Auto-Generate (`/auto`) can save, update, save as new, and reopen named carousel drafts backed by a shared browser-local `IndexedDB` repository — without losing work across reloads, preset switches, or route changes.

- **Shared `IndexedDB` contract:** Establishes the async `DraftRepository` interface (with an in-memory adapter for `node --test`), `CarouselDraft` schema (reserving nullable `brandKitId` for `E02` and passing through optional `slides` for `E03`), and the async `importCarouselDraft` helper for `E04`.
- **Workspace integration:** Wires Save, Save as New, Open Draft, invalid-JSON save locking, unsaved-change prompts, and non-silent storage error banners onto both `/` and `/auto` while keeping existing `localStorage` keys intact.
- **Hand-off to S2:** Exposes the repository, active-draft state, and Draft Library panel entry points consumed by Story 1.2 for search, sort, rename, duplicate, and delete.

## Requirements

- **E01-REQ-01 — Save new named draft:** WHEN a creator saves a valid carousel as a new draft on `/` or `/auto`, the `DraftRepository` shall persist a `CarouselDraft` record in `IndexedDB` containing `version`, unique `id`, trimmed `name`, `source` (`classic` | `auto` | `imported`), `topic`, optional `pillar`/`tone`, `aspectRatio`, `handle`, `headerTheme`, optional `customFileName`, nullable `brandKitId`, `data` (preserving optional `slides`), `createdAt`, and `updatedAt`.
- **E01-REQ-02 — Update active draft:** WHEN a creator clicks **Save** while an existing draft is active on `/` or `/auto` and JSON is valid, the `DraftRepository` shall update that draft in place with a fresh `updatedAt` timestamp and preserve existing `pillar`/`tone` when saved from `/`.
- **E01-REQ-02 (Save as New) — Fork separate draft:** WHEN a creator chooses **Save as New** while an existing draft is active, the `DraftRepository` shall create a distinct record with a new `id` and leave the previously active draft unchanged.
- **E01-REQ-03 — Reopen saved draft:** WHEN a creator opens a saved draft on `/` or `/auto`, the active workspace shall restore `data`, `aspectRatio`, `handle`, `headerTheme`, `customFileName`, `hashtagsText` (on `/`), `pillar`/`tone` (on `/auto`), and JSON/Form preview state, marking that draft active.
- **E01-REQ-08 — Legacy keys compatibility:** On startup, existing `localStorage` keys (`carousel-maker-ui:jsonInput`, `carousel-maker-ui:auto:jsonInput`, and sibling preference keys) shall continue loading unchanged without blocking the app.
- **E01-REQ-08 (corrupt/unavailable) — Store recovery error:** IF `IndexedDB` is unavailable, blocked, or returns malformed draft records, THEN the UI shall display an inline recovery error without crashing or silently wiping stored data until the creator explicitly resets it.
- **E01-REQ-09 — Storage failure guard:** IF an `IndexedDB` write throws a quota, abort, or access error (`QuotaExceededError` or equivalent), THEN the `DraftRepository` shall abort the transaction, keep previously saved drafts and active canvas content intact, and surface an actionable inline error.
- **E01-REQ-10 — Unsaved-changes guard:** WHEN a creator opens another draft, switches presets on `/`, clicks **Clear** on `/auto`, or clicks **Generate JSON** on `/auto` while active content differs from the saved draft (or preset baseline), the UI shall prompt for confirmation before replacing editor content.
- **E01-REQ-11 — Shared import contract (`E04`):** The Draft Library module shall export an async `importCarouselDraft` helper backed by `DraftRepository` that validates and persists an externally supplied `CarouselData` payload (with optional `topic`, `pillar`, `tone`, `name`, `brandKitId`, and `slides`) as a new draft with `source: 'imported'`.
- **E01-REQ-12 (OKR-1) — Reload persistence across routes:** WHEN a creator saves, updates, or saves-as-new a draft on `/` or `/auto` and reloads or navigates between `/` and `/auto`, the `DraftRepository` shall return the exact persisted record with zero dropped fields.
- **E01-REQ-13 — Invalid JSON save guard:** WHILE `jsonError` is non-null on `/` or `/auto`, the UI shall disable **Save** and **Save as New** with an inline hint to fix or auto-repair JSON before saving.

## Invariants & Boundaries

- Binding invariants: `INV-1` (existing Studio & API compatibility), `INV-2` (export fidelity — no library chrome in PNG/ZIP/PDF/upload), `INV-4` (credential & tenant boundary), `INV-5` (graceful backend degradation).
- Must not change: Existing `insta-api`, `renderer`, `/queue`, preset defaults, `localStorage` key names, `#slide-N` IDs, or export bundle formats.
- Note on existing code: Do not reuse the silent `writeStorage` helpers in `App.tsx`/`AutoGeneratorPage.tsx` for draft writes (they swallow exceptions); flush pending debounced `jsonInput` on `App.tsx` unmount to match `AutoGeneratorPage.tsx`.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E01-REQ-01 | Save valid carousel named `"Cobra Launch"` on `/` | `IndexedDB` stores record with all fields including `brandKitId: null` and `data.slides` pass-through | `node --test` (in-memory adapter) + live browser check |
| E01-REQ-02 | Modify handle/caption on active draft, click **Save** | Same `id` updated in place; `updatedAt` advances; `pillar`/`tone` preserved when saved from `/` | `node --test` + live browser check |
| E01-REQ-02 (Save as New) | Active draft open, click **Save as New** with new name | New record created with distinct `id`; original record untouched | `node --test` + live browser check |
| E01-REQ-03 | Open saved `auto` draft on `/` (and `classic` draft on `/auto`) | Canvas, `aspectRatio`, `handle`, `headerTheme`, `customFileName`, `hashtagsText`/`pillar`/`tone` restore cleanly | Live browser UI check |
| E01-REQ-08 | Inject malformed record or unavailable `IndexedDB` | Inline recovery error shown; app stays usable; existing data not silently wiped | `node --test` + live browser check |
| E01-REQ-09 | Mock `QuotaExceededError` on save | Transaction aborts; prior drafts and editor text preserved; inline error shown | `node --test` |
| E01-REQ-10 | Dirty buffer; trigger open draft, preset switch, `/auto` **Clear**, `/auto` **Generate JSON** | Confirmation prompt appears before replacing editor content; Cancel leaves buffer intact | Live browser UI check |
| E01-REQ-11 | Call `importCarouselDraft` with valid payload + `slides` | New draft saved with `source: 'imported'` and preserved `slides`; invalid root throws | `node --test` |
| E01-REQ-12 | Save draft on `/`, navigate to `/auto`, hard reload | Draft appears identically with zero lost fields | Live browser reload check |
| E01-REQ-13 | Enter malformed JSON (`jsonError` non-null) | **Save** and **Save as New** disabled with inline fix/repair hint | Live browser UI check |

Verify: Run `node --test`, `npx tsc --noEmit`, `npm run lint`, and `npm run build` in `carousel-maker-ui` (all exit `0`); in live preview save a draft on `/`, open it on `/auto`, hard-reload, confirm all fields match, and verify exported PNG/ZIP contains no library UI chrome.

## References

- parent — `_bmad-output/initiative-carousel-studio-mvp/tickets/epic-saved-drafts-library/epic-saved-drafts-library.md`, section Requirements
- design — `carousel-maker-ui/DESIGN.md`
- styles — `carousel-maker-ui/src/index.css`, `carousel-maker-ui/src/styles/publish-modal.css`
- code — `carousel-maker-ui/src/App.tsx`, `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx`, `carousel-maker-ui/src/components/EditorPanel.tsx`, `carousel-maker-ui/src/types/carousel.ts`

## Notes

- Decision: 2026-12-25 — `IndexedDB` behind an async `DraftRepository` interface (in-memory test adapter); no third-party UI library required for `E01`.
- Decision: 2026-12-25 — Standard guardrails locked: disable Save/Save as New on `jsonError`, and confirm unsaved changes on open draft, preset switch, `/auto` **Clear**, and `/auto` **Generate JSON**.
