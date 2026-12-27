---
type: epic
title: "Dynamic AI Deck Formats"
parent: initiative-carousel-studio-v2
covers: ["CAP-1"]
okrs: ["OKR-1"]
invariants: ["INV-6", "INV-7"]
sources:
  - _bmad-output/initiative-carousel-studio-v2/initiative-carousel-studio-v2.md
  - _bmad-output/initiative-carousel-studio-v2/prd-carousel-studio-v2.md
companions:
  - _bmad-output/initiative-carousel-studio-v2/prd-carousel-studio-v2.md
  - docs/specs/automation_spec.md
  - carousel-maker-ui/DESIGN.md
after: []
status: done
refined: true
risk: low
---

# Dynamic AI Deck Formats

## Description

Expand `insta-api` generation from the locked 5-slide GitHub repo format to a `DeckFormat` prompt family emitting variable-length (`3`–`10` slides) polymorphic `SlideBlock[]` decks (`TUTORIAL`, `COMPARISON`, `DIAGRAM_EXPLAINER`, `LISTICLE`) while preserving legacy `slide1`–`slide5` behavior (`INV-6`). Mount the existing `SlideStripBar` on `/#/auto` alongside format and slide-count selectors so solo operators generate, trim, reorder, preview, and export non-repo decks without manual JSON edits.

## Outcome

A solo operator selects a non-repo deck format and target slide count in `/#/auto`, generates `3`–`10` valid `SlideBlock` slides from a topic brief, trims or reorders them with `SlideStripBar`, and exports or queues the deck with zero legacy 5-slide regressions.

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-1 | Non-repo dynamic deck output (`SlideBlock[]` decks rendered, trimmed in `/auto`, exported without manual JSON edits) | `0` (prompt locked to 5-slide GitHub repo format) | `>= 3` non-repo deck types generating valid variable-length `slides[]` (3–10 slides), editable via `SlideStripBar` on `/#/auto` | `>= 4` deck types passing automatic `QA >= 80` and zero overflow on `>= 80%` of test prompts | Mixes `DIAGRAM` + `CODE_DIFF` + narrative blocks automatically from a single brief with 1-click deck-length selector | Batch prompt suite + live `/#/auto` smoke check at `E01` close (with `VISION_QA_ENABLED=true` or explicit DOM overflow check) | `1`, `2` |

## Invariants

Inherited from [initiative-carousel-studio-mvp.md](../../../initiative-carousel-studio-mvp/initiative-carousel-studio-mvp.md#invariants): `MVP INV-1` (backwards compatibility), `MVP INV-2` (chrome-free exports), and `MVP INV-5` (graceful backend degradation preserving local drafts and Brand Kits).

- **INV-6 — Legacy carousel preservation:** WHEN a request omits `mediaFormat` or `deckFormat`, `insta-api` shall default to `CAROUSEL` and legacy 5-slide compatible behavior (`slide1`–`slide5` unchanged).
- **INV-7 — Future tenant readiness:** `insta-api` shall preserve `tenant_id` persistence on `jobs` created through dynamic deck generation.

## Requirements

- **E01-REQ-01 — DeckFormat registry & request contract (`INV-7`):**
  - `insta-api` shall support the `DeckFormat` values `REPO_CARD_LEGACY`, `TUTORIAL`, `COMPARISON`, `DIAGRAM_EXPLAINER`, and `LISTICLE`.
  - `insta-api` shall accept optional `deckFormat` and `slideCount` (`3`–`10`) parameters on both `GET /api/v1/carousels/json` and `POST /api/v1/carousels`.
  - `insta-api` shall persist `tenant_id` on every `jobs` row created through dynamic deck generation without adding a `deckFormat` database column in `E01`.
- **E01-REQ-02 — Legacy default preservation (`INV-6`):**
  - WHEN a generation request omits `deckFormat` or specifies `REPO_CARD_LEGACY`, `insta-api` shall execute the legacy 5-slide prompt and return `slide1`–`slide5` JSON unchanged.
- **E01-REQ-03 — Non-repo SlideBlock prompt generation:**
  - WHEN a request specifies `TUTORIAL`, `COMPARISON`, `DIAGRAM_EXPLAINER`, or `LISTICLE`, `insta-api` shall select the matching non-repo prompt template and default `slideCount` to `6` when omitted.
  - WHEN a request specifies a non-repo `deckFormat`, `insta-api` shall skip GitHub repository grounding unconditionally (even when `topic` contains `/`).
  - WHEN a non-repo generation succeeds, `insta-api` shall return a payload containing `3`–`10` valid `SlideBlock` entries in `slides[]` along with `caption` and `hashtags`.
- **E01-REQ-04 — Invalid format or slide-count rejection:**
  - IF a `GET /api/v1/carousels/json` or `POST /api/v1/carousels` request specifies an unknown `deckFormat` or a `slideCount` outside `3..10` for a non-repo deck, THEN `insta-api` shall return `400 Bad Request` with a JSON body `{"error": "..."}` naming the invalid parameter without calling the LLM.
- **E01-REQ-05 — Variable-length code sanitization & validation:**
  - WHEN `insta-api` validates a non-empty `slides[]` payload, it shall strip markdown code fences from `CODE_DIFF` (`beforeCode`, `afterCode`) and `QUICKSTART_CTA` (`minimalSetup`) blocks.
  - WHEN `insta-api` validates code snippets in `slides[]`, it shall record a warning (without rejecting the deck) for unbalanced delimiters and format valid Go snippets when `gofmt` is available.
  - IF a non-repo `deckFormat` returns missing, empty, unsupported, or out-of-range (`< 3` or `> 10`) `slides[]`, THEN `insta-api` shall fail the generation with an error message naming the format and invalid slide count.
  - WHEN validating a `REPO_CARD_LEGACY` payload whose `slides` field is absent or null, `insta-api` shall allow it unchanged (`INV-6`).
- **E01-REQ-06 — Variable-deck SSR render guardrail & PDF flag (`MVP INV-2`, `MVP INV-5`):**
  - WHEN `insta-api` renders a payload with non-empty `slides[]`, it shall send `slides[]` to the SSR renderer (`POST /render`).
  - IF the SSR renderer is unreachable or returns an invalid response for a variable-length `slides[]` deck, THEN `insta-api` shall fail the render with an error message naming the unreachable SSR renderer and variable-length deck instead of falling back to empty legacy 5-slide templates.
  - WHEN rendering a job pipeline, `insta-api` shall respect the configured `app.render.export-pdf` setting instead of forcing PDF export unconditionally.
  - WHEN the SSR renderer renders a non-repo `slides[]` deck containing no `REPO_HERO` slide, it shall omit the automatic GitHub QR code even when `topic` contains `/`.
- **E01-REQ-07 — Auto-Generate deck format & brief controls (`UJ-1`):**
  - `carousel-maker-ui` `/#/auto` shall let operators select `deckFormat` (`REPO_CARD_LEGACY`, `TUTORIAL`, `COMPARISON`, `DIAGRAM_EXPLAINER`, `LISTICLE`) and target `slideCount` (`3`–`10`, defaulting to `6` for non-repo formats).
  - WHEN a non-repo `deckFormat` is selected on `/#/auto`, it shall accept a free-text topic brief without requiring a GitHub URL.
  - WHEN `REPO_CARD_LEGACY` is selected on `/#/auto`, it shall preserve GitHub repository URL/shorthand validation.
- **E01-REQ-08 — SlideStripBar mounted on `/#/auto`:**
  - `carousel-maker-ui` `/#/auto` shall mount `SlideStripBar` so operators can select, add, duplicate, delete, and reorder generated variable-length `SlideBlock[]` slides (keeping the existing warning banner when slides exceed `10` rather than adding a hard cap).
  - WHEN operators change the slide count on `/#/auto`, the preview header count (`N Slides`) and export/upload slide counts shall update dynamically.
  - WHEN operators load a legacy 5-slide draft on `/#/auto`, existing preview, editing, and chrome-free export flows shall continue working unchanged (`MVP INV-1`, `MVP INV-2`).
- **E01-REQ-09 — API client support & non-destructive errors (`MVP INV-5`):**
  - `carousel-maker-ui` shall send optional `deckFormat` and `slideCount` on carousel JSON preview requests (`GET /api/v1/carousels/json`), omitting them when unset for legacy callers (`INV-6`).
  - `carousel-maker-ui` shall send optional `deckFormat` and `slideCount` on async carousel job submission requests (`POST /api/v1/carousels`), omitting them when unset for legacy callers (`INV-6`).
  - IF `insta-api` returns a validation, HTTP, network, or malformed-payload error, THEN `/#/auto` shall display an inline error message without discarding existing drafts, Brand Kits, or unsaved slide edits.
- **E01-REQ-10 (`OKR-1`) — Non-repo deck suite & QA gate:**
  - Automated tests covering all `4` non-repo `deckFormat` types (`TUTORIAL`, `COMPARISON`, `DIAGRAM_EXPLAINER`, `LISTICLE`) shall verify valid `3`–`10` `SlideBlock[]` generation, `SlideStripBar` editing on `/#/auto`, and `0` regressions on legacy 5-slide JSON (`INV-6`).
  - At `E01` close, a batch verification check with Vision QA enabled (`VISION_QA_ENABLED=true`) or explicit DOM overflow verification shall confirm `QA >= 80` and zero overflow on `>= 80%` of prompts before marking Good (`OKR-1`).

## Story Coverage Matrix

| Story | Chunky Vertical Slice | Requirements Covered | Binding Invariants | OKRs Moved |
| --- | --- | --- | --- | --- |
| **1** (`S1`) | Dynamic non-repo AI deck generation, validation, QR & PDF guardrails in `insta-api` / `renderer` | `E01-REQ-01`, `E01-REQ-02`, `E01-REQ-03`, `E01-REQ-04`, `E01-REQ-05`, `E01-REQ-06` | `INV-6`, `INV-7` | `OKR-1` |
| **2** (`S2`) | `/#/auto` `DeckFormat` & slide-count picker, `SlideStripBar` editing, and `OKR-1` verification suite | `E01-REQ-07`, `E01-REQ-08`, `E01-REQ-09`, `E01-REQ-10` | `INV-6` (`MVP INV-1`, `INV-2`, `INV-5`) | `OKR-1` |

## Done when

- At least `3` (target `4`) non-repo `DeckFormat` types (`TUTORIAL`, `COMPARISON`, `DIAGRAM_EXPLAINER`, `LISTICLE`) generate valid `3`–`10` `SlideBlock` slides via `insta-api` (`OKR-1`, `E01-REQ-01`..`E01-REQ-05`).
- `SlideStripBar` is mounted on `/#/auto`, allowing operators to trim, add, duplicate, delete, and reorder generated variable-length decks and export/upload cleanly without editor chrome (`E01-REQ-07`..`E01-REQ-09`, `MVP INV-2`).
- Legacy requests omitting `deckFormat` continue returning 5-slide `slide1`–`slide5` JSON unchanged with `0` regressions (`INV-6`).
- All affected checks pass: `insta-api` `.\gradlew.bat test`, `renderer` build/check, and `carousel-maker-ui` `node --test`, `tsc --noEmit`, `oxlint`, and `vite build` exit `0`.
- `docs/specs/automation_spec.md` §3A is updated at `E01` close to document `deckFormat` and `slideCount`.

## Boundaries

- Non-goal: Multi-account Instagram credentials, Brand Kit account routing, or `Job.mediaFormat` (`E02`).
- Non-goal: `SINGLE_IMAGE`, `9:16` `STORY`, or `REEL` rendering/publishing (`E03`, `E04`).
- Non-goal: Adding a `deckFormat` column or DB migration on `jobs` in `E01` (keeps zero collision with `E02` migrations).
- Non-goal: Dropping strongly typed `CarouselData` in favor of raw `JsonNode` (outdated note in `docs/tech-debt/dynamic-schema-generation.md`; `CarouselData.slides` already supports polymorphic `SlideBlock` while honoring `INV-6`).
- Touch point: `renderer` (`:3001`) — `TYPE_TO_TEMPLATE` already maps all 6 `SlideBlock` types; Story `1` adds a minimal guard in `renderer/src/renderer/renderTemplate.tsx` so non-repo `slides[]` topics containing `/` do not emit broken GitHub QR codes.

## References

- parent — `_bmad-output/initiative-carousel-studio-v2/initiative-carousel-studio-v2.md`, section Capabilities (`CAP-1`)
- prd — `_bmad-output/initiative-carousel-studio-v2/prd-carousel-studio-v2.md`, sections OKRs (`OKR-1`), Journeys (`UJ-1`), Epic map (`E01`)
- spec — `docs/specs/automation_spec.md`, section 3A
- design — `carousel-maker-ui/DESIGN.md`
- code — `insta-api/src/main/java/com/instaworkflow/api/dto/CarouselData.java`
- code — `insta-api/src/main/java/com/instaworkflow/api/dto/SlideBlock.java`
- code — `insta-api/src/main/java/com/instaworkflow/api/dto/GenerationRequest.java`
- code — `insta-api/src/main/resources/prompts/carousel-generation-prompt.st`
- code — `insta-api/src/main/java/com/instaworkflow/api/service/GenerationService.java`
- code — `insta-api/src/main/java/com/instaworkflow/api/service/CodeValidationService.java`
- code — `insta-api/src/main/java/com/instaworkflow/api/service/GitHubMetadataService.java`
- code — `insta-api/src/main/java/com/instaworkflow/api/service/RenderingService.java`
- code — `insta-api/src/main/java/com/instaworkflow/api/service/VisionQaService.java`
- code — `insta-api/src/main/java/com/instaworkflow/api/controller/GenerationController.java`
- code — `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx`
- code — `carousel-maker-ui/src/components/SlideStripBar.tsx`
- code — `carousel-maker-ui/src/components/TabbedSlideEditor.tsx`
- code — `carousel-maker-ui/src/services/instaApi.ts`
- code — `carousel-maker-ui/src/utils/slideBlockAdapter.ts`
- code — `renderer/src/renderer/renderTemplate.tsx`

## Notes

- Decision: 2026-12-26 — No separate `prd-epic` needed for `E01`: parent PRD (`prd-carousel-studio-v2.md`), `OKR-1`, `UJ-1`, and live code settle scope with zero blocking open questions (`OQ-1`–`OQ-5` apply to `E02`–`E04`).
- Decision: 2026-12-26 — Slice `E01` into 2 cohesive end-to-end stories (`1`: `insta-api` + `renderer` QR guard; `2`: `/#/auto` deck picker, `SlideStripBar`, and `OKR-1` verification suite), matching the repo's 2-story-per-epic pattern from `initiative-carousel-studio-mvp`.
- Decision: 2026-12-26 — Sequence Story `2` after Story `1` (`after = [1]`) because `/#/auto` and `instaApi.ts` consume the `deckFormat` / `slideCount` API contract delivered by Story `1`.
- Decision: 2026-12-26 — Default `slideCount` for non-repo decks is `6` (selectable `3`–`10`) when omitted.
- Decision: 2026-12-26 — Include fixing hardcoded `exportPdf = true` in `GenerationService.executeJobPipeline` to honor `app.render.export-pdf` inside Story `1`.
- Decision: 2026-12-26 — Reject non-repo LLM outputs with `< 3` or `> 10` slides instead of clamping/truncating; keep unbalanced code delimiters warn-only as today.
- Decision: 2026-12-26 — Keep `deckFormat` request-only in `E01` (no `Job` DB column or migration) to avoid colliding with `E02` schema changes.
- Decision: 2026-12-26 — Include guarding `renderer/src/renderer/renderTemplate.tsx`'s automatic GitHub QR code generation for non-repo `slides[]` topics containing `/` inside Story `1`.
- Decision: 2026-12-26 — Keep Story `2` `hitl: false` (automated mock/contract suite + `VISION_QA_ENABLED=true` or DOM overflow check at epic close) and reuse `carousel-maker-ui/DESIGN.md` tokens without a separate Sally UX run.
- Note (code check 2026-12-26): `renderer/src/renderer/renderTemplate.tsx` already maps all 6 `SlideBlock` types, `RenderingService.tryRenderViaSidecar` already forwards `data.slides()`, `instaApi.ts` `validateGeneratedCarouselPayload` already accepts non-empty valid `slides[]`, and `VisionQaService` defaults to `app.qa.vision-enabled:false` returning `(100, "Vision QA skipped")`.
- Closure: 2026-12-27 — Closed `done` by user confirmation (`accepted-with-open-items` per `epic-dynamic-ai-deck-formats-retrospective.md`); stories `1.1` and `1.2` marked `done`. Remaining live checks noted open: live Gemini schema adherence, live `/#/auto` browser export inspection, and `OKR-1` Good-tier `VISION_QA_ENABLED=true` / DOM overflow batch check.
