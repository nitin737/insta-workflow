---
title: "Generate and validate variable-length non-repo SlideBlock decks in insta-api"
ticket: 1
status: built
interactive: true
review: medium
baseline_revision: "8b2ef62b7ac37aa77ba2d48f75385ba305bf99f3"
---

## Summary

Implemented the `DeckFormat` enum, optional `deckFormat`/`slideCount` request contract, dedicated `DynamicDeckPayload` schema wrapper, four non-repo `.st` prompt templates, `CodeValidationService` `slides[]` sanitization and bounds enforcement, `GenerationControllerAdvice` JSON `400` handling, `RenderingService` fail-fast SSR sidecar guardrail for variable-length decks, `app.render.export-pdf` wiring in `GenerationService`, and `renderer` QR omission for non-repo `slides[]` decks.

## Verification & AC Proof

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E01-REQ-01 | `DeckFormat.java:7-63`, `GenerationRequest.java:6-15`, `GenerationController.java:110-128,236-261` | `.\insta-api\gradlew.bat -p insta-api test --rerun-tasks` | 11 suites, 96 tests, 0 failures, 0 errors (exit 0); covers all 5 `DeckFormat` values, optional `deckFormat`/`slideCount` on both endpoints, no DB migration. |
| E01-REQ-02 | `GenerationService.java:415-454`, `CodeValidationService.java:25-39` | `DynamicDeckFormatsTests.legacyRequestWithoutDeckFormatUsesLegacyPromptAndGitHubGrounding` | Passed: omitted `deckFormat` uses `carousel-generation-prompt.st`, calls `GitHubMetadataService.fetchRepoStats`, returns `slide1`–`slide5` with no `slides`. |
| E01-REQ-03 | `GenerationService.java:422-486`, `prompts/deck-{tutorial,comparison,diagram-explainer,listicle}-prompt.st` | `DynamicDeckFormatsTests.tutorialWithExplicitSlideCountSkipsGitHubGroundingAndReturnsRequestedSlides`, `nonRepoTopicWithSlashDefaultsToSixSlidesAndNeverCallsGitHubGrounding`, `allNonRepoFormatsSelectDistinctPromptTemplatesAndReturnValidSlides` | Passed: all 4 templates render cleanly, `slideCount` defaults to `6`, `GitHubMetadataService` has zero interactions even when topic contains `/`. |
| E01-REQ-04 | `DeckFormat.java:36-63`, `GenerationController.java:114-120,244-250`, `GenerationControllerAdvice.java:11-29` | `DynamicDeckFormatsTests.getJsonRejectsInvalidDeckFormatOrSlideCountWithoutCallingLlm`, `postCarouselsRejectsInvalidDeckFormatAndSlideCountWithoutCallingService` | Passed: `UNKNOWN`, `REPO-CARD-LEGACY`, `2`, `11`, and `"abc"` return `400 Bad Request` with `{"error": "..."}` and zero LLM/service calls. |
| E01-REQ-05 | `CodeValidationService.java:21-106`, `GenerationService.java:473-485` | `DynamicDeckFormatsTests.codeValidationSanitizesSlideBlockFencesAndWarnsOnUnbalancedDelimiters`, `codeValidationRejectsMissingEmptyAndOutOfRangeNonRepoSlidesAndAllowsLegacyNullSlides`, `unsupportedSlideTypeInLlmResponseFailsWithFormatAndSlideCount` | Passed: strips fences in `CODE_DIFF`/`QUICKSTART_CTA`, warns without failing unbalanced delimiters, rejects 0/2/11/unsupported `slides[]` naming format and count, allows legacy `slides == null`. |
| E01-REQ-06 | `RenderingService.java:100-105,113-114,159-160,183-189,196-256`, `GenerationService.java:51-52,390`, `renderer/src/renderer/renderTemplate.tsx:88-100` | `DynamicDeckFormatsTests.renderingServiceFailsLoudlyWhenSidecarMissingOrUnreachableForVariableLengthDeck`, `executeJobPipelineRespectsExportPdfConfiguration`, `legacySidecarIllegalStateExceptionStillFallsBackToThymeleaf`; `npm --prefix renderer test` + `build:css` | Passed: sidecar missing/500 fails loudly with `IllegalStateException` naming SSR renderer and variable-length deck; `exportPdfEnabled=false` forwarded; `renderer` 4/4 tests pass (omits QR for non-repo `slides[]` with `/` topic, preserves QR with `REPO_HERO`); CSS built in 292ms. |
| INV-6 | `DeckFormat.java:36-40,51-54`, `GenerationService.java:415-454`, `CodeValidationService.java:25-39` | `.\insta-api\gradlew.bat -p insta-api test --rerun-tasks` | Passed: 96/96 tests green including all legacy tests. |
| INV-7 | `GenerationController.java:123-126`, `GenerationService.java:345-355` | `DynamicDeckFormatsTests.postListiclePersistsDefaultTenantIdOnCreatedJob` | Passed: persisted `Job` retains `tenantId = 1L`. |
| Live HTTP + Gemini probe | — | `GET http://localhost:8081/api/v1/carousels/json` (3 invalid + 4 non-repo formats + legacy, retried) | Invalid params: PASS (`400 {"error": ...}` for `UNKNOWN`, `slideCount=2`, `slideCount=11`). Live Gemini calls (`gemini-3.5-flash`): **BLOCKED externally** — `LEGACY`, `TUTORIAL`, and `COMPARISON` returned upstream `com.google.genai.errors.ServerException: 503` ("This model is currently experiencing high demand"); `DIAGRAM_EXPLAINER` timed out at `90s`. |

## Review

- **Level:** `medium` (fresh independent `research` subagent `c52a37fb-4342-400b-8f29-134223a880b0`; default host subagent fallback, no custom reviewer target configured).
- **Verdict:** 2 findings reported; 1 fixed and verified, 1 deferred per explicit user instruction.
  - **Fixed (`Low`):** `RenderingService.tryRenderViaSidecar` rethrew `IllegalStateException` unconditionally even when `requireSidecar == false`. Guarded the rethrow on `requireSidecar` and added regression test `legacySidecarIllegalStateExceptionStillFallsBackToThymeleaf`. Re-ran full `insta-api` test suite fresh (`96/96` passed).
  - **Deferred / Rejected for Story 1 (`Medium`):** Reviewer flagged `docs/specs/automation_spec.md` §3A/§3B drift. Deferred to E01 close (after Story `2`) per explicit user request: *"Update docs/specs/automation_spec.md §3A when closing E01."*
- **Coverage gaps:** Live Gemini schema adherence for `DynamicDeckPayload` / polymorphic `SlideBlock`, and live `insta-api` → `renderer` → Playwright capture remain `NOT VERIFIED`.

## Rulings

- Ruling: Defer updating `docs/specs/automation_spec.md` §3A (and §3B note) until E01 close after Story `2` - user explicitly requested updating §3A when closing E01 - cost if wrong: spec briefly lags implementation between Story `1` and Story `2` commits.
