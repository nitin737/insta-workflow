---
id: 2
type: story
title: "Reorderable variable-length slide strip, add/duplicate/delete, and chrome-free exports"
parent: "epic-variable-deck-composer"
covers: ["E03-REQ-06", "E03-REQ-07", "E03-REQ-08", "E03-REQ-09"]
okrs: ["OKR-4"]
invariants: ["INV-1", "INV-2", "INV-5"]
context:
  - carousel-maker-ui/DESIGN.md
  - _bmad-output/initiative-carousel-studio-mvp/mockups/carousel-studio-mvp-prototype.html
  - carousel-maker-ui/src/utils/exportCarousel.ts
  - carousel-maker-ui/src/components/Slides/SlideWrapper.tsx
  - carousel-maker-ui/src/App.tsx
after: [1]
refined: true
hitl: false
risk: medium
---

# Reorderable variable-length slide strip, add/duplicate/delete, and chrome-free exports

## Description

Adds the interactive variable-length deck composer controls on top of `3.1`'s unified schema and connects dynamic `1..N` exports with clean editor-chrome isolation and upload-limit safety.

- **Deck manipulation:** Adds the **Add Slide** modal picker across all 6 `SlideBlock` types, duplicate-into-next-slot, guarded delete (`>= 1` slide), and drag-and-drop plus `‹ / ›` button reordering on the slide strip.
- **Export safety:** Exports `1..deck.length` PNG, `.zip`, and `PDF` outputs free of drag handles, dashed guides, and overflow badges (`INV-2`), while warning inline if direct Studio upload exceeds `MAX_UPLOAD_SLIDES` (`10`).
- **Recovery states:** Renders empty-deck starter cards, loading shimmers, and malformed-JSON inline errors that keep the last valid deck intact.

## Requirements

- **E03-REQ-06 — Add slide picker:** WHEN a creator picks any of the 6 `SlideBlock` types in the **Add Slide** modal, Studio shall append a valid initialized slide of that type and select it.
- **E03-REQ-06 — Duplicate slide:** WHEN a creator duplicates a slide, Studio shall insert a deep copy with a unique `id` immediately after the source slide and select the copy.
- **E03-REQ-06 — Guarded delete:** WHEN a creator deletes a slide while more than 1 slide exists, Studio shall remove only that slide; IF only 1 slide remains, THEN Studio shall disable deletion.
- **E03-REQ-07 — Drag & button reordering:** WHEN a creator reorders slides via drag-and-drop OR accessible `‹ / ›` (`Move Up / Down`) controls, Studio shall update the deck sequence and keep selection tracking the moved slide.
- **E03-REQ-08 (OKR-4) — Chrome-free dynamic export:** WHEN exporting PNG, `.zip`, or `PDF`, the exporter shall capture exactly `1..deck.length` slides with zero drag handles, safe-zone dashes, `+` tiles, or overflow badges.
- **E03-REQ-08 — Direct upload cap guard:** IF a creator attempts direct Studio upload with more than `MAX_UPLOAD_SLIDES` (`10`) slides, THEN Studio shall block upload, show an inline warning citing the 10-slide limit, and preserve the deck.
- **E03-REQ-09 — Empty, loading & malformed JSON recovery:** WHEN a deck is empty, loading, or fails JSON import validation, Studio shall render starter cards, skeleton shimmers, or an inline recovery banner preserving the last valid deck respectively.

## Invariants & Boundaries

- Binding invariants: `INV-1` (legacy 5-slide & route compatibility), `INV-2` (export fidelity, zero editor chrome), `INV-5` (graceful backend degradation)
- Must not change: `MAX_UPLOAD_SLIDES = 10` limit in `insta-api` or `instaApi.ts`.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E03-REQ-06 | Add `DIAGRAM`, duplicate slide 2, delete down to 1 slide | Slide appended/copied cleanly; delete disabled at 1 slide | `node --test` + browser check |
| E03-REQ-07 | Reorder slide 4 to slot 1 via drag and via `‹` button | Deck order updates; selection stays on moved slide | Browser check |
| E03-REQ-08 | Export `.zip` & `PDF` for a 6-slide deck | Exactly 6 slides exported at `1080×1080`/`1080×1350`, zero drag/overflow chrome | Unit test + visual export inspection |
| E03-REQ-08 | Trigger direct upload with 11 slides | Upload blocked with inline warning; all 11 slides remain intact | Unit test + browser check |
| E03-REQ-09 | Import malformed JSON while valid deck is loaded | Inline error shown; previous valid deck unchanged | Browser check |

Verify: Build a 6-slide deck via **Add Slide**, reorder with both drag-and-drop and arrow buttons, export ZIP/PDF confirming 6 chrome-free slides, and test the 11-slide direct-upload warning guard.

## References

- parent — `_bmad-output/initiative-carousel-studio-mvp/tickets/epic-variable-deck-composer/epic-variable-deck-composer.md`, section Requirements
- design — `carousel-maker-ui/DESIGN.md`, section Do's and Don'ts
- design — `_bmad-output/initiative-carousel-studio-mvp/mockups/carousel-studio-mvp-prototype.html` (`E03` surface)
- code — `carousel-maker-ui/src/utils/exportCarousel.ts`
