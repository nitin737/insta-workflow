---
type: epic
title: "Saved drafts and carousel library"
parent: "initiative-carousel-studio-mvp"
covers: ["CAP-1"]
okrs: ["OKR-1"]
invariants: ["INV-1", "INV-2", "INV-4", "INV-5"]
sources:
  - _bmad-output/initiative-carousel-studio-mvp/initiative-carousel-studio-mvp.md
  - carousel-maker-ui/src/App.tsx
  - carousel-maker-ui/src/pages/AutoGeneratorPage.tsx
  - carousel-maker-ui/src/utils/slideFormHelpers.ts
  - carousel-maker-ui/src/utils/slideHelpers.ts
  - carousel-maker-ui/src/types/carousel.ts
companions:
  - carousel-maker-ui/DESIGN.md
after: []
refined: true
risk: low
---

# Saved drafts and carousel library

## Description

Creators save, name, search, duplicate, reopen, and delete multiple carousel drafts across Classic Studio (`/`) and Auto-Generate (`/auto`) using browser-local storage without overwriting active work. Exposes the shared `CarouselDraft` persistence schema (brand-kit slot, variable-length deck pass-through, and draft import helper) consumed by `E02`, `E03`, and `E04`.

## Outcome

Creators can keep, search, duplicate, and reopen multiple named drafts locally across reloads and preset switches with zero lost work.

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-1 | Persisted carousel drafts usable without overwriting active work | `1` draft per route in `localStorage` | Save/reopen/delete multiple named drafts locally | Search, duplicate, and metadata (topic, pillar, tone, ratio) across `/` and `/auto` | Zero data loss across reloads and preset switches (verified by unit + browser tests) | Automated unit tests (`node --test`) + live browser reload check | S1, S2 |

## Invariants

- **INV-1 — Existing Studio & API compatibility:** `carousel-maker-ui` shall keep existing routes (`/`, `/auto`, `/queue`), legacy 5-slide JSON (`slide1`–`slide5`), `1:1`/`4:5` export behavior, and `insta-api` endpoint contracts backwards-compatible.
- **INV-2 — Export fidelity:** Exported PNG, `.zip`, `PDF`, and direct Studio upload outputs shall never include preview-only editor chrome, drag handles, or overflow badges.
- **INV-4 — Credential and tenant boundary:** `carousel-maker-ui` shall not store Meta/Cloudinary/Gemini secrets or invent auth flows while `auth-service` JWT wiring in `insta-api` remains pending.
- **INV-5 — Graceful backend degradation:** IF `insta-api` is unreachable or returns non-2xx/SSE errors, THEN `carousel-maker-ui` shall surface actionable inline errors without overwriting or discarding locally saved drafts or brand kits.

## Requirements

- **E01-REQ-01 — Save new named draft:** WHEN a creator saves the active valid carousel on `/` or `/auto` as a new draft, the Draft Library `IndexedDB` store shall persist a `CarouselDraft` record containing `version`, unique `id`, trimmed `name`, `source` (`classic` | `auto` | `imported`), `topic`, optional `pillar` and `tone`, `aspectRatio`, `handle`, `headerTheme`, optional `customFileName`, nullable `brandKitId` (`E02` slot), `data` (`CarouselData` preserving optional polymorphic `slides` for `E03`), `createdAt`, and `updatedAt`.
- **E01-REQ-02 — Update active draft:** WHEN a creator saves while an existing valid draft is active on `/` or `/auto`, the Draft Library `IndexedDB` store shall update that draft's payload, metadata, and `updatedAt` timestamp in place (preserving existing `pillar`/`tone` when saving from `/`) without creating a duplicate entry, while offering **Save as New** to create a separate draft.
- **E01-REQ-13 — Invalid JSON save guard:** WHILE `jsonError` is non-null on `/` or `/auto`, the UI shall disable **Save** and **Save as New** with an inline hint to fix or auto-repair JSON before saving.
- **E01-REQ-03 — Reopen saved draft:** WHEN a creator opens a saved draft from `/` or `/auto`, the active workspace shall restore its `data`, `aspectRatio`, `handle`, `headerTheme`, `customFileName`, `hashtagsText` (on `/`), `pillar`/`tone` (on `/auto`), and JSON/Form preview state, marking that draft as active.
- **E01-REQ-04 — Duplicate draft:** WHEN a creator duplicates a saved draft, the Draft Library store shall append a new record with a unique `id`, `<name> (Copy)` label, identical content/metadata, and fresh `createdAt`/`updatedAt` timestamps without modifying the source draft.
- **E01-REQ-05 — Rename draft:** WHEN a creator submits a new name for a saved draft, the Draft Library store shall persist the trimmed name and updated `updatedAt` timestamp, and IF the name is blank or whitespace-only, THEN it shall reject the rename with an inline validation message leaving the existing name unchanged.
- **E01-REQ-06 — Delete draft:** WHEN a creator confirms deletion of a saved draft, the Draft Library store shall remove only that record; IF the deleted draft was currently active, THEN the editor shall clear its active-draft reference while keeping the current on-screen canvas content intact.
- **E01-REQ-07 — Search and sort library:** WHEN the Draft Library view renders, it shall list drafts sorted by `updatedAt` descending and filter case-insensitively across `name`, `topic`, `pillar`, and `tone`, showing a clear empty state when zero drafts match or exist.
- **E01-REQ-08 — Legacy key compatibility & corrupt/unavailable-store recovery:** Existing `localStorage` keys (`carousel-maker-ui:jsonInput`, `carousel-maker-ui:auto:jsonInput`, and sibling keys) shall continue loading unchanged on startup; IF `IndexedDB` is unavailable, blocked, or returns malformed draft records, THEN the UI shall surface an inline recovery error without crashing or silently wiping saved data until the creator explicitly resets it.
- **E01-REQ-09 — Storage failure guard:** IF an `IndexedDB` write throws a quota, transaction abort, or access error (`QuotaExceededError` or equivalent), THEN the Draft Library store shall abort the transaction, preserve previously persisted drafts and the active editor content, and display an actionable inline error.
- **E01-REQ-10 — Unsaved-changes guard:** WHEN a creator opens a different draft, switches presets on `/`, clicks **Clear** on `/auto`, or clicks **Generate JSON** on `/auto` while the current workspace has unsaved changes differing from the active saved draft (or preset baseline), the UI shall prompt for confirmation before replacing the editor content.
- **E01-REQ-11 — Shared draft import contract (`E04`):** The Draft Library module shall export an async `importCarouselDraft` helper backed by the shared `DraftRepository` interface that validates and persists an externally supplied `CarouselData` payload (with optional `topic`, `pillar`, `tone`, `name`, `brandKitId`, and `slides`) as a new draft with `source: 'imported'`.
- **E01-REQ-12 (OKR-1) — Reload persistence across routes:** WHEN a creator saves, updates, duplicates, renames, or deletes a draft on `/` or `/auto` and reloads the page (or navigates between `/` and `/auto`), the Draft Library shall reflect the exact persisted state with zero lost fields.

## Story Coverage Matrix

| Story | Chunky Vertical Slice | Requirements Covered | Binding Invariants | OKRs Moved |
| --- | --- | --- | --- | --- |
| **S1** | Shared `IndexedDB` `CarouselDraft` repository, legacy/quota guards, import contract & Save/Update/Open UI on `/` and `/auto` | E01-REQ-01, E01-REQ-02, E01-REQ-03, E01-REQ-08, E01-REQ-09, E01-REQ-10, E01-REQ-11, E01-REQ-12, E01-REQ-13 | INV-1, INV-2, INV-4, INV-5 | OKR-1 |
| **S2** | Draft Library drawer/modal lifecycle: search, sort, rename, duplicate & delete with confirm | E01-REQ-04, E01-REQ-05, E01-REQ-06, E01-REQ-07, E01-REQ-12 | INV-1, INV-2, INV-5 | OKR-1 |

## Done when

- Creators can save, update, save-as-new, reopen, search, duplicate, rename, and delete multiple named drafts across `/` and `/auto` with zero data loss across reloads (`OKR-1`, `INV-1`, `INV-5`).
- Shared `CarouselDraft` schema reserves `brandKitId` (`E02`), passes through variable-length `slides` (`E03`), and exposes `importCarouselDraft` (`E04`).
- Quota failures and corrupt-store JSON trigger inline errors without crashing or silently wiping data (`INV-5`).
- Exported PNG, `.zip`, `PDF`, and direct upload captures remain free of library UI chrome (`INV-2`).
- `node --test`, `npx tsc --noEmit`, `npm run lint`, and `npm run build` pass in `carousel-maker-ui`.

## Boundaries

- Non-goal: PostgreSQL or server-side draft sync endpoints in `insta-api` (browser-local only per 2026-12-25 decision).
- Non-goal: Cloud collaboration, undo/redo history snapshots, or multi-tenant workspace login.
- Non-goal: Modifying `insta-api`, `renderer`, or `/queue` (`QueuePage.tsx`) in this epic (`E04` consumes `importCarouselDraft`).
- Touch point: `carousel-maker-ui/src/App.tsx` and `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx` — draft save/open controls wired into both routes.

## References

- parent — `_bmad-output/initiative-carousel-studio-mvp/initiative-carousel-studio-mvp.md`, section Capabilities
- companion — `carousel-maker-ui/DESIGN.md`
- code — `carousel-maker-ui/src/App.tsx`
- code — `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx`
- code — `carousel-maker-ui/src/utils/slideFormHelpers.ts`
- code — `carousel-maker-ui/src/utils/slideHelpers.ts`
- code — `carousel-maker-ui/src/types/carousel.ts`

## Notes

- Decision: 2026-12-25 — Browser-local persistence only; no PostgreSQL sync endpoints in `insta-api`.
- Decision: 2026-12-25 — Use `IndexedDB` behind an async `DraftRepository` interface (with an in-memory adapter for `node --test`) instead of `localStorage` so drafts scale cleanly without hitting the 5 MB `localStorage` quota and without using the silent `writeStorage` helpers in `App.tsx`/`AutoGeneratorPage.tsx`.
- Decision: 2026-12-25 — Standard editor guardrails: disable **Save** and **Save as New** while `jsonError` is active (`E01-REQ-13`, matching `PublishToInstagramAction`), and trigger unsaved-changes confirmation on opening another draft, switching presets, `/auto` **Clear**, and `/auto` **Generate JSON** (`E01-REQ-10`).
- Decision: 2026-12-25 — Approved thin as part of `initiative-carousel-studio-mvp`; UX mockups were reserved for `E02`, `E03`, and `E05` (not `E01`).
- Decision: 2026-12-25 — Sequencing `S1 → S2` (`S2 after = [1]`): `S1` establishes the shared `IndexedDB` `DraftRepository`, active-draft state, error guards, `importCarouselDraft`, and Save/Open entry points that `S2` extends with search/sort/rename/duplicate/delete.
- Assumption: Reuse existing `DESIGN.md` CSS variables and modal styling (`carousel-maker-ui/src/index.css` and `carousel-maker-ui/src/styles/publish-modal.css`) with no new third-party UI library required for `E01`.
- Note (code check 2026-12-25): `carousel-maker-ui/src/types/carousel.ts` has no `slides?` property yet (`S1` adds optional pass-through or preserves unknown keys), and `App.tsx` debounces `jsonInput` without an unmount flush (unlike `AutoGeneratorPage.tsx`).
