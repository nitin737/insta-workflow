---
id: 1
type: story
title: "Pre-publish linter and lifted parity overflow warnings"
parent: "epic-studio-parity-and-ai"
covers: ["REQ-01", "REQ-02", "REQ-03", "REQ-04"]
okrs: ["OKR-1"]
invariants: ["INV-1"]
context:
  - carousel-maker-ui/DESIGN.md
  - carousel-maker-ui/src/components/Slides/SlideWrapper.tsx
  - carousel-maker-ui/src/utils/slideHelpers.ts
  - carousel-maker-ui/src/components/TabbedSlideEditor.tsx
  - carousel-maker-ui/src/components/PublishToInstagramAction.tsx
  - _bmad-output/epic-studio-parity-and-ai/arch-epic-contracts/arch-epic-contracts.md
after: []
refined: true
hitl: false
risk: low
---

# Pre-publish linter and lifted parity overflow warnings

## Description

Surface pre-publish warnings and per-slide overflow indicators before a creator queues a post, using zero backend calls.

- **Lifted overflow state:** Move `SlideWrapper`'s existing local overflow result up to Studio workspace state so `SlideStripBar`, `TabbedSlideEditor`, and `PublishToInstagramAction` all know which slides overflow.
- **Parity selectors:** Measure inner constrained blocks (`.code-block`, `pre`, `.slide2-content-split`, `.s3-content`) in addition to `.slide-content, .github-hero-center`, keeping Studio's stricter `2px` tolerance.
- **Pure linter module:** Add `carousel-maker-ui/src/utils/publishLinter.ts` (zero React imports, testable via `node --test`) emitting non-blocking advisory warnings for caption length, hashtag cap (`> 30` only), final CTA, code line count/width, and lifted overflow.

## Requirements

- **REQ-01 (OKR-1) — Lifted overflow state:** WHEN `SlideWrapper` detects an overflow change for `slideNumber`, `SlideWrapper` shall invoke `onOverflowChange(slideNumber, isOverflowing)` so workspace state stores `overflowBySlide: Record<number, boolean>`.
- **REQ-02 (OKR-1) — Parity overflow selectors:** WHILE measuring overflow, `SlideWrapper` shall evaluate `hasElementOverflow(metrics, 2)` on both `.slide-content, .github-hero-center` and every `.code-block, pre, .slide2-content-split, .s3-content` descendant.
- **REQ-03 (OKR-1) — Pure pre-publish linter rules:** WHEN `lintCarouselBeforePublish(input)` runs, it shall return `LintWarning[]` covering `CAPTION_LENGTH` (combined caption + `"\n\n"` + hashtags `> 2200`), `HASHTAG_LIMIT` (count `> 30` only), `MISSING_FINAL_CTA` (missing action verb/CTA on final slide), `CODE_LINE_COUNT` (`> 14` lines), `CODE_LINE_WIDTH` (`> 52` chars), and `SLIDE_OVERFLOW` (`overflowBySlide[n] === true`), skipping caption/hashtag/CTA rules for `STORY` and CTA rules for `REEL`.
- **REQ-04 (OKR-1) — Advisory warning surfaces:** WHEN any `LintWarning` exists, `carousel-maker-ui` shall show non-blocking badges/messages in `SlideStripBar`, `TabbedSlideEditor`, and `PublishToInstagramAction` while keeping publish enabled when no hard blocker fires.

## Invariants & Boundaries

- Binding invariants: `INV-1` (non-blocking client-side linter, zero network calls).
- Must not change: Existing hard blockers (`totalSlides > 10`, empty `topic`, invalid `scheduledAt`), `STORY` `OQ-3` notice, or `insta-api`/`renderer` code.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| REQ-03 | `caption` + hashtags = `2201` chars (`CAROUSEL`) | Returns `CAPTION_LENGTH` warning | `node --test tests/*.test.ts` |
| REQ-03 | `30` hashtags vs `31` hashtags (`CAROUSEL`) | `30` returns no `HASHTAG_LIMIT`; `31` returns `HASHTAG_LIMIT` | `node --test tests/*.test.ts` |
| REQ-03 | `STORY` with `>2200` caption and no CTA | Skips `CAPTION_LENGTH`, `HASHTAG_LIMIT`, `MISSING_FINAL_CTA` | `node --test tests/*.test.ts` |
| REQ-03 | Code block with `15` lines or `53`-char line | Returns `CODE_LINE_COUNT` / `CODE_LINE_WIDTH` with `slideNumber` | `node --test tests/*.test.ts` |
| REQ-01, REQ-02, REQ-04 | Long code block overflows `.code-block` in Studio | Overflow badge appears on slide, `SlideStripBar`, `TabbedSlideEditor`, and `PublishToInstagramAction`; publish button stays enabled | Live Studio + `oxlint` + `tsc --noEmit` |

Verify: In `carousel-maker-ui`, run `npm test`, `npm run lint`, `npm run typecheck`, and `npm run build`, then add 31 hashtags and a 15-line code snippet in Studio and confirm advisory warnings appear without disabling publish.

## References

- parent — `_bmad-output/epic-studio-parity-and-ai/epic-studio-parity-and-ai.md`, section Requirements
- design — `carousel-maker-ui/DESIGN.md`
- architecture — `_bmad-output/epic-studio-parity-and-ai/arch-epic-contracts/arch-epic-contracts.md` (`AD-8`)
