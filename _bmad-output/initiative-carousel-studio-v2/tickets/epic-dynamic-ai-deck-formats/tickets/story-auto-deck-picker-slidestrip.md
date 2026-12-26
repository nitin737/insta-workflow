---
id: 2
type: story
title: "Pick deck format, edit slides with SlideStripBar on /#/auto, and verify OKR-1 suite"
parent: epic-dynamic-ai-deck-formats
covers: ["E01-REQ-07", "E01-REQ-08", "E01-REQ-09", "E01-REQ-10"]
okrs: ["OKR-1"]
invariants: ["INV-6"]
context:
  - carousel-maker-ui/DESIGN.md
  - carousel-maker-ui/src/pages/AutoGeneratorPage.tsx
  - carousel-maker-ui/src/components/SlideStripBar.tsx
  - carousel-maker-ui/src/components/TabbedSlideEditor.tsx
  - carousel-maker-ui/src/services/instaApi.ts
  - carousel-maker-ui/src/utils/slideBlockAdapter.ts
  - carousel-maker-ui/src/App.tsx
  - insta-api/src/main/java/com/instaworkflow/api/service/VisionQaService.java
after: [1]
refined: true
hitl: false
risk: low
---

# Pick deck format, edit slides with SlideStripBar on /#/auto, and verify OKR-1 suite

## Description

This story consumes the `deckFormat` and `slideCount` API contract delivered by Story `1` (`GET /api/v1/carousels/json` and `POST /api/v1/carousels`). `AutoGeneratorPage.tsx` currently enforces a GitHub URL/shorthand, omits deck-format and slide-count controls, hardcodes `"Slides Preview (5 Slide System)"`, and does not mount `SlideStripBar` (already implemented in `App.tsx`).

**What changes:**
- **API client (`instaApi.ts`):** Pass optional `deckFormat` and `slideCount` on `fetchGeneratedCarouselJson` and `submitCarouselJob` (omitting them when unset for legacy callers), allowing free-text topic briefs for non-repo `DeckFormat` choices while keeping GitHub URL validation for `REPO_CARD_LEGACY`.
- **`/#/auto` controls & `SlideStripBar`:** Add `DeckFormat` and `slideCount` (`3`–`10`, defaulting to `6` for non-repo formats) selectors to `AutoGeneratorPage.tsx`, persist them alongside other form settings in `AUTO_STORAGE_KEYS`, mount `SlideStripBar` reusing `slideBlockAdapter.ts` handlers (keeping the existing `> 10` slides warning banner rather than adding a hard cap), show dynamic slide count in the preview header, reset `activeSlideTab` to `1` on regeneration, use stable React keys (`block.id ?? ...`), and preserve local drafts/Brand Kits on errors (`MVP INV-5`).
- **`OKR-1` verification suite:** Add automated test coverage proving all `4` non-repo `DeckFormat` types (`TUTORIAL`, `COMPARISON`, `DIAGRAM_EXPLAINER`, `LISTICLE`) render, trim, and export cleanly alongside legacy 5-slide JSON (`INV-6`). Note: `VisionQaService` defaults to `app.qa.vision-enabled:false` (returning `100, "Vision QA skipped"`), so epic-close `QA >= 80` verification must enable `VISION_QA_ENABLED=true` or run explicit DOM overflow checks.

## Requirements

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

## Invariants & Boundaries

- **INV-6 — Legacy carousel preservation:** Requests omitting `deckFormat` preserve legacy 5-slide behavior and omit `deckFormat`/`slideCount` query/body fields when unset.
- **MVP INV-1 — Backwards compatibility:** Existing `/` Classic Studio `SlideStripBar` and legacy 5-slide drafts work unchanged.
- **MVP INV-2 — Chrome-free exports:** `SlideStripBar` and editor controls never appear inside exported PNG, ZIP, PDF, or upload captures.
- **MVP INV-5 — Graceful backend degradation:** Backend failures never clear active drafts, Brand Kits, or unsaved slide edits.
- Must not change: `DESIGN.md` tokens, Classic Studio `/` layout, or saved draft / Brand Kit recovery flows.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E01-REQ-07 | Select `DIAGRAM_EXPLAINER`, `slideCount=6`, topic `"Event-driven retries"` | Allows non-URL brief; calls API with `deckFormat=DIAGRAM_EXPLAINER&slideCount=6` | Unit test (`node --test`) |
| E01-REQ-07 | Select `REPO_CARD_LEGACY`, topic `"not-a-repo"` | Rejects with existing GitHub URL validation message | Unit test (`node --test`) |
| E01-REQ-08 | Load 6-slide `SlideBlock[]` on `/#/auto`; add, duplicate, reorder, delete via `SlideStripBar` | Preview header count, `activeSlideTab`, and export/upload slide count stay in sync; legacy 5-slide JSON unaffected; adding past `10` shows warning banner | Unit + live browser check |
| E01-REQ-08, MVP INV-2 | Export PNG/ZIP from `/#/auto` after trimming a `DIAGRAM_EXPLAINER` deck | Exported images contain slide content only — zero `SlideStripBar` or editor chrome | Live browser / export check |
| E01-REQ-09 | `fetchGeneratedCarouselJson` with no `deckFormat` / `slideCount` | Built URL omits `deckFormat` and `slideCount` (`INV-6`) | Unit test (`node --test`) |
| E01-REQ-09 | `submitCarouselJob` with `deckFormat=COMPARISON`, `slideCount=5` (and also omitted) | Request JSON includes `deckFormat`/`slideCount` when provided and omits them when unset | Unit test (`node --test`) |
| E01-REQ-09 | Mock `400`/`500`/network error from `insta-api` while a draft is loaded | Displays inline error; active draft, Brand Kit, and slide JSON remain intact | Unit + browser check |
| E01-REQ-10 | Run automated test suite across all `4` non-repo formats (`TUTORIAL`, `COMPARISON`, `DIAGRAM_EXPLAINER`, `LISTICLE`) + legacy 5-slide payload | All tests exit `0`; `OKR-1` evidence (including `VISION_QA_ENABLED=true` or DOM overflow check notes) recorded in result receipt | `node --test`, `tsc --noEmit`, `oxlint`, `vite build`, batch check |

Verify: In `carousel-maker-ui`, run `node --test`, `npx tsc --noEmit`, `npx oxlint`, and `npm run build` (all exit `0`), then open `/#/auto`, generate or load a 6-slide `DIAGRAM_EXPLAINER` deck, reorder and delete a slide in `SlideStripBar`, and confirm exported PNG/ZIP contains no editor chrome.

## References

- parent — `_bmad-output/initiative-carousel-studio-v2/tickets/epic-dynamic-ai-deck-formats/epic-dynamic-ai-deck-formats.md`, section Requirements
- design — `carousel-maker-ui/DESIGN.md`
- code — `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx`
- code — `carousel-maker-ui/src/components/SlideStripBar.tsx`
- code — `carousel-maker-ui/src/components/TabbedSlideEditor.tsx`
- code — `carousel-maker-ui/src/services/instaApi.ts`
- code — `carousel-maker-ui/src/utils/slideBlockAdapter.ts`
- code — `carousel-maker-ui/src/App.tsx`
- code — `insta-api/src/main/java/com/instaworkflow/api/service/VisionQaService.java`

## Notes

- Decision: 2026-12-26 — Non-repo `deckFormat` default slide count mirrors Story `1` (`6`, selectable `3`–`10`).
- Decision: 2026-12-26 — Keep `hitl: false` and reuse `carousel-maker-ui/DESIGN.md` tokens without a separate Sally UX run; verify `QA >= 80` at epic close with `VISION_QA_ENABLED=true` or explicit DOM overflow checks (since `VisionQaService` defaults to disabled returning `100`).
- Implementation hygiene: Reset `activeSlideTab` to `1` in `generateMutation.onSuccess` (avoiding out-of-range tab when regenerating a shorter deck) and use `key={block.id ?? ...}` on `SlideBlockRenderer` list items in `AutoGeneratorPage.tsx`.
