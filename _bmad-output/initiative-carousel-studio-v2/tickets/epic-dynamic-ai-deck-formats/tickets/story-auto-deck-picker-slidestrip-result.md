---
title: "Pick deck format, edit slides with SlideStripBar on /#/auto, and verify OKR-1 suite"
ticket: 2
status: built
interactive: true
review: medium
baseline_revision: "98c350b41d76ffe5728587b462dd934a56893b70"
---

## Summary

Added `DeckFormat` and `slideCount` (`3`–`10`, default `6` for non-repo decks) support to `carousel-maker-ui/src/services/instaApi.ts` and `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx`, mounted `SlideStripBar` on `/#/auto` with dynamic slide counts and `REPO_HERO` fallbacks, added the `OKR-1` test suite in `carousel-maker-ui/tests/dynamicDeckFormats.test.ts`, and updated `docs/specs/automation_spec.md` §3A (plus §2 overview and §3B SSR/QR guardrail notes) for E01 close.

## Verification & AC Proof

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E01-REQ-07 | `instaApi.ts:18-77,327-363`, `AutoGeneratorPage.tsx:103-131,913-1000` | `node --test tests/*.test.ts` (`dynamicDeckFormats.test.ts`) | Passed (182/182): non-repo `DIAGRAM_EXPLAINER` allows free-text brief and sends `deckFormat`/`slideCount`; `REPO_CARD_LEGACY` preserves GitHub URL validation; defaults to `6` clamped `3..10`. |
| E01-REQ-08 | `AutoGeneratorPage.tsx:390-430,691-695,789-798,1162-1235,1345-1365` | `node --test tests/*.test.ts` (`dynamicDeckFormats.test.ts`) + `npx tsc --noEmit` + `npx oxlint` + `npm run build` | Passed: `SlideStripBar` mounted on `/#/auto`, add/duplicate/reorder/delete adapters keep slide counts in sync, `>10` slides flags upload cap warning without hard cap, `activeSlideTab` resets to `1` on regeneration, stable `block.id` keys, `REPO_HERO` fallback preserved. |
| E01-REQ-09 | `instaApi.ts:242-265,327-363,717-735`, `AutoGeneratorPage.tsx:1039-1046` | `node --test tests/*.test.ts` (`dynamicDeckFormats.test.ts`, `instaApi.test.ts`) | Passed: `deckFormat`/`slideCount` omitted when unset (`INV-6`) and `slideCount` guarded to non-repo integer values on `submitCarouselJob`; HTTP/network/validation errors stay inline without clearing drafts, Brand Kits, or slide JSON. |
| E01-REQ-10 (`OKR-1`) | `carousel-maker-ui/tests/dynamicDeckFormats.test.ts` + Story 1 `DynamicDeckFormatsTests.java` | `node --test tests/*.test.ts` (182/182), `npx tsc --noEmit` (0), `npx oxlint` (0 warnings/errors), `vite build` (601ms) | Automated suite passed across all 4 non-repo formats (`TUTORIAL`, `COMPARISON`, `DIAGRAM_EXPLAINER`, `LISTICLE`) + legacy 5-slide JSON. Live `VISION_QA_ENABLED=true` / DOM overflow batch gate: `NOT VERIFIED`. |
| INV-6 | `instaApi.ts:242-265,327-363,717-735`, `docs/specs/automation_spec.md` §3A | `node --test tests/*.test.ts` | Passed: omitted `deckFormat` keeps legacy 5-slide behavior and omits `deckFormat`/`slideCount` fields. |
| Live `/#/auto` browser & chrome-free DOM check (`MVP INV-2`) | `carousel-maker-ui/src/styles/slide-strip.css` | Playwright against `http://localhost:3000/?v=2#/auto` (`1037×683`) | **PASS (after CSS fix):** Caught `.slide-strip-bar` overflowing left underneath `.editor-panel` (`left: 262px`, `aside.right: 420px`) due to missing `width: 100%; max-width: 100%; min-width: 0;`. Patched `slide-strip.css`, rebuilt UI + container, re-verified `strip.left=452, right=990` inside `main` (`420..1037`), internal horizontal scroll (`892/512`), `DIAGRAM_EXPLAINER` brief mode, non-destructive inline HTTP `500` alert, **Move slide 1 right** (`S1 Diagram`, `S2 Pain`), **Delete slide 1** (`5 Slides · Variable Deck`, `renderedSlides: 5`), `hasEditorChrome: false` on all rendered slides, and `0` text/content overflow (only decorative off-edge glow divs & SVG `<defs>`). PNG/ZIP binary export click & live Gemini `VISION_QA_ENABLED=true` gate remain blocked on upstream Gemini `503`. |

## Review

- **Level:** `medium` (fresh independent `research` subagent `cd3862ea-aefe-4f34-8cc5-9c56ab4518e5`; default host subagent fallback, no custom reviewer target configured).
- **Verdict:** 3 findings + 1 minor doc note; all 4 fixed and re-verified fresh (`182/182` tests, `tsc`, `oxlint`, `vite build` all exit `0`).
  - **Fixed (`Low–Medium`):** Added `REPO_HERO` fallback inside `resolveBaseFileName` and `defaultPublishTopic` in `AutoGeneratorPage.tsx` after `SlideStripBar` converts legacy decks into `slides[]`.
  - **Fixed (`Low`):** Guarded `slideCount` in `submitCarouselJob` (`instaApi.ts`) on `isNonRepoDeckFormat` and `Number.isInteger`; added regression assertion in `dynamicDeckFormats.test.ts`.
  - **Fixed (`Low`):** Updated `generateMutation.onSuccess` in `AutoGeneratorPage.tsx` to read submitted `variables.deckFormat` rather than closure state.
  - **Fixed (`Doc`):** Updated `docs/specs/automation_spec.md` step 2 `GENERATING` overview wording to match §3A.
- **Coverage gaps:** Live browser `/#/auto` interaction, PNG/ZIP chrome-free visual inspection, and live `VISION_QA_ENABLED=true` / DOM overflow `OKR-1` batch gate remain `NOT VERIFIED`.
