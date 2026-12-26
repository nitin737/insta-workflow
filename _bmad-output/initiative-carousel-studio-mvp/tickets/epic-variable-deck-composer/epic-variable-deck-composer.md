---
type: epic
title: "Variable-length deck and layout composer"
parent: "initiative-carousel-studio-mvp"
covers: ["CAP-4"]
okrs: ["OKR-4"]
invariants: ["INV-1", "INV-2", "INV-4", "INV-5"]
sources:
  - _bmad-output/initiative-carousel-studio-mvp/initiative-carousel-studio-mvp.md
  - _bmad-output/initiative-carousel-studio-mvp/mockups/carousel-studio-mvp-prototype.html
  - insta-api/src/main/java/com/instaworkflow/api/dto/SlideBlock.java
  - carousel-maker-ui/src/types/carousel.ts
  - carousel-maker-ui/src/services/instaApi.ts
  - carousel-maker-ui/src/components/Slides/SlideWrapper.tsx
  - carousel-maker-ui/src/utils/exportCarousel.ts
companions:
  - carousel-maker-ui/DESIGN.md
  - _bmad-output/initiative-carousel-studio-mvp/mockups/carousel-studio-mvp-prototype.html
after:
  - epic-saved-drafts-library
  - epic-reusable-brand-kits
refined: true
risk: medium
---

# Variable-length deck and layout composer

## Description

Creators add, remove, duplicate, reorder, preview, and export variable-length carousels using `insta-api`'s 6 polymorphic `SlideBlock` types (`REPO_HERO`, `PAIN_CURE`, `CODE_DIFF`, `DEEP_DIVE_GRID`, `DIAGRAM`, `QUICKSTART_CTA`) while keeping legacy 5-slide JSON (`slide1`–`slide5`) backwards-compatible. Establishes the unified slide schema and `slides[]` payload validation consumed when `E04` reopens job JSON in Studio.

## Outcome

Creators are no longer locked to 5 fixed slides and can compose, reorder, preview, and export variable-length branded carousels across all 6 layout types with zero editor chrome in exported artifacts.

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-4 | Supported carousel slide count and polymorphic layout editing | Fixed 5-slide schema (`Slide1`–`Slide5`) | Add/remove/duplicate/reorder variable-length slides | All 6 `SlideBlock` types (`REPO_HERO`, `PAIN_CURE`, `CODE_DIFF`, `DEEP_DIVE_GRID`, `DIAGRAM`, `QUICKSTART_CTA`) editable & previewed | Full ZIP/PDF/PNG export + backwards compatibility for legacy `slide1`–`slide5` JSON | Unit tests (`node --test`) + export dimension checks | S1, S2 |

## Invariants

- **INV-1 — Existing Studio & API compatibility:** `carousel-maker-ui` shall keep existing routes (`/`, `/auto`, `/queue`), legacy 5-slide JSON (`slide1`–`slide5`), `1:1`/`4:5` export behavior, and `insta-api` endpoint contracts backwards-compatible.
- **INV-2 — Export fidelity:** Exported PNG, `.zip`, `PDF`, and direct Studio upload outputs shall never include preview-only editor chrome, drag handles, or overflow badges.
- **INV-4 — Credential and tenant boundary:** `carousel-maker-ui` shall not store Meta/Cloudinary/Gemini secrets or invent auth flows while `auth-service` JWT wiring in `insta-api` remains pending.
- **INV-5 — Graceful backend degradation:** IF `insta-api` is unreachable or returns non-2xx/SSE errors, THEN `carousel-maker-ui` shall surface actionable inline errors without overwriting or discarding locally saved drafts or brand kits.

## Requirements

- **E03-REQ-01 — Unified `SlideBlock` TypeScript schema:** The Studio types module shall define a discriminated union covering all 6 `SlideBlock` records from `insta-api` (`REPO_HERO`, `PAIN_CURE`, `CODE_DIFF`, `DEEP_DIVE_GRID`, `DIAGRAM`, `QUICKSTART_CTA`) and extend `CarouselData` with optional `slides?: SlideBlock[]`.
- **E03-REQ-02 — Legacy 5-slide adapter (`INV-1`):** WHEN a preset, saved draft, or API payload supplies legacy `slide1`–`slide5` without `slides[]`, a pure adapter shall map them losslessly into `SlideBlock[]` and serialize cleanly back without breaking existing presets or exports.
- **E03-REQ-03 — Polymorphic renderers & Brand Kit tokens (`E02`):** Classic Studio shall render all 6 `SlideBlock` types (including inline SVG nodes/edges for `DIAGRAM`) at `1080×1080` (`1:1`) and `1080×1350` (`4:5`), inheriting active `BrandKitTokens` from `E02`.
- **E03-REQ-04 — Context-aware inspector:** WHEN a creator selects any slide, the right-hand inspector shall show editing controls matching that slide's `SlideBlock` type with live preview binding and character/safe-zone overflow feedback.
- **E03-REQ-05 — Variable-length API payload validation (`E04`):** `validateGeneratedCarouselPayload` in `instaApi.ts` shall accept either legacy `slide1`–`slide5` objects or a non-empty valid `slides[]` array, rejecting empty or unrecognized payloads with `InstaApiError('INVALID_RESPONSE')`.
- **E03-REQ-06 — Add, duplicate, and guarded delete:** Creators shall add any of the 6 `SlideBlock` types via an **Add Slide** modal picker, duplicate any slide into the next position, and delete slides while disabling deletion when only 1 slide remains.
- **E03-REQ-07 — Reorder via drag-and-drop & accessible controls:** Creators shall reorder slides via HTML5 drag-and-drop on the slide strip AND via accessible `‹ / ›` (or `Move Up / Down`) button controls, preserving active selection on the moved slide.
- **E03-REQ-08 (OKR-4) — Chrome-free variable-length exports & upload cap guard:** PNG, `.zip`, and `PDF` exports shall iterate `1..deck.length` dynamically with zero drag handles, safe-zone dashes, `+` tiles, or overflow badges (`INV-2`); IF direct Studio upload is attempted with `> MAX_UPLOAD_SLIDES` (`10`) slides, THEN the UI shall warn inline and block upload without discarding the deck.
- **E03-REQ-09 — Empty, loading, and malformed-JSON recovery states:** The composer shall render explicit empty-deck starter cards, loading shimmers, and inline recovery banners preserving the last valid deck when invalid JSON is imported (`INV-5`).

## Story Coverage Matrix

| Story | Chunky Vertical Slice | Requirements Covered | Binding Invariants | OKRs Moved |
| --- | --- | --- | --- | --- |
| **S1** | Unified `SlideBlock` schema, legacy 5-slide adapter, 6-layout renderer/inspector inheriting `E02` Brand Kit tokens & `instaApi` `slides[]` validation | E03-REQ-01, E03-REQ-02, E03-REQ-03, E03-REQ-04, E03-REQ-05 | INV-1, INV-2, INV-4, INV-5 | OKR-4 |
| **S2** | Reorderable variable-length slide strip, add/duplicate/delete controls, chrome-free `1..N` exports, `MAX_UPLOAD_SLIDES = 10` guard & edge states | E03-REQ-06, E03-REQ-07, E03-REQ-08, E03-REQ-09 | INV-1, INV-2, INV-5 | OKR-4 |

## Done when

- Creators can add, remove, duplicate, and reorder slides across all 6 `SlideBlock` types with full PNG/ZIP/PDF export and zero drag/editor chrome in captured outputs (`OKR-4`, `INV-2`).
- Legacy 5-slide (`slide1`–`slide5`) presets and payloads continue to load, preview, and export unchanged (`INV-1`).
- Direct Studio upload warns cleanly above `MAX_UPLOAD_SLIDES = 10` without losing slides.
- Unified slide schema and `validateGeneratedCarouselPayload` `slides[]` support are ready for `E04`.
- `node --test`, `npx tsc --noEmit`, `npm run lint`, and `npm run build` pass in `carousel-maker-ui`.

## Boundaries

- Non-goal: Changing `SlideBlock.java` wire contract or lifting `MAX_UPLOAD_SLIDES = 10` in `insta-api`.
- Non-goal: Real-time collaborative slide editing.
- Touch point: `insta-api/src/main/java/com/instaworkflow/api/dto/SlideBlock.java` — authoritative schema reference.
- Touch point: `epic-saved-drafts-library` (`1.1`) and `epic-reusable-brand-kits` (`2.1`).

## References

- parent — `_bmad-output/initiative-carousel-studio-mvp/initiative-carousel-studio-mvp.md`, section Capabilities
- companion — `carousel-maker-ui/DESIGN.md`
- design — `_bmad-output/initiative-carousel-studio-mvp/mockups/carousel-studio-mvp-prototype.html` (`E03` surface)
- code — `insta-api/src/main/java/com/instaworkflow/api/dto/SlideBlock.java`
- code — `carousel-maker-ui/src/utils/exportCarousel.ts`
- code — `carousel-maker-ui/src/services/instaApi.ts`

## Notes

- Decision: 2026-12-25 — Keep `MAX_UPLOAD_SLIDES = 10` on direct Studio upload with an inline warning when a deck exceeds 10 slides, while allowing `1..N` slides in ZIP/PDF exports (preserves `insta-api` contract without backend changes).
- Decision: 2026-12-25 — Interactive HTML mockup approved (`_bmad-output/initiative-carousel-studio-mvp/mockups/carousel-studio-mvp-prototype.html`, `E03` surface) and studio-shell tokens added to `carousel-maker-ui/DESIGN.md` (`0.2.0-alpha`).
- Decision: 2026-12-25 — Refined without separate `prd-epic` / `arch-epic` (settled by `SlideBlock.java`, approved prototype, and `DESIGN.md`); approved `S1 → S2` split.
- Decision: 2026-12-25 — Approved thin as part of `initiative-carousel-studio-mvp`.
