---
type: epic
title: "Variable-length deck and layout composer"
parent: "initiative-carousel-studio-mvp"
covers: ["CAP-4"]
okrs: ["OKR-4"]
invariants: ["INV-1", "INV-2", "INV-4", "INV-5"]
sources:
  - _bmad-output/initiative-carousel-studio-mvp/initiative-carousel-studio-mvp.md
  - insta-api/src/main/java/com/instaworkflow/api/dto/SlideBlock.java
companions:
  - carousel-maker-ui/DESIGN.md
after:
  - epic-saved-drafts-library
  - epic-reusable-brand-kits
refined: false
risk: medium
---

# Variable-length deck and layout composer

## Description

Creators add, remove, duplicate, reorder, preview, and export variable-length carousels using `insta-api`'s 6 polymorphic `SlideBlock` types (`REPO_HERO`, `PAIN_CURE`, `CODE_DIFF`, `DEEP_DIVE_GRID`, `DIAGRAM`, `QUICKSTART_CTA`) while keeping legacy 5-slide JSON (`slide1`–`slide5`) backwards-compatible. Establishes the unified slide schema consumed when `E04` reopens job JSON in Studio.

## Outcome

Creators are no longer locked to 5 fixed slides and can compose, reorder, preview, and export variable-length branded carousels across all 6 layout types.

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-4 | Supported carousel slide count and polymorphic layout editing | Fixed 5-slide schema (`Slide1`–`Slide5`) | Add/remove/duplicate/reorder variable-length slides | All 6 `SlideBlock` types (`REPO_HERO`, `PAIN_CURE`, `CODE_DIFF`, `DEEP_DIVE_GRID`, `DIAGRAM`, `QUICKSTART_CTA`) editable & previewed | Full ZIP/PDF/PNG export + backwards compatibility for legacy `slide1`–`slide5` JSON | Unit tests + export dimension checks | TBD at slicing |

## Invariants

- **INV-1 — Existing Studio & API compatibility:** `carousel-maker-ui` shall keep existing routes (`/`, `/auto`, `/queue`), legacy 5-slide JSON (`slide1`–`slide5`), `1:1`/`4:5` export behavior, and `insta-api` endpoint contracts backwards-compatible.
- **INV-2 — Export fidelity:** Exported PNG, `.zip`, `PDF`, and direct Studio upload outputs shall never include preview-only editor chrome, drag handles, or overflow badges.
- **INV-4 — Credential and tenant boundary:** `carousel-maker-ui` shall not store Meta/Cloudinary/Gemini secrets or invent auth flows while `auth-service` JWT wiring in `insta-api` remains pending.
- **INV-5 — Graceful backend degradation:** IF `insta-api` is unreachable or returns non-2xx/SSE errors, THEN `carousel-maker-ui` shall surface actionable inline errors without overwriting or discarding locally saved drafts or brand kits.

## Done when

- Creators can add, remove, duplicate, and reorder slides across all 6 `SlideBlock` types with full PNG/ZIP/PDF export and zero drag/editor chrome in captured outputs (`OKR-4`, `INV-2`).
- Legacy 5-slide (`slide1`–`slide5`) presets and payloads continue to load, preview, and export unchanged (`INV-1`).
- Unified slide schema is exported for `E04` job-reopen integration.
- `node --test`, `npx tsc --noEmit`, `npm run lint`, and `npm run build` pass in `carousel-maker-ui`.

## Boundaries

- Non-goal: Changing `SlideBlock` wire contract in `insta-api`.
- Non-goal: Real-time collaborative slide editing.
- Touch point: `insta-api/src/main/java/com/instaworkflow/api/dto/SlideBlock.java` — authoritative schema reference.
- Touch point: `epic-saved-drafts-library` (variable-length draft persistence) and `epic-reusable-brand-kits` (active branding tokens).

## References

- parent — `_bmad-output/initiative-carousel-studio-mvp/initiative-carousel-studio-mvp.md`, section Capabilities
- companion — `carousel-maker-ui/DESIGN.md`
- code — `insta-api/src/main/java/com/instaworkflow/api/dto/SlideBlock.java`

## Notes

- Decision: 2026-12-25 — Run Sally (`bmad-agent-ux-designer`) for mockups before refining/slicing this epic.
- Decision: 2026-12-25 — Interactive HTML mockup approved (`_bmad-output/initiative-carousel-studio-mvp/mockups/carousel-studio-mvp-prototype.html`, `E03` surface) and studio-shell tokens added to `carousel-maker-ui/DESIGN.md` (`0.2.0-alpha`); ready for Sofia (`bmad-agent-po`) to refine & slice.
- Decision: 2026-12-25 — Approved thin as part of `initiative-carousel-studio-mvp`.
