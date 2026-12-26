---
id: 1
type: story
title: "Unified SlideBlock schema, legacy 5-slide adapter, and 6-layout renderer/inspector"
parent: "epic-variable-deck-composer"
covers: ["E03-REQ-01", "E03-REQ-02", "E03-REQ-03", "E03-REQ-04", "E03-REQ-05"]
okrs: ["OKR-4"]
invariants: ["INV-1", "INV-2", "INV-4", "INV-5"]
context:
  - carousel-maker-ui/DESIGN.md
  - _bmad-output/initiative-carousel-studio-mvp/mockups/carousel-studio-mvp-prototype.html
  - insta-api/src/main/java/com/instaworkflow/api/dto/SlideBlock.java
  - carousel-maker-ui/src/types/carousel.ts
  - carousel-maker-ui/src/services/instaApi.ts
  - carousel-maker-ui/src/components/Slides/SlideWrapper.tsx
after: ["1.1", "2.1"]
refined: true
hitl: false
risk: medium
---

# Unified SlideBlock schema, legacy 5-slide adapter, and 6-layout renderer/inspector

## Description

Replaces the fixed 5-slide ceiling with a unified polymorphic `SlideBlock` schema matching `insta-api`, while preserving existing 5-slide presets and API responses.

- **Unified schema & adapter:** Defines TypeScript discriminated union types matching `SlideBlock.java`, extends `CarouselData` with optional `slides?: SlideBlock[]`, and adds a lossless adapter for legacy `slide1`–`slide5` JSON.
- **Renderers & inspector:** Renders all 6 layouts (including inline SVG `DIAGRAM`) using active `BrandKitTokens` from `E02` and pairs each selected slide with a context-aware inspector.
- **API readiness (`E04`):** Updates `validateGeneratedCarouselPayload` in `instaApi.ts` to accept non-empty `slides[]` payloads alongside legacy `slide1`–`slide5`.

## Requirements

- **E03-REQ-01 — Unified `SlideBlock` union:** `carousel-maker-ui/src/types/carousel.ts` shall export a discriminated union matching all 6 `SlideBlock.java` records (`REPO_HERO`, `PAIN_CURE`, `CODE_DIFF`, `DEEP_DIVE_GRID`, `DIAGRAM`, `QUICKSTART_CTA`) and add optional `slides?: SlideBlock[]` to `CarouselData`.
- **E03-REQ-02 — Legacy 5-slide adapter:** WHEN a preset, draft, or API payload supplies `slide1`–`slide5` without `slides[]`, the pure adapter shall convert it losslessly into `SlideBlock[]` and preserve round-trip compatibility with legacy 5-slide serialization.
- **E03-REQ-03 — Polymorphic renderers & Brand Kit tokens:** Studio shall render all 6 `SlideBlock` types (including inline SVG nodes/edges for `DIAGRAM`) in both `1:1` (`1080×1080`) and `4:5` (`1080×1350`) modes, applying active `BrandKitTokens` from `E02`.
- **E03-REQ-04 — Context-aware inspector:** WHEN a creator selects any slide, the inspector shall display editable fields matching that slide's `SlideBlock` type and reflect edits live in the preview with safe-zone overflow status.
- **E03-REQ-05 — Variable-length API validation:** WHEN `validateGeneratedCarouselPayload` receives a payload containing a non-empty valid `slides[]` array (with or without `slide1`–`slide5`), it shall accept it without throwing.
- **E03-REQ-05 — Reject empty/invalid payloads:** IF `validateGeneratedCarouselPayload` receives neither valid `slide1`–`slide5` objects nor a non-empty valid `slides[]` array, THEN it shall throw `InstaApiError` with code `'INVALID_RESPONSE'`.

## Invariants & Boundaries

- Binding invariants: `INV-1` (legacy 5-slide & route compatibility), `INV-2` (export fidelity, zero editor chrome), `INV-4` (no secrets or cloud auth), `INV-5` (graceful backend degradation)
- Must not change: `SlideBlock.java` wire contract in `insta-api` or existing `slide1`–`slide5` preset files.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E03-REQ-01 / E03-REQ-02 | Convert legacy 5-slide preset JSON via adapter | Yields 5 typed `SlideBlock` entries with all fields preserved | `node --test` |
| E03-REQ-03 | Render 6-slide deck with `DIAGRAM` in `1:1` and `4:5` | All 6 layouts render cleanly with active Brand Kit accent/bg/font | Browser visual check |
| E03-REQ-04 | Edit `bigTitle`, `afterCode`, and `DIAGRAM` `caption` in inspector | Live slide preview updates immediately; long title triggers overflow badge | Browser check |
| E03-REQ-05 | Pass `{ slides: [{ type: "DIAGRAM", ... }] }` and `{ slides: [] }` | Non-empty `slides[]` passes; empty array throws `InstaApiError('INVALID_RESPONSE')` | `node --test` |

Verify: Open Studio with a legacy 5-slide preset and a 6-slide variable deck containing `DIAGRAM`, switch Brand Kits and aspect ratios (`1:1`/`4:5`), edit fields in the inspector, and run `node --test` covering the adapter and `validateGeneratedCarouselPayload`.

## References

- parent — `_bmad-output/initiative-carousel-studio-mvp/tickets/epic-variable-deck-composer/epic-variable-deck-composer.md`, section Requirements
- design — `carousel-maker-ui/DESIGN.md`, section Components
- design — `_bmad-output/initiative-carousel-studio-mvp/mockups/carousel-studio-mvp-prototype.html` (`E03` surface)
- code — `insta-api/src/main/java/com/instaworkflow/api/dto/SlideBlock.java`
- code — `carousel-maker-ui/src/services/instaApi.ts`
