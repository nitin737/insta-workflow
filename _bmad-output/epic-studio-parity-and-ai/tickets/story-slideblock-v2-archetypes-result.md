---
title: "Non-repo SlideBlock v2 archetypes (STEP_CODE, VS_TABLE, HOOK_STAT)"
ticket: 3
status: built
interactive: true
review: medium
baseline_revision: "414e776"
---

# Story 3 Result — Non-repo SlideBlock v2 archetypes (`STEP_CODE`, `VS_TABLE`, `HOOK_STAT`)

Implemented all three `SlideBlock` v2 archetypes (`STEP_CODE`, `VS_TABLE`, `HOOK_STAT`) across `insta-api`, `renderer`, and `carousel-maker-ui`, updated `TUTORIAL`/`COMPARISON`/`LISTICLE` prompt templates, synced `docs/specs/automation_spec.md` and `carousel-maker-ui/DESIGN.md`, verified all three services fresh, ran an independent two-pass `medium` review, and fixed all 8 confirmed defects.

## Verification & AC Proof

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| REQ-11 (OKR-3) | `insta-api/src/main/java/com/instaworkflow/api/dto/SlideBlock.java:18-137`, `carousel-maker-ui/src/types/carousel.ts:124-191`, `carousel-maker-ui/src/utils/slideBlockAdapter.ts:22-411`, `renderer/src/renderer/renderTemplate.tsx:66-85` | `insta-api` `fastTest --offline`, `carousel-maker-ui` `npm test`, `renderer` `npm test` | PASS — Jackson `TypeReference<List<SlideBlock>>` + `CarouselData` round-trips, nullable `Integer stepNumber` (missing/`null` -> `null`, defaulted to `1` in sanitizer), TS union & `isValidSlideBlock` bounds (`stepNumber 1..10`, `rows 1..6`, `value <= 140`, `winner` in `A\|B\|TIE\|null`, `variant` in `stat\|quote`), `TYPE_TO_TEMPLATE` maps `step-code`/`vs-table`/`hook-stat` |
| REQ-12 (OKR-3) | `insta-api/src/main/java/com/instaworkflow/api/service/CodeValidationService.java:103-233`, `insta-api/src/main/java/com/instaworkflow/api/service/ReelStoryboardService.java:335-491` | `insta-api` `fastTest --offline` (`SlideBlockV2Tests`) | PASS — `sanitizeBlock(SlideBlock, boolean)` handles `CODE_DIFF`, `QUICKSTART_CTA`, `STEP_CODE` (fence strip, delimiter warning, Go formatting if `gofmt` installed, `stepNumber` default/clamp, line/instruction warnings), plus `VS_TABLE`/`HOOK_STAT` normalization (`rows <= 6`, invalid `winner -> null`, invalid `variant -> stat`, `value <= 140`) logged via `log.warn`; `ReelStoryboardService` handles all 3 new types in `sanitizeSlideBlock`, `extractHeadline`, `extractCode`, `extractLanguage` with zero LLM calls |
| REQ-13 (OKR-3) | `renderer/src/templates/{step-code,vs-table,hook-stat}/`, `carousel-maker-ui/src/components/Slides/{StepCodeSlide,VsTableSlide,HookStatSlide,SlideBlockRenderer,CodeBlock}.tsx`, `carousel-maker-ui/src/components/{StepCodeSlideForm,VsTableSlideForm,HookStatSlideForm,TabbedSlideEditor}.tsx`, `carousel-maker-ui/src/styles/slide-blocks.css`, `carousel-maker-ui/src/utils/publishLinter.ts:91-95` | `renderer` `npm run build:css` & `npm test` (`17/17`), `carousel-maker-ui` `npm test` (`229/229`), `npm run lint` (`0/0`), `npm run typecheck`, `npm run build` | PASS (automated) — Standalone `STEP_CODE` ships `.code-block-header`/`.code-dots` CSS + `wrapLongLines`, standalone `VS_TABLE` ships `.accent-line`, `thead th` wrapping, and `WIN`/`TIE` badges, Studio `CodeBlock` registers all 9 PrismLight languages, `StepCodeSlideForm` uses a clearable string draft for `stepNumber`, `SlideStripBar.tsx:359` & `App.tsx:1111` already use `{SLIDE_BLOCK_TYPES.length}`. Live Studio interactive preview vs. SSR comparison: **NOT VERIFIED** |
| REQ-14 (OKR-3) | `insta-api/src/main/resources/prompts/deck-{tutorial,comparison,listicle}-prompt.st` | `insta-api` `fastTest --offline` (`DynamicDeckFormatsTests` + `SlideBlockV2Tests.deckPromptsDocumentNewArchetypesAndRenderCleanlyThroughStringTemplate`) | PASS — All 3 prompts document new archetypes and density bounds (`<= 14`, `<= 6`, `<= 140`) and render cleanly through Spring AI `PromptTemplate` (StringTemplate 4) |
| OKR-3 | Cross-service `STEP_CODE`, `VS_TABLE`, `HOOK_STAT` support | All 3 verification suites | PASS (automated) / Live Studio visual parity **NOT VERIFIED** |
| INV-2 | All 3 `renderer` & Studio templates forward `logoDataUrl` via `SlideWrapper` | `renderer/src/server.test.ts:715-822` | PASS — Valid raster logo renders inside `.slide-header-left` on all 3 new blocks |
| INV-3 | Templates use `--font-headings`/`--font-body`/`--font-mono` (bundled `.woff2`, zero external `<link>` tags) | `renderer/src/server.test.ts:715-822` | PASS — Verified `editorial-mono` embeds `Lora` on v2 carousel render |
| INV-4 | `single` uses Brand Kit `ctaFooter` (`1 / 1`), `story` forces empty CTA (`1 / 1`), `bgStyle` applied | `renderer/src/server.test.ts:715-822` | PASS — Verified `single` (`solid`, `ctaFooter`, `1 / 1`) and `story` (`grid`, no `.footer-action`, `1 / 1`) across all 3 blocks |

## Verification Totals (Post-Review Fix Pass)

- `carousel-maker-ui`: `npm test` **229/229** (67 suites), `npm run lint` **0 warnings / 0 errors** (84 files), `npm run typecheck` **PASS**, `npm run build` **PASS** (1.63s)
- `renderer`: `npm run build:css` **PASS** (283ms), `npm test` **17/17**
- `insta-api`: `.\insta-api\gradlew.bat -p insta-api fastTest --offline` **201/201** tests, **0** failures/errors (`BUILD SUCCESSFUL` in 1m 17s)
- Live Studio interactive QA (loading a deck containing `STEP_CODE`, `VS_TABLE`, `HOOK_STAT` and comparing visually against SSR preview): **NOT VERIFIED** (headless run)
- `gofmt` formatting assertion in `SlideBlockV2Tests`: conditional on host `gofmt` availability (**NOT VERIFIED** if `gofmt` absent on PATH)

## Review

- **Level:** `medium` (independent read-only `research` subagent, two-pass protocol: Pass 1 spec-blind, Pass 2 contract/ticket/standards check; fallback to default host subagent on session model).
- **Verdict:** 8 confirmed findings (2 HIGH, 3 MEDIUM, 3 LOW) — all fixed in one pass and re-verified green across all 3 services:
  1. **[HIGH]** `StepCodeSlide.stepNumber` primitive `int` deserialized missing/`null` to `0` and soft-warned v2 fields risked `instaApi.ts` `INVALID_RESPONSE` — changed to `Integer`, added `warnAndLog(...)` + clamping/truncation/normalization (`stepNumber` `1..10`, `rows <= 6`, invalid `winner -> null`, invalid `variant -> stat`, `value <= 140`), and null-safe `ReelStoryboardService`.
  2. **[HIGH]** Standalone `renderer` `STEP_CODE` lacked `.code-block-header`/`.code-dots`/`.code-dot`/`.dot-*` CSS and `VS_TABLE` lacked `.accent-line` — added definitions to `step-code/styles.css` and `vs-table/styles.css`.
  3. **[MEDIUM]** Studio `CodeBlock.tsx` only registered 3 of 9 `StepCodeSlideForm` PrismLight languages — registered `typescript`, `javascript`, `rust`, `java`, `sql`, `yaml`.
  4. **[MEDIUM]** SSR `StepCodeSlide.tsx` omitted `wrapLongLines` — added `wrapLongLines` and `overflowX: 'hidden'` matching Studio.
  5. **[MEDIUM]** `StepCodeSlideForm.tsx` clamped `stepNumber` inside `onChange` — switched to clearable string draft (`isEditingStep` + `stepDraft`) clamped/committed on `onBlur`.
  6. **[LOW]** `.vs-table thead th` lacked `overflow-wrap: break-word` — added in both `renderer` and Studio CSS.
  7. **[LOW]** Studio `HookStatSlide`/`HookStatSlideForm` used strict `=== 'quote'` and `DESIGN.md` still said only 6 `SlideBlock` types shipped — aligned normalization with renderer and updated `DESIGN.md`.
  8. **[LOW]** Test gaps — added standalone `STEP_CODE`/`VS_TABLE` CSS + `WIN`/`TIE` assertions in `server.test.ts`, Spring AI `PromptTemplate` render assertions + `null` `stepNumber` test in `SlideBlockV2Tests.java`, and non-string scalar + `null` `stepNumber` tests in `slideBlockAdapter.test.ts`.
- **Rejected findings:** None.

## Rulings

- Ruling: Clamp/truncate out-of-range `STEP_CODE.stepNumber` (`1..10`), `VS_TABLE.rows` (`<= 6`), invalid `winner` (`-> null`), invalid `variant` (`-> stat`), and `HOOK_STAT.value` (`<= 140`) with `log.warn` in `CodeValidationService.sanitizeBlock` — prevents `instaApi.ts` from throwing `INVALID_RESPONSE` on minor LLM drift while preserving strict `contract.yaml` bounds — cost if wrong: long AI-generated quotes truncate at 140 chars with a warning instead of failing the deck.
- Ruling: Keep `StepCodeSlide.code` > 14 lines and `instruction` > 220 chars warn-only in `CodeValidationService` (not truncated) — `isValidSlideBlock` accepts them and `publishLinter.ts` already flags code density in Studio — cost if wrong: slightly taller slides trigger Playwright `applyOverflowQa` scaling.
- Ruling: Conditional `gofmt` check in `SlideBlockV2Tests` only asserts formatting when `gofmt` is installed on PATH — keeps Windows CI/dev hosts green without Go toolchain installed — cost if wrong: Go formatting path is exercised only where `gofmt` is present.

## Notes for Downstream (Story 4)

- `CodeValidationService.sanitizeBlock(SlideBlock block, boolean defaultIsGo)` is live and returns `BlockSanitizeResult(SlideBlock block, List<String> warnings)` ready for `POST /api/v1/carousels/slide-revisions`.
- Live Studio browser QA across Wave 1 + Story 3 remains unverified.
