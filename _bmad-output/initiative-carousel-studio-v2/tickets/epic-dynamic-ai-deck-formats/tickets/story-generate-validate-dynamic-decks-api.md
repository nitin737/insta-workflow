---
id: 1
type: story
title: "Generate and validate variable-length non-repo SlideBlock decks in insta-api"
parent: epic-dynamic-ai-deck-formats
covers: ["E01-REQ-01", "E01-REQ-02", "E01-REQ-03", "E01-REQ-04", "E01-REQ-05", "E01-REQ-06"]
okrs: ["OKR-1"]
invariants: ["INV-6", "INV-7"]
context:
  - insta-api/src/main/java/com/instaworkflow/api/dto/CarouselData.java
  - insta-api/src/main/java/com/instaworkflow/api/dto/SlideBlock.java
  - insta-api/src/main/java/com/instaworkflow/api/dto/GenerationRequest.java
  - insta-api/src/main/resources/prompts/carousel-generation-prompt.st
  - insta-api/src/main/java/com/instaworkflow/api/service/GenerationService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/CodeValidationService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/GitHubMetadataService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/RenderingService.java
  - insta-api/src/main/java/com/instaworkflow/api/controller/GenerationController.java
  - renderer/src/renderer/renderTemplate.tsx
after: []
refined: true
hitl: false
risk: low
---

# Generate and validate variable-length non-repo SlideBlock decks in insta-api

## Description

`insta-api` currently locks AI generation to a 5-slide GitHub repository schema (`slide1`–`slide5`) even though `CarouselData.slides`, `SlideBlock`, `RenderingService`, and the SSR `renderer` (`POST /render`) already support polymorphic variable-length slides. This story delivers the backend `deckFormat` and `slideCount` contract consumed by Story `2` (`/#/auto` + `instaApi.ts`).

**What changes:**
- **Format contract & prompt family:** Introduce `DeckFormat` (`REPO_CARD_LEGACY`, `TUTORIAL`, `COMPARISON`, `DIAGRAM_EXPLAINER`, `LISTICLE`) plus optional `deckFormat` and `slideCount` (`3`–`10`, default `6` for non-repo decks) on `GET /api/v1/carousels/json` and `POST /api/v1/carousels`, keeping `REPO_CARD_LEGACY` as the default and keeping `deckFormat` request-only (no `jobs` DB migration).
- **JSON `400` error handling:** There is currently no `@RestControllerAdvice` in `insta-api`, and both `GET /api/v1/carousels/json` (`ResponseEntity<CarouselData>`) and `POST /api/v1/carousels` (`ResponseEntity<CarouselResponse>`) are strongly typed; widen both or add exception handling so unknown `deckFormat` or out-of-range `slideCount` returns `{"error": "..."}` with `400 Bad Request` before calling the LLM.
- **Grounding & validation:** Skip `GitHubMetadataService` unconditionally for non-repo formats (because `REPO_PATTERN` matches any `a/b` topic like `"CI/CD pipelines"`). Extend `CodeValidationService` (adding a `DeckFormat`-aware overload or enforcing the non-repo check in `GenerationService`) to sanitize `CODE_DIFF` and `QUICKSTART_CTA` blocks inside `slides[]`, keep unbalanced delimiters warn-only, allow legacy `slides == null` payloads, and reject non-repo outputs outside `3..10` slides.
- **Render safety & PDF config:** Fail explicitly if the SSR renderer is unreachable for a variable-length `slides[]` deck instead of falling back to empty legacy Thymeleaf templates; align `GenerationService.executeJobPipeline` with `app.render.export-pdf` instead of hardcoding `true`; guard `renderer/src/renderer/renderTemplate.tsx`'s `buildQrDataUri` so non-repo `slides[]` decks without a `REPO_HERO` slide omit automatic GitHub QR codes even when `topic` contains `/`.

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

## Invariants & Boundaries

- **INV-6 — Legacy carousel preservation:** Requests omitting `deckFormat` or passing `REPO_CARD_LEGACY` keep legacy 5-slide behavior unchanged.
- **INV-7 — Future tenant readiness:** Created `jobs` rows preserve `tenant_id` (`DEFAULT_TENANT_ID = 1L`).
- Must not change: Existing `slide1`–`slide5` prompt output shape, `renderer` `TYPE_TO_TEMPLATE` mapping, `jobs` DB schema (no migration in `E01`), or `POST /api/v1/carousels/upload` multipart validation.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E01-REQ-01, E01-REQ-02 | `GET /api/v1/carousels/json?topic=spf13/cobra` (no `deckFormat`) | Uses legacy `carousel-generation-prompt.st` and returns `slide1`–`slide5` JSON unchanged | MockMvc / unit test |
| E01-REQ-03 | `deckFormat=TUTORIAL`, `slideCount=7`, topic `"Go channels explained"` | Skips GitHub grounding, invokes tutorial prompt, returns `slides[]` with `7` valid `SlideBlock` entries | Service + controller unit test |
| E01-REQ-03 | `deckFormat=TUTORIAL`, omitted `slideCount`, topic `"CI/CD pipelines"` (contains `/`) | Defaults `slideCount` to `6`; zero calls to `GitHubMetadataService.fetchRepoStats` | Service unit test |
| E01-REQ-03 | `deckFormat=COMPARISON`, `DIAGRAM_EXPLAINER`, `LISTICLE` | Each resolves its distinct prompt template and produces valid `3`–`10` `SlideBlock[]` | Parameterized unit test |
| E01-REQ-04 | `GET /api/v1/carousels/json` with `deckFormat=UNKNOWN`, `slideCount=2`, or `slideCount=11` | `400 Bad Request` with JSON `{"error": "..."}`; zero LLM calls | Controller test |
| E01-REQ-04 | `POST /api/v1/carousels` with `deckFormat=UNKNOWN`, `slideCount=2`, or `slideCount=11` | `400 Bad Request` with JSON `{"error": "..."}`; zero LLM calls | Controller test |
| E01-REQ-05 | Non-repo `slides[]` with fenced/Go code in `CODE_DIFF` and `QUICKSTART_CTA` plus an unbalanced snippet | Strips fences, formats valid Go code, emits warning without failing unbalanced snippet | `CodeValidationService` unit test |
| E01-REQ-05 | Non-repo `deckFormat` returning missing, empty, `2`, or `11` `slides[]` | Fails with error message naming the format and invalid slide count | `CodeValidationService` / `GenerationService` test |
| E01-REQ-05, INV-6 | `REPO_CARD_LEGACY` payload with `slides == null` | Passes validation unchanged | `CodeValidationService` unit test |
| E01-REQ-06 | `RenderingService` with non-empty `slides[]` and unreachable SSR sidecar | Throws error naming unreachable SSR renderer and variable-length deck (no empty Thymeleaf fallback) | `RenderingService` unit test |
| E01-REQ-06 | Job pipeline with `app.render.export-pdf=false` | Passes `exportPdf=false` to `RenderingService` (no PDF export requested) | `GenerationService` unit test |
| E01-REQ-06 | `renderer` `renderCarouselHtml` with non-repo `slides[]` (no `REPO_HERO`) and `topic="HTTP/2 vs HTTP/3"` | `qrCodeDataUri` is omitted (`""`) rather than pointing to `github.com/HTTP/2 vs HTTP/3` | `renderer` unit/build check |
| INV-7 | `POST /api/v1/carousels` with `deckFormat=LISTICLE` | Persisted `Job` keeps `tenantId = 1L` (`DEFAULT_TENANT_ID`) | Controller/service test |

Verify: Run `.\gradlew.bat test` in `insta-api` and `npm run build` (plus QR guard check) in `renderer`. When running live, probe `GET http://localhost:8081/api/v1/carousels/json?topic=Go+Channels+Explained&deckFormat=TUTORIAL&slideCount=6` and `deckFormat=TUTORIAL&slideCount=2` (expecting JSON `400`).

## References

- parent — `_bmad-output/initiative-carousel-studio-v2/tickets/epic-dynamic-ai-deck-formats/epic-dynamic-ai-deck-formats.md`, section Requirements
- spec — `docs/specs/automation_spec.md`, section 3A
- code — `insta-api/src/main/java/com/instaworkflow/api/service/GenerationService.java`
- code — `insta-api/src/main/java/com/instaworkflow/api/service/CodeValidationService.java`
- code — `insta-api/src/main/java/com/instaworkflow/api/service/GitHubMetadataService.java`
- code — `insta-api/src/main/java/com/instaworkflow/api/service/RenderingService.java`
- code — `insta-api/src/main/java/com/instaworkflow/api/controller/GenerationController.java`
- code — `renderer/src/renderer/renderTemplate.tsx`

## Notes

- Decision: 2026-12-26 — Default `slideCount` for non-repo decks is `6` (within `3`–`10`) when omitted.
- Decision: 2026-12-26 — Align `GenerationService.executeJobPipeline` with `app.render.export-pdf` (replacing hardcoded `true`).
- Decision: 2026-12-26 — Reject non-repo LLM outputs outside `3..10` slides instead of clamping; keep unbalanced delimiters warn-only.
- Decision: 2026-12-26 — Keep `deckFormat` request-only (no `Job` DB column or migration in `E01`).
- Decision: 2026-12-26 — Guard `renderer/src/renderer/renderTemplate.tsx` so non-repo `slides[]` topics containing `/` do not emit broken GitHub QR codes.
- Implementation note: Consider a dedicated non-repo schema/DTO wrapper for `BeanOutputConverter` (mapped into `CarouselData.slides`) so the LLM does not populate both `slide1`–`slide5` and `slides[]`.
