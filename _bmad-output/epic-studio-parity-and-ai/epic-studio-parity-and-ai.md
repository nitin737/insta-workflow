---
type: epic
title: "Studio Parity, SlideBlock v2, Per-Slide AI & Pre-Publish Linter"
status: done
covers: []
okrs: ["OKR-1", "OKR-2", "OKR-3", "OKR-4"]
invariants: ["INV-1", "INV-2", "INV-3", "INV-4", "INV-5", "INV-6"]
sources:
  - _bmad-output/epic-studio-parity-and-ai/arch-epic-contracts/arch-epic-contracts.md
  - _bmad-output/epic-studio-parity-and-ai/arch-epic-contracts/contract.yaml
  - docs/specs/automation_spec.md
  - carousel-maker-ui/DESIGN.md
companions:
  - _bmad-output/epic-studio-parity-and-ai/arch-epic-contracts/arch-epic-contracts.md
  - _bmad-output/epic-studio-parity-and-ai/arch-epic-contracts/contract.yaml
  - carousel-maker-ui/DESIGN.md
after: []
refined: true
risk: high
---

# Studio Parity, SlideBlock v2, Per-Slide AI & Pre-Publish Linter

## Description

Close the parity gap between Studio previews and server SSR rendering, add three focused non-repo `SlideBlock` archetypes (`STEP_CODE`, `VS_TABLE`, `HOOK_STAT`), enable synchronous per-slide AI revisions and 3 caption/hook variants, and surface non-blocking pre-publish lint and lifted overflow warnings across `carousel-maker-ui`, `insta-api`, and `renderer`. Grounded in Winston's [arch-epic-contracts.md](arch-epic-contracts/arch-epic-contracts.md) and [contract.yaml](arch-epic-contracts/contract.yaml).

## Outcome

Creators edit, lint, and preview carousels in Studio knowing SSR auto-published renders match their Brand Kit, pick from richer non-repo slide layouts, and polish individual slides and captions without rewriting entire decks.

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-1 | Pre-publish issue visibility in Studio before queuing | Local-only `SlideWrapper` overflow badge; no caption/hashtag/CTA/code linter | Lifted overflow map + pure `publishLinter.ts` catching caption `>2200`, hashtags `>30`, final CTA, code lines/width, and overflow | All 6 rules verified by `node --test` and surfaced in `SlideStripBar`, `TabbedSlideEditor`, and `PublishToInstagramAction` | Zero false positives on valid baseline decks | Unit tests + live Studio check | S1 |
| OKR-2 | Brand Kit visual parity between Studio and SSR output | `RenderingService` omits Brand Kit tokens; `renderer` has no `.woff2` fonts, `bgStyle`, or header logo; no SSR preview | `theme` + `brand` forwarded; `logoDataUrl` in both headers; bundled `.woff2` fonts; `bgStyle` CSS; `SINGLE_IMAGE` `ctaFooter`; HTML preview proxy | Sandboxed `<iframe sandbox="">` preview renders identically to Playwright SSR output with zero external requests | Reconciled `logoDataUrl` (`png/jpeg/jpg/webp`, UTF-8 `<= 512 KB`) & `initials <= 4` tests green across UI and API | `fastTest --offline`, `renderer` test suite, live Studio preview check | S2 |
| OKR-3 | Non-repo deck `SlideBlock` layout variety | 6 `SlideBlock` types | 9 `SlideBlock` types (`STEP_CODE`, `VS_TABLE`, `HOOK_STAT`) wired across `insta-api`, `renderer`, and `carousel-maker-ui` | Updated `TUTORIAL`, `COMPARISON`, and `LISTICLE` prompts + `CodeValidationService` sanitization for `STEP_CODE` | Zero overflow on sample 6-slide decks using all 3 new archetypes | Java/TS/renderer unit tests + prompt inspection | S3 |
| OKR-4 | Single-slide editing & caption iteration without full-deck regen | Full-deck regeneration only | Synchronous `slide-revisions` (type-locked `REGENERATE`/`SHORTEN`) + `caption-variants` (3 variants) + Studio UI controls | Mocked `ChatModel` tests prove `502` on type mismatch after max 1 retry and exact 3-variant payload | Zero `Job` rows created and zero unclosed virtual-thread executors | `fastTest --offline` + live Studio click check | S4 |

## Invariants

- **INV-1 — Non-blocking linter:** `publishLinter.ts` shall run deterministically in the browser with zero network calls and shall emit advisory warnings without replacing existing hard publish blockers (`totalSlides > 10`, empty `topic`, invalid `scheduledAt`).
- **INV-2 — Unified raster logo validation:** Both `carousel-maker-ui` and `insta-api` (plus `renderer`) shall allowlist `logoDataUrl` strictly against `^data:image/(?:png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$` (case-insensitive) with UTF-8 byte length `<= 512 * 1024`, drop `gif` support, and cap `initials` at `4` characters.
- **INV-3 — Offline SSR fonts:** `renderer` shall embed bundled `.woff2` font subsets as `@font-face` `data:font/woff2;base64,...` URIs for the active `fontPair` and shall emit zero external `<link href="https://...">` tags so Playwright's `installNetworkGuard` never blocks font loading.
- **INV-4 — Format CTA parity:** `renderer` shall force `footerAction = ""` when `format === 'story'` (`OQ-3`), shall apply non-blank `brand.ctaFooter` (else `"Save Post 🔖"`) when `format === 'single'`, and shall apply the Brand Kit non-final-slide rule for `carousel`/`pdf`/`reel`.
- **INV-5 — Isolated SSR preview proxy:** `carousel-maker-ui` shall request SSR HTML exclusively through `insta-api` `POST /api/v1/carousels/ssr-previews` and render HTML inside `<iframe sandbox="" srcDoc={html}>`; the preview path shall never acquire `RenderingService.browserLock` and `renderer/src/server.ts` shall emit zero browser CORS headers.
- **INV-6 — Synchronous type-locked AI boundary:** `POST /api/v1/carousels/slide-revisions` and `POST /api/v1/carousels/caption-variants` shall run synchronously on the request thread (zero unclosed virtual-thread executors), persist zero `Job` rows, stay restricted to localhost/private networking until `auth-service` JWT lands, retry at most once on malformed/mismatched LLM output, and return `502 Bad Gateway` when `SlideBlock.type` differs from the request.

## Requirements

- **REQ-01 (OKR-1) — Lifted overflow state:** WHEN `SlideWrapper` detects an overflow change on any slide, `carousel-maker-ui` shall lift `{ [slideNumber]: boolean }` into workspace state via `onOverflowChange`.
- **REQ-02 (OKR-1) — Parity overflow selectors:** WHILE measuring overflow in Studio, `SlideWrapper` shall inspect both the slide content target (`.slide-content, .github-hero-center`) and inner constrained blocks (`.code-block, pre, .slide2-content-split, .s3-content`) using `hasElementOverflow(metrics, 2)`.
- **REQ-03 (OKR-1) — Pure pre-publish linter rules:** WHEN `lintCarouselBeforePublish` runs, it shall flag `CAPTION_LENGTH` (combined caption + hashtags `> 2200` chars), `HASHTAG_LIMIT` (count `> 30` only), `MISSING_FINAL_CTA` (missing action verb/CTA on final slide), `CODE_LINE_COUNT` (`> 10` lines; tightened from `14` in `7d84f44`), `CODE_LINE_WIDTH` (`> 52` chars), and `SLIDE_OVERFLOW` (`overflowBySlide[n] === true`), skipping caption/hashtag/CTA rules for `STORY` and CTA rules for `REEL`.
- **REQ-04 (OKR-1) — Advisory warning surfaces:** WHEN any lint rule or overflow triggers, `carousel-maker-ui` shall display non-blocking warning indicators in `SlideStripBar`, `TabbedSlideEditor`, and `PublishToInstagramAction` without disabling publish when hard blockers pass.
- **REQ-05 (OKR-2) — Header logo & unified validation:** WHEN a Brand Kit supplies a valid `logoDataUrl`, both Studio and SSR `SlideWrapper` components shall render `<img className="slide-header-logo">` at `36px × 36px` inside `.slide-header` beside `.slide-badge`, omitting the `<img>` when absent or invalid under `INV-2`.
- **REQ-06 (OKR-2) — Bundled `.woff2` fonts:** WHEN `renderer` builds HTML for `space-jetbrains` or `editorial-mono`, `renderer` shall inline base64 `@font-face` rules from `renderer/src/assets/fonts/` (`Space Grotesk` `500/700`, `JetBrains Mono` `400/600/700`, and open-license serif `Lora` or `Source Serif 4` `600/700`), emitting zero font bytes for `system-mono`.
- **REQ-07 (OKR-2) — Brand Kit SSR forwarding & `bgStyle` CSS:** WHEN `RenderingService` renders a job with a persisted `brandKitId`, `RenderingService` shall load `BrandKitEntity` and send both `theme` (colors, `bgStyle`, `fontPair`) and `brand` (`name`, `handle`, `initials`, `logoDataUrl`, `bgStyle`, `fontPair`, `ctaFooter`, `isCustom`) to `renderer`, which applies `.slide-inner--bg-solid`, `.slide-inner--bg-grid`, or `.slide-inner--bg-radial` matching `brand-kits.css` when `isCustom` is true.
- **REQ-08 (OKR-2) — Single-frame CTA override:** WHEN `renderer` renders `format: 'single'`, it shall render non-blank `brand.ctaFooter` (else `"Save Post 🔖"`), and WHEN `format: 'story'`, it shall render `""`.
- **REQ-09 (OKR-2) — SSR HTML preview proxy:** WHEN Studio calls `POST /api/v1/carousels/ssr-previews` with `slides` (or `slide1..5`) and `brandKitId` or inline `brandTokens`, `insta-api` shall proxy to `renderer` `POST /render` without Playwright and Studio shall render the returned HTML inside `<iframe sandbox="" srcDoc={html}>`.
- **REQ-10 (OKR-2) — Parity fallback & error handling:** IF `job.brandKitId` is missing or deleted, THEN `RenderingService` shall log one `WARN` naming `brandKitId` and render without brand overrides; IF `renderer` is unconfigured or unreachable during `ssr-previews`, THEN `insta-api` shall return `503 Service Unavailable` with `{"error": "..."}`.
- **REQ-11 (OKR-3) — `SlideBlock` v2 schema parity:** `SlideBlock.java`, `carousel-maker-ui/src/types/carousel.ts`, and `renderer/src/renderer/renderTemplate.tsx` (`TYPE_TO_TEMPLATE`) shall support `STEP_CODE` (`stepNumber 1..10`, `headline`, `instruction`, `code <= 10` lines; tightened from `14` in `7d84f44`), `VS_TABLE` (`headline`, `optionALabel`, `optionBLabel`, `rows 1..6`, `verdict`), and `HOOK_STAT` (`variant: stat|quote`, `kicker`, `value <= 140` chars, `headline`, `attribution`).
- **REQ-12 (OKR-3) — Backend sanitization & storyboard support:** `CodeValidationService` shall extract a single-block sanitize helper handling `CODE_DIFF`, `QUICKSTART_CTA`, and `STEP_CODE` (`stripMarkdownFences`, unbalanced-delimiter warning, `gofmt` for Go), and `ReelStoryboardService` shall handle `STEP_CODE`, `VS_TABLE`, and `HOOK_STAT` in `sanitizeSlideBlock`, `extractHeadline`, `extractCode`, and `extractLanguage`.
- **REQ-13 (OKR-3) — Renderer & Studio templates:** `renderer` shall render `step-code`, `vs-table`, and `hook-stat` forwarding `slideNumber`, `totalSlides`, `footerAction`, and `brand`, and `carousel-maker-ui` shall wire all 3 components through `SlideBlockRenderer`, `slideBlockAdapter.ts`, and `TabbedSlideEditor`, replacing hardcoded `"6 SlideBlock"` copy in `SlideStripBar.tsx` and `App.tsx`.
- **REQ-14 (OKR-3) — Prompt updates:** `deck-tutorial-prompt.st`, `deck-comparison-prompt.st`, and `deck-listicle-prompt.st` shall document and allow `STEP_CODE`, `VS_TABLE`, and `HOOK_STAT` within overflow caps (`STEP_CODE.code <= 10` lines, `VS_TABLE.rows <= 6`, `HOOK_STAT.value <= 140` chars).
- **REQ-15 (OKR-4) — Per-slide AI revision endpoint:** WHEN Studio calls `POST /api/v1/carousels/slide-revisions` with `mode` (`REGENERATE`/`SHORTEN`), `slide`, and `topic`, `insta-api` shall call `ChatModel` synchronously via `SingleSlidePayload`, sanitize with `CodeValidationService.sanitizeBlock`, retry at most once on malformed/mismatched `SlideBlock.type`, and return `502 Bad Gateway` if `type` still mismatches.
- **REQ-16 (OKR-4) — Caption variants endpoint:** WHEN Studio calls `POST /api/v1/carousels/caption-variants` with `topic` and `slides` (`1..10`), `insta-api` shall extract slide headlines/takeaways (bounded prompt `<= 2,500` chars) and return exactly `3` variants (`angle`, `hook`, `caption <= 2200`, `hashtags 5..8`).
- **REQ-17 (OKR-4) — Studio per-slide AI UI:** Studio shall provide `"Regenerate this slide"`, `"Shorten to fit"`, and `"Generate 3 caption/hook variants"` actions that update only the targeted slide or caption/hashtags on `200 OK` and leave current editor state untouched on `400`/`502` error with a visible error banner.
- **REQ-18 (OKR-4) — Request validation bounds:** IF `slide-revisions` or `caption-variants` receives invalid `mode`, unsupported `SlideBlock.type`, missing `topic`/`slides`, or strings exceeding contract caps (`topic > 200`, `instruction > 400`, `neighborContext > 140`, `currentCaption > 2200`), THEN `insta-api` shall return `400 Bad Request` with `{"error": "..."}` without calling the LLM.

## Story Coverage Matrix

| Story | Chunky Vertical Slice | Requirements Covered | Binding Invariants | OKRs Moved |
| --- | --- | --- | --- | --- |
| **S1** | Pre-publish linter & lifted parity overflow warnings (`carousel-maker-ui`) | REQ-01, REQ-02, REQ-03, REQ-04 | INV-1 | OKR-1 |
| **S2** | Brand Kit SSR parity & sandboxed SSR HTML preview (all 3 services) | REQ-05, REQ-06, REQ-07, REQ-08, REQ-09, REQ-10 | INV-2, INV-3, INV-4, INV-5 | OKR-2 |
| **S3** | Non-repo `SlideBlock` v2 archetypes (`STEP_CODE`, `VS_TABLE`, `HOOK_STAT`) | REQ-11, REQ-12, REQ-13, REQ-14 | INV-2, INV-3, INV-4 | OKR-3 |
| **S4** | Per-slide AI revisions & 3 caption/hook variants (`insta-api` + UI) | REQ-15, REQ-16, REQ-17, REQ-18 | INV-6 | OKR-4 |

## Done when

- Studio lifts overflow state with parity selectors and displays non-blocking `publishLinter.ts` warnings including `HASHTAG_LIMIT` at `> 30` only (`OKR-1`, `INV-1`).
- SSR output renders Brand Kit colors, `bgStyle`, bundled `.woff2` fonts (including open-license serif for `editorial-mono`), header `logoDataUrl`, and `SINGLE_IMAGE` `ctaFooter` (`STORY` empty), matching Studio's sandboxed iframe preview (`OKR-2`, `INV-2`–`INV-5`).
- `STEP_CODE`, `VS_TABLE`, and `HOOK_STAT` round-trip across `insta-api`, `renderer`, prompts, and Studio with zero overflow on baseline sample decks (`OKR-3`).
- `slide-revisions` and `caption-variants` pass mocked `ChatModel` unit tests (including `502` type-lock enforcement and `400` input validation) and update single slides/captions cleanly in Studio (`OKR-4`, `INV-6`).
- `docs/specs/automation_spec.md` matches the shipped endpoints, `SlideBlock` v2 types, and Brand Kit forwarding; `node --test`, `npm run lint`, `npm run typecheck`, `renderer` tests, and `insta-api` `fastTest --offline` all pass.

## Boundaries

- Non-goal: `auth-service` JWT resource-server wiring and LLM rate limiting (per locked decision, `slide-revisions` and `caption-variants` stay localhost/private-only).
- Non-goal: `ReelRenderingService` full `brand` + `theme` scene HTML forwarding (`OQ-C`, deferred out of S2 to keep blast radius bounded).
- Non-goal: Deferred debt items `F30` (SSE emitter leak) and `F31` (unclosed virtual-thread executors).
- Non-goal: Flyway DB migrations (`brand_kits`, `jobs.brand_kit_id`, and `jobs.carousel_json` already exist).

## References

- architecture — `_bmad-output/epic-studio-parity-and-ai/arch-epic-contracts/arch-epic-contracts.md`
- contract — `_bmad-output/epic-studio-parity-and-ai/arch-epic-contracts/contract.yaml`
- design — `carousel-maker-ui/DESIGN.md`
- spec — `docs/specs/automation_spec.md`

## Notes

- Decision: 2026-12-30 — `logoDataUrl` renders inside slide headers on both Studio and SSR (`INV-2`, `REQ-05`).
- Decision: 2026-12-30 — Bundle `.woff2` fonts in `renderer`, including an open-license serif (`Lora` or `Source Serif 4`) for `editorial-mono` (`INV-3`, `REQ-06`).
- Decision: 2026-12-30 — `SINGLE_IMAGE` overrides `"Save Post 🔖"` with Brand Kit `ctaFooter`; `STORY` stays empty (`INV-4`, `REQ-08`).
- Decision: 2026-12-30 — SSR Preview uses sandboxed HTML `<iframe>` via `insta-api` proxy `POST /api/v1/carousels/ssr-previews` (`INV-5`, `REQ-09`).
- Decision: 2026-12-30 — Hashtag linter warns strictly at `> 30` (`REQ-03`).
- Decision: 2026-12-30 — Lock `REGENERATE` to current `SlideBlock.type` and keep `slide-revisions` / `caption-variants` localhost/private-only until `auth-service` JWT lands (`INV-6`, `REQ-15`).
- Decision: 2026-12-30 — User approved 4-story slice (`S1 → S2 → S3 → S4`), `S4 after = [3]`, keeping `ReelRenderingService` scene forwarding (`OQ-C`) out of S2, skipping dedicated `ux-epic` (relying on `DESIGN.md` + inline contracts), and detailing all 4 stories now.
- Decision: 2026-12-31 — Closed epic (`status: done`) after retrospective (`accepted-with-open-items`) and closure validation. Accepted `CODE_MAX_LINES = 10` (from `7d84f44`), Classic-Studio-only scope for Story 4 (`/auto` stays read-only for captions), and kept `F35`, `F36`, and `F37` (plus Story 3/4 live QA) deferred in `_bmad-output/deferred-work.md`.
