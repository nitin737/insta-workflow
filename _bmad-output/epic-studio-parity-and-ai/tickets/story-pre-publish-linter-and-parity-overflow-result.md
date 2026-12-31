---
ticket: 1
status: done
baseline_revision: 71659f9634deaa9abdaaafd1a98337591ddcc514
commit: 54753518faf34501724927f27fb1ce13b1432b3d
---

# Story 1 Result — Pre-publish linter and lifted parity overflow warnings

## Summary

Implemented pure client-side pre-publish linting (`publishLinter.ts`), parity overflow measurement across inner constrained blocks (`OVERFLOW_ROOT_SELECTOR` + `OVERFLOW_BLOCK_SELECTOR` with `tolerance = 2`), lifted `overflowBySlide: Record<number, boolean>` state, and non-blocking advisory warning surfaces across `SlideStripBar`, `TabbedSlideEditor`, and `PublishToInstagramAction` in both Classic Studio (`App.tsx`) and Auto-Generate (`AutoGeneratorPage.tsx`).

All changes remain strictly inside Story 1's parallel ownership seam: no `.slide-header` logo markup/CSS changes, no SSR preview toggle/iframe, and no edits to `brandKitStore.ts`, `insta-api/`, `renderer/`, `docs/specs/automation_spec.md`, `_bmad-output/deferred-work.md`, or `_bmad-output/epic-studio-parity-and-ai/epic-studio-parity-and-ai-result.md`.

## Requirements Coverage (`OKR-1`)

- **REQ-01 — Lifted overflow state:** Added `onOverflowChange?: (slideNumber: number, isOverflowing: boolean) => void` on `SlideWrapper` and `BaseSlideProps`, forwarded through `Slide1`–`Slide5`, `DiagramSlide`, and `SlideBlockRenderer`. `App.tsx` and `AutoGeneratorPage.tsx` lift `overflowBySlide` and prune entries outside `1..effectiveTotalSlides`. `SlideWrapper` clears stale `true` entries on unmount or `slideNumber` change via a dedicated effect cleanup.
- **REQ-02 — Parity overflow selectors:** Exported `OVERFLOW_ROOT_SELECTOR` (`.slide-content, .github-hero-center`), `OVERFLOW_BLOCK_SELECTOR` (`.code-block, pre, .slide2-content-split, .s3-content`), and `hasAnyElementOverflow(metricsList, 2)` in `carousel-maker-ui/src/utils/slideHelpers.ts`. Updated `SlideWrapper` to observe and measure both root and all inner constrained block descendants at the stricter `2px` tolerance.
- **REQ-03 — Pure pre-publish linter rules:** Created `carousel-maker-ui/src/utils/publishLinter.ts` (zero React imports, testable via `node --test`) exporting `LintSeverity`, `LintRuleId`, `LintWarning`, `PublishLintInput`, `lintCarouselBeforePublish`, and pure helpers implementing:
  - `CAPTION_LENGTH` (combined `caption` + `"\n\n"` + formatted hashtags `> 2200`, skipped for `STORY`)
  - `HASHTAG_LIMIT` (normalized non-empty count `> 30` strictly, skipped for `STORY`)
  - `MISSING_FINAL_CTA` (checks `QUICKSTART_CTA.ctas` or action verb in `footerAction`/`verdict`/`headline`; excludes `"Swipe →"`; skipped for `STORY` and `REEL`)
  - `CODE_LINE_COUNT` (`> 14` lines across `CODE_DIFF.beforeCode`/`afterCode`, `QUICKSTART_CTA.minimalSetup`, and future-safe optional `code` field such as `STEP_CODE`)
  - `CODE_LINE_WIDTH` (`> 52` chars across the same snippets)
  - `SLIDE_OVERFLOW` (`overflowBySlide[n] === true`, sorted numerically by `slideNumber`)
- **REQ-04 — Advisory warning surfaces (`INV-1`):**
  - `SlideStripBar`: header warning summary badge (`data-testid="slide-strip-lint-summary"`), per-slide amber border/badge (`Overflow` or warning count, `data-testid="slide-strip-warning-<n>"`).
  - `TabbedSlideEditor`: header warning summary badge (`data-testid="editor-lint-summary"`), amber warning dot + `sr-only` label on affected tabs, and advisory warning list box (`data-testid="editor-slide-lint-warnings"`) inside the active tab panel.
  - `PublishToInstagramAction`: warning count badge on the trigger button (`data-testid="publish-btn-lint-badge"`) and live-recomputed advisory warning list (`data-testid="publish-lint-warnings"`) inside the modal using `status-warning` (`#FBBF24`) styling from `carousel-maker-ui/DESIGN.md`. Publish button stays enabled whenever existing hard blockers pass (`totalSlides > 10`, empty `topic`, invalid `scheduledAt`), and the existing `STORY` `OQ-3` notice is unchanged.

## Changed Files

- Created:
  - `carousel-maker-ui/src/utils/publishLinter.ts`
  - `carousel-maker-ui/tests/publishLinter.test.ts`
- Modified:
  - `carousel-maker-ui/src/utils/slideHelpers.ts`
  - `carousel-maker-ui/src/types/carousel.ts`
  - `carousel-maker-ui/src/components/Slides/SlideWrapper.tsx`
  - `carousel-maker-ui/src/components/Slides/Slide1.tsx`
  - `carousel-maker-ui/src/components/Slides/Slide2.tsx`
  - `carousel-maker-ui/src/components/Slides/Slide3.tsx`
  - `carousel-maker-ui/src/components/Slides/Slide4.tsx`
  - `carousel-maker-ui/src/components/Slides/Slide5.tsx`
  - `carousel-maker-ui/src/components/Slides/DiagramSlide.tsx`
  - `carousel-maker-ui/src/components/Slides/SlideBlockRenderer.tsx`
  - `carousel-maker-ui/src/components/SlideStripBar.tsx`
  - `carousel-maker-ui/src/components/TabbedSlideEditor.tsx`
  - `carousel-maker-ui/src/components/EditorPanel.tsx`
  - `carousel-maker-ui/src/components/PublishToInstagramAction.tsx`
  - `carousel-maker-ui/src/App.tsx`
  - `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx`
  - `carousel-maker-ui/src/styles/slide-strip.css`
  - `carousel-maker-ui/src/styles/slide-blocks.css`
  - `carousel-maker-ui/src/styles/publish-modal.css`

## Verification

Note: Worktree initially lacked `carousel-maker-ui/node_modules`; copied locally from main workspace `carousel-maker-ui/node_modules` via `robocopy` (no network, sandboxed).

| Command | Exit Code | Result |
| --- | --- | --- |
| `npm test` (`node --test tests/*.test.ts`) | `0` | 222/222 passed, 66 suites, 0 failed (includes all new `publishLinter.test.ts` boundary checks) |
| `npm run lint` (`oxlint --deny-warnings`) | `0` | 0 warnings, 0 errors (76 files, 91 rules) |
| `npm run typecheck` (`tsc --noEmit`) | `0` | Clean |
| `npm run build` (`vite build`) | `0` | Built in 1.60s |

## Concerns & Incidental Findings

- **Live browser click-through not executed:** Automated unit tests, `oxlint`, `tsc --noEmit`, and `vite build` all passed; interactive DOM rendering of the 31-hashtag / 15-line-snippet Studio flow was not verified in a live browser inside this headless subagent run.
- **Pre-existing worktree noise (untouched):** `git status` reported two long-filename deletions under `_bmad-output/initiative-carousel-studio-v2/...` (Windows path-length limit) and untracked orchestrator result stubs (`epic-studio-parity-and-ai-result.md`, `story-brand-kit-ssr-parity-and-preview-result.md`). None were staged or modified.
- **Existing sample deck note:** `SAMPLE_VARIABLE_DECK_6_SLIDES` contains lines longer than 52 chars (`worker := riverflow.NewClient(driver, &riverflow.Config{`, 56 chars), so `publishLinter.ts` will intentionally emit advisory `CODE_LINE_WIDTH` warnings when that preset is loaded (non-blocking, matching the contract).
