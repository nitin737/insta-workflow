---
title: "Unified SlideBlock schema, legacy 5-slide adapter, and 6-layout renderer/inspector"
ticket: "1"
status: built
interactive: true
review: "medium"
baseline_revision: "f3e39e2633b83ba163f2229191688b6ea488"
---

# Unified SlideBlock schema, legacy 5-slide adapter, and 6-layout renderer/inspector — Result

## Verification & AC Proof

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E03-REQ-01 | `carousel-maker-ui/src/types/carousel.ts` (`SlideBlock`, `SlideBlockType`, `DiagramNode`, `DiagramEdge`, `CarouselData.slides?: SlideBlock[]`) | `node --test` (`slideBlockAdapter.test.ts`); `tsc --noEmit` | Discriminated union matches all 6 `SlideBlock.java` records (`REPO_HERO`, `PAIN_CURE`, `CODE_DIFF`, `DEEP_DIVE_GRID`, `DIAGRAM`, `QUICKSTART_CTA`) with optional `slideNumber`/`totalSlides` on `BaseSlideProps`. |
| E03-REQ-02 | `carousel-maker-ui/src/utils/slideBlockAdapter.ts` (`legacyCarouselToSlideBlocks`, `slideBlocksToLegacyCarousel`, `updateSlideBlockAt`, `hasVariableSlides`, `resolveDeckSlides`) | `node --test` (lossless round-trip, unknown field preservation, Jackson `null`s, mixed invalid `slides[]` fallback) | Legacy `slide1`–`slide5` presets convert losslessly to 5 typed `SlideBlock` entries and serialize back identically without adding `slides[]`; non-canonical decks retain `slides[]`. |
| E03-REQ-03 | `carousel-maker-ui/src/components/Slides/DiagramSlide.tsx`, `SlideBlockRenderer.tsx`, `Slide1.tsx`..`Slide5.tsx`, `src/styles/slide-blocks.css`, `App.tsx`, `AutoGeneratorPage.tsx` | Live Chrome CDP (`VARIABLE_6_SLIDE_STATE`, `RATIO_4_5`, `DIAGRAM_BRANDED`) | All 6 layouts (including spacious 2×2 inline SVG `DIAGRAM` with self-loop arcs, duplicate-ID safety, `useId()` markers, and `FONT_PAIR_OPTIONS`/`bgHex` inheritance) render at `1:1` and `4:5` with `:root` untouched (`#0b0f19`). |
| E03-REQ-04 | `carousel-maker-ui/src/components/TabbedSlideEditor.tsx`, `DiagramSlideForm.tsx`, `EditorPanel.tsx` | Live Chrome CDP (`LIVE_EDITS`, `CLAMPED_AFTER_SWITCH`) | Inspector dynamically renders variable tabs (`S1..SN` with block short labels), `DiagramSlideForm` for `DIAGRAM`, live updates to `#slide-1` & `#slide-5`, and safe clamping/ARIA state when switching 6→5. |
| E03-REQ-05 | `carousel-maker-ui/src/services/instaApi.ts` (`validateGeneratedCarouselPayload`) + `isValidSlideBlockArray` | `node --test` (`instaApi.test.ts` + `slideBlockAdapter.test.ts`) | Accepts non-empty valid `slides[]` (including Jackson `null` optional fields) with or without `slide1`–`slide5`; rejects empty arrays, malformed scalars, and unknown types with `InstaApiError('INVALID_RESPONSE')`. |
| INV-1 / INV-2 / INV-4 / INV-5 | `App.tsx`, `AutoGeneratorPage.tsx`, `DiagramSlide.tsx`, `slideBlockAdapter.ts` | Live Chrome CDP (`LEGACY_STATE`, `leakInDiagram: false`) | Existing `slide1`–`slide5` presets untouched; `PublishToInstagramAction` receives `totalSlides={effectiveTotalSlides}` on both `/` and `/#/auto`; empty diagram frame contains zero editor instructions inside `#slide-N`. |

## Verification Commands

- `node --test` (in `carousel-maker-ui`): exited `0` (`112 pass, 0 fail, 30 suites`)
- `tsc --noEmit` (in `carousel-maker-ui`): exited `0`
- `npm run lint` (`oxlint`, in `carousel-maker-ui`): exited `0` (`0 warnings and 0 errors`, 49 files)
- `npm run build` (`vite build`, in `carousel-maker-ui`): exited `0` (`558ms`)
- Live headless Chrome CDP (`verify_slideblocks_3_1_cdp.mjs` against `vite preview`, handling unsaved-changes confirm dialog & offline API intercept): exited `0`, `LIVE_CDP_3_1=PASS`, `0` console errors, `0` page errors

## Review

- **Level:** `medium` (fresh read-only `research` subagent; session model fallback — no custom `review_model` configured).
- **Initial verdict:** `BLOCK` (3 `[HIGH]`, 4 `[MEDIUM]`, 2 `[LOW]`). All `[HIGH]`, `[MEDIUM]`, and key `[LOW]` findings were fixed in one pass and re-verified:
  1. `[HIGH]` Passed `totalSlides={effectiveTotalSlides}` to `<PublishToInstagramAction />` on both `/` and `/#/auto` so publishing 6+ slide decks never drops slides.
  2. `[HIGH]` Tightened `hasVariableSlides(data)` to require `isValidSlideBlockArray(data.slides)` and removed filtered-index mismatch in `resolveDeckSlides`, preventing empty deck rendering or wrong-index overwrites on invalid/mixed `slides[]`.
  3. `[HIGH]` Widened `activeSlideTab` to `number`, clamped `safeLegacyTab` + `effectiveActiveSlide` inside `TabbedSlideEditor`, `App.tsx`, and `AutoGeneratorPage.tsx`, and reset/clamped tab & slide indices on draft open, JSON edit, and JSON repair.
  4. `[MEDIUM]` Updated `isValidSlideBlock` to allow Jackson `null` on optional fields while strictly validating scalar/array types matching `SlideBlock.java` (keeping `DiagramNode.{id,label}` and `DiagramEdge.{from,to}` non-null).
  5. `[MEDIUM]` Updated `DiagramSlide` to inherit `BrandKitTokens.fontPair` (via `FONT_PAIR_OPTIONS`) and `bgHex` for edge pill fill, use a spacious 2×2 grid for 4 nodes, truncate long SVG labels safely, and render self-loop edges as arcs above the node.
  6. `[MEDIUM]` Used `key={\`${item.node.id}-${idx}\`}` and first-wins `byId` lookup in `DiagramSlide` for duplicate node ID safety.
  7. `[MEDIUM]` Mirrored variable-deck `SlideBlockRenderer` + `effectiveTotalSlides` rendering/exports/publish on `/#/auto` (`AutoGeneratorPage.tsx`).
  8. `[LOW]` Used sanitized `useId()` for SVG `<marker id>`, removed editor prompt text from empty `#slide-N` diagram box (`INV-2`), and updated `resolveBaseFileName` / `defaultPublishTopic` to inspect `deckSlides` `REPO_HERO` when `slide1` is absent.
- **Deferred / follow-up:**
  - Exposing `language` input in `renderSlide3Form` / `renderSlide5Form` and forwarding to `<CodeBlock />` (currently only `go`, `bash`, `python` grammars registered in `CodeBlock.tsx`).
  - Reorderable slide strip, **Add Slide** picker, duplicate/delete controls, and `MAX_UPLOAD_SLIDES = 10` upload cap guard belong to **Story `3.2`**.
