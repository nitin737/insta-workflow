---
id: 3
type: story
title: "Non-repo SlideBlock v2 archetypes (STEP_CODE, VS_TABLE, HOOK_STAT)"
parent: "epic-studio-parity-and-ai"
covers: ["REQ-11", "REQ-12", "REQ-13", "REQ-14"]
okrs: ["OKR-3"]
invariants: ["INV-2", "INV-3", "INV-4"]
context:
  - carousel-maker-ui/DESIGN.md
  - insta-api/src/main/java/com/instaworkflow/api/dto/SlideBlock.java
  - insta-api/src/main/java/com/instaworkflow/api/service/CodeValidationService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/ReelStoryboardService.java
  - renderer/src/renderer/renderTemplate.tsx
  - renderer/src/server.test.ts
  - carousel-maker-ui/src/types/carousel.ts
  - carousel-maker-ui/src/utils/slideBlockAdapter.ts
  - carousel-maker-ui/src/components/Slides/SlideBlockRenderer.tsx
  - carousel-maker-ui/src/components/TabbedSlideEditor.tsx
  - _bmad-output/epic-studio-parity-and-ai/arch-epic-contracts/contract.yaml
after: [2]
refined: true
hitl: false
risk: medium
---

# Non-repo SlideBlock v2 archetypes (STEP_CODE, VS_TABLE, HOOK_STAT)

## Description

Add three focused slide archetypes across `insta-api`, `renderer`, and `carousel-maker-ui` so `TUTORIAL`, `COMPARISON`, and `LISTICLE` decks stop repeating `CODE_DIFF` and `DEEP_DIVE_GRID`.

- **`STEP_CODE`:** Numbered tutorial step (`1..10`) with one code block (`<= 14` lines), no forced Before/After split.
- **`VS_TABLE`:** Structured side-by-side A vs B comparison (`1..6` rows) with optional winner badge and verdict.
- **`HOOK_STAT`:** Punchy cover or mid-deck metric/quote callout (`variant: "stat" | "quote"`, `value <= 140` chars).

## Requirements

- **REQ-11 (OKR-3) — `SlideBlock` v2 schema parity:** `SlideBlock.java`, `carousel-maker-ui/src/types/carousel.ts`, and `renderer/src/renderer/renderTemplate.tsx` (`TYPE_TO_TEMPLATE`) shall implement `STEP_CODE`, `VS_TABLE`, and `HOOK_STAT` matching `contract.yaml` fields and bounds (`stepNumber 1..10`, `rows 1..6`, `value <= 140`).
- **REQ-12 (OKR-3) — Backend sanitization & storyboard support:** `CodeValidationService` shall expose a single-block sanitize helper handling `CODE_DIFF`, `QUICKSTART_CTA`, and `STEP_CODE` (fence-stripping, delimiter warning, `gofmt` for Go), and `ReelStoryboardService` shall handle all 3 new types in `sanitizeSlideBlock`, `extractHeadline`, `extractCode`, and `extractLanguage`.
- **REQ-13 (OKR-3) — Renderer & Studio templates:** `renderer` shall render `step-code`, `vs-table`, and `hook-stat` forwarding `slideNumber`, `totalSlides`, `footerAction`, and `brand`; `carousel-maker-ui` shall wire all 3 components into `SlideBlockRenderer`, `slideBlockAdapter.ts`, and `TabbedSlideEditor`, replacing hardcoded `"6 SlideBlock"` copy in `SlideStripBar.tsx` and `App.tsx`.
- **REQ-14 (OKR-3) — Prompt updates:** `deck-tutorial-prompt.st`, `deck-comparison-prompt.st`, and `deck-listicle-prompt.st` shall document the new archetypes and enforce overflow density bounds (`STEP_CODE.code <= 14` lines, `VS_TABLE.rows <= 6`, `HOOK_STAT.value <= 140`).

## Invariants & Boundaries

- Binding invariants: `INV-2`, `INV-3`, `INV-4` (new templates must inherit header logo, bundled `.woff2` fonts, `bgStyle`, and `SINGLE_IMAGE`/`STORY` CTA rules from S2).
- Must not change: Existing 6 `SlideBlock` schemas, historical `jobs.carousel_json` deserialization, or Flyway schema.
- Doc sync: Update `docs/specs/automation_spec.md` with the 3 new `SlideBlock` types.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| REQ-11, REQ-12 | `STEP_CODE` with markdown-fenced Go code | Fences stripped, Go formatted if `gofmt` available, Jackson round-trips `type: "STEP_CODE"` | `insta-api` `fastTest --offline` |
| REQ-12 | `ReelStoryboardService` repurposing deck with `STEP_CODE`, `VS_TABLE`, `HOOK_STAT` | Extracts headline/code/language without dropping slides or throwing | `insta-api` `fastTest --offline` |
| REQ-13 | `POST /render` for each new block (`carousel`, `single`, `story`) | Renders `1 / 1` counter on `single`/`story`, empty CTA on `story`, header logo when supplied | `renderer` `npm test` |
| REQ-13, REQ-14 | Edit all 3 new blocks in Studio `TabbedSlideEditor` | Live preview updates with zero overflow badges and matches SSR preview | Studio check + `npm test` + `npm run lint` |

Verify: Run `.\gradlew.bat fastTest --offline`, `renderer` `npm test`, and `carousel-maker-ui` `npm test && npm run lint && npm run typecheck && npm run build`, then load a sample deck containing `STEP_CODE`, `VS_TABLE`, and `HOOK_STAT` in Studio and compare against SSR preview.

## References

- parent — `_bmad-output/epic-studio-parity-and-ai/epic-studio-parity-and-ai.md`, section Requirements
- design — `carousel-maker-ui/DESIGN.md`
- architecture — `_bmad-output/epic-studio-parity-and-ai/arch-epic-contracts/arch-epic-contracts.md` (`AD-6`)
- contract — `_bmad-output/epic-studio-parity-and-ai/arch-epic-contracts/contract.yaml`
