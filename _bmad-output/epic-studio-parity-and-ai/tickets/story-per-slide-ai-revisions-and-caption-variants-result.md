---
title: "Per-slide AI revisions and 3 caption/hook variants"
ticket: 4
status: built
interactive: true
review: medium
baseline_revision: "3dbfe241222e7f94ddd2956320cdcb30b717fbe1"
---

# Story 4 Result — Per-slide AI revisions and 3 caption/hook variants

Implemented synchronous per-slide AI revisions (`POST /api/v1/carousels/slide-revisions`) and 3 caption/hook variants (`POST /api/v1/carousels/caption-variants`) in `insta-api`, wired Classic Studio controls in `carousel-maker-ui`, synced `docs/specs/automation_spec.md` and `carousel-maker-ui/DESIGN.md`, ran an independent two-pass `medium` review, applied all confirmed fixes, and verified `insta-api` and `carousel-maker-ui` unit tests + typecheck green.

## Verification & AC Proof

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| REQ-15 (OKR-4) | `insta-api/src/main/java/com/instaworkflow/api/controller/SlideAiController.java:43`, `insta-api/src/main/java/com/instaworkflow/api/service/SlideAiService.java:65-167`, `insta-api/src/main/resources/prompts/slide-revision-prompt.st` | `insta-api` `fastTest --offline` (`SlideAiEndpointsTests`, `SlideAiWebAppTests`) | PASS — Synchronous `REGENERATE`/`SHORTEN` wrapped in `SingleSlidePayload`, serialized via `writerFor(SlideBlock.class)`, sanitized via `CodeValidationService.sanitizeBlock`, checks post-sanitization `VS_TABLE`/`DIAGRAM` invariants, retries at most once on empty/malformed/mismatched output, returns `502` on persistent mismatch/error, verified through full-`WebApplicationContext` MockMvc (`$.slide.type`, `$.warnings`) |
| REQ-16 (OKR-4) | `insta-api/src/main/java/com/instaworkflow/api/controller/SlideAiController.java:58`, `insta-api/src/main/java/com/instaworkflow/api/service/SlideAiService.java:169-275`, `insta-api/src/main/resources/prompts/caption-variants-prompt.st` | `insta-api` `fastTest --offline` (`SlideAiEndpointsTests`, `SlideAiWebAppTests`) | PASS — Compact per-slide summary capped at `<= 2,500` chars (CRLF-normalized check in test), exact `3` variants (`angle`, `hook`, `caption <= 2200`, normalized deduplicated `hashtags 5..8` without `#`), retries once and returns `502` on wrong count |
| REQ-17 (OKR-4) | `carousel-maker-ui/src/services/instaApi.ts:1863-2058`, `carousel-maker-ui/src/utils/slideAiHelpers.ts`, `carousel-maker-ui/src/components/TabbedSlideEditor.tsx`, `carousel-maker-ui/src/components/EditorPanel.tsx`, `carousel-maker-ui/src/App.tsx:550-685` | `npm --prefix carousel-maker-ui test` (`236/236`), `tsc --noEmit` (`0`) | PASS (automated) — Classic Studio adds `"Regenerate this slide"`, `"Shorten to fit"`, optional instruction input, and `"Generate 3 caption/hook variants"` with `"Apply"` (disabled under `jsonError`), invalidates stale in-flight requests on edits/tab/preset/draft switches, preserves `id`/`contributorAvatars`, and leaves state untouched on error with `role="alert"` banner. Live Studio browser check: **NOT VERIFIED** |
| REQ-18 (OKR-4) | `insta-api/src/main/java/com/instaworkflow/api/controller/SlideAiController.java:73-170`, `insta-api/src/main/java/com/instaworkflow/api/service/SlideAiService.java:374-430` | `insta-api` `fastTest --offline` (`SlideAiEndpointsTests`, `SlideAiWebAppTests`) | PASS — Rejects invalid `mode`, unsupported/missing `SlideBlock.type`, missing/empty/oversized `topic` (`> 200`), `instruction` (`> 400`), `neighborContext` (`> 140`), `currentCaption` (`> 2200`), and invalid `slides` count with `400 {"error": "..."}` and `verifyNoInteractions(chatModel)` |
| OKR-4 | Synchronous single-slide revisions + 3 caption/hook variants | `insta-api` `fastTest --offline` (`213/213`), `carousel-maker-ui` tests (`236/236`) & `tsc --noEmit` | PASS (automated) / Live Studio UI + real LLM round-trip **NOT VERIFIED** |
| INV-6 | `SlideAiController.java`, `SlideAiService.java`, `docs/specs/automation_spec.md:83-84` | Code inspection + `fastTest --offline` | PASS — Request-thread synchronous execution, zero virtual-thread executors, zero `Job` rows persisted, type-locked `REGENERATE`, max 1 retry (`MAX_ATTEMPTS = 2`), localhost/private-only boundary documented in Javadoc and `automation_spec.md` |

## Verification Totals (Post-Review Fix Pass)

- `insta-api`: `.\insta-api\gradlew.bat -p insta-api fastTest --offline` **213/213** tests (`skipped=0 failures=0 errors=0`, `BUILD SUCCESSFUL in 1m`) — includes `SlideAiEndpointsTests` and full-`WebApplicationContext` `SlideAiWebAppTests`.
- `carousel-maker-ui`: `npm --prefix carousel-maker-ui test` **236/236** tests (67 suites), `node node_modules\typescript\bin\tsc --noEmit` **PASS** (exit `0`).
- `carousel-maker-ui` `oxlint --deny-warnings`: **NOT VERIFIED** (environment missing `@oxlint/binding-win32-x64-msvc` in `carousel-maker-ui/node_modules`).
- `carousel-maker-ui` `vite build`: **NOT VERIFIED** (environment missing `@rolldown/binding-win32-x64-msvc` in `carousel-maker-ui/node_modules`).
- Live Studio interactive check & live Gemini/Spring AI LLM call: **NOT VERIFIED** (no running stack / live API key in this session).

## Review

- **Level:** `medium` (independent read-only `research` subagent, two-pass protocol: Pass 1 spec-blind, Pass 2 contract/ticket/standards check; fallback to default host subagent on session model).
- **Verdict:** 8 findings (1 HIGH, 4 MEDIUM, 3 LOW):
  1. **[HIGH — FIXED]** Stale-closure overwrite & uncancelled in-flight AI requests in `App.tsx` — added `invalidateSlideRevision()` / `invalidateCaptionVariants()` and called across deck mutations, edits, JSON edits/repairs, caption/hashtag edits, variant apply, preset switches, draft loads, and tab switches.
  2. **[MEDIUM — FIXED]** Missing full-`WebApplicationContext` MockMvc test (`REVIEW.md`) — added `SlideAiWebAppTests` (`@SpringBootTest` + `webAppContextSetup` + `@MockitoBean ChatModel`) asserting `$.slide.type`, `$.warnings`, `$.variants`, `400`, and `502` through Spring Boot `4.1.0`'s Jackson 3 MVC converter pipeline.
  3. **[MEDIUM — FIXED]** `VS_TABLE` empty `rows` / invalid `DIAGRAM` nodes or edges returned `200 OK` instead of retrying / `502` — added `validatePostSanitizeInvariants` inside the retry loop in `SlideAiService.java` + tests in `SlideAiEndpointsTests.java`.
  4. **[MEDIUM — FIXED]** `SlideAiService.serializeSlide` omitted `writerFor(SlideBlock.class)` — switched to `objectMapper.writerFor(SlideBlock.class).writeValueAsString(slide)` and asserted `"type":"STEP_CODE"` appears in captured prompt.
  5. **[MEDIUM — DOCUMENTED]** `AutoGeneratorPage` (`/auto`) keeps read-only generated caption display and does not wire Story 4 handlers — explicitly documented Classic-Studio-only scope in `docs/specs/automation_spec.md` and `DESIGN.md` to avoid refactoring `/auto`'s caption model inside this fix pass.
  6. **[LOW — FIXED]** Client-only `SlideBlock` fields (`id`, `REPO_HERO.contributorAvatars`) dropped on revision — added `mergeRevisedSlideFields` in `slideAiHelpers.ts` (unit-tested in `slideAi.test.ts`) and wired into `App.tsx`.
  7. **[LOW — FIXED]** Caption variant `Apply` button stayed enabled when `jsonError` was active — added `disabled={Boolean(jsonError)}` in `EditorPanel.tsx`.
  8. **[LOW — FIXED]** `carousel-maker-ui/DESIGN.md:159` still noted Story 4 as planned — updated to reflect Story 4 shipped in Classic Studio.
- **Rejected findings:** None.

## Rulings

- Ruling: Keep Story 4 UI controls scoped to Classic Studio (`App.tsx` / `EditorPanel.tsx` / `TabbedSlideEditor.tsx`) and leave `AutoGeneratorPage.tsx` (`/auto`) read-only caption display untouched — `/auto` has no editable caption/hashtag inputs, and refactoring `/auto`'s caption state is outside the minimal Story 4 slice — cost if wrong: users generating decks on `/auto` must open/save to Classic Studio to iterate per-slide or generate 3 caption variants.
- Ruling: Enforce `VS_TABLE` non-empty `rows` and valid `DIAGRAM` nodes/edges inside `SlideAiService`'s retry loop rather than throwing inside `CodeValidationService` — keeps `CodeValidationService.sanitizeBlock` warn-only for full-deck pipelines while preventing `instaApi.ts` from throwing `INVALID_RESPONSE` on single-slide AI revisions — cost if wrong: LLM responses with empty `VS_TABLE.rows` fail with `502` after 1 retry instead of rendering an empty table.
- Ruling: Normalize `\r\n` to `\n` when measuring the captured prompt summary in `SlideAiEndpointsTests` — StringTemplate 4 emits platform CRLF line endings on Windows, turning 2,500 LF chars into 2,501 CRLF chars in the test assertion while `buildSlidesSummary` enforces `<= 2,500` chars — cost if wrong: none to runtime behavior.
