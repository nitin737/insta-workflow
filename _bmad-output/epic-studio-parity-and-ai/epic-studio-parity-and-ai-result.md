---
status: in-progress
epic: epic-studio-parity-and-ai
wave: "S1+S2+S3 complete; S4 pending"
integration_branch: feat/epic-studio-parity-and-ai
baseline_revision: 71659f9634deaa9abdaaafd1a98337591ddcc514
head_commit: 9f98209
interactive: true
review: medium
per_item_review: none
---

# Epic Result — Studio Parity, SlideBlock v2, Per-Slide AI & Pre-Publish Linter

Wave 1 (**Story 1** and **Story 2**) implemented in parallel isolated worktrees, merged cleanly onto `feat/epic-studio-parity-and-ai`, independently reviewed across 2 parallel read-only reviewers (`medium`), and fixed in `9f98209`. **Story 3** (`STEP_CODE`, `VS_TABLE`, `HOOK_STAT`) and **Story 4** (per-slide AI revisions & caption variants) remain in `backlog` and were not requested in this run.

## Items

| Story | Title | Status | Implementation / Merge SHA | Result File | Notes |
| --- | --- | --- | --- | --- | --- |
| S1 | Pre-publish linter and lifted parity overflow warnings | built | `5475351` / `1c90ddd` (merged `4d5b8d4`) | [`tickets/story-pre-publish-linter-and-parity-overflow-result.md`](tickets/story-pre-publish-linter-and-parity-overflow-result.md) | 222/222 UI tests at worker tip |
| S2 | Brand Kit SSR parity and sandboxed SSR HTML preview | built | `9c6784c` / `0cc3b17` (merged `758c249`) | [`tickets/story-brand-kit-ssr-parity-and-preview-result.md`](tickets/story-brand-kit-ssr-parity-and-preview-result.md) | 193 insta-api, 16 renderer, 207 UI tests at worker tip |
| Review fixes | Post-review confirmed defects across UI, `renderer`, `insta-api` | built | `9f98209` | See `## Review` below | 7 defects fixed & re-verified |
| S3 | Non-repo SlideBlock v2 archetypes (`STEP_CODE`, `VS_TABLE`, `HOOK_STAT`) | built | Branch `feat/story-3-slideblock-v2-archetypes` | [`tickets/story-slideblock-v2-archetypes-result.md`](tickets/story-slideblock-v2-archetypes-result.md) | 201 insta-api, 17 renderer, 229 UI tests; medium review fixed 8 findings |
| S4 | Per-slide AI revisions and 3 caption/hook variants | backlog | — | — | Unblocked now (`after: [3]`) |

## Verification (Final Integrated Tree `9f98209`)

| Service | Command | Result |
| --- | --- | --- |
| `carousel-maker-ui` | `npm test` | PASS (`228/228`, 67 suites) |
| `carousel-maker-ui` | `npm run lint` | PASS (`0` warnings, `0` errors) |
| `carousel-maker-ui` | `npm run typecheck` | PASS (`tsc --noEmit`) |
| `carousel-maker-ui` | `npm run build` | PASS (`vite build`, 624ms) |
| `renderer` | `npm run build:css` | PASS (163ms) |
| `renderer` | `npm test` | PASS (`16/16`) |
| `insta-api` | `.\gradlew.bat fastTest --offline` | PASS (`BUILD SUCCESSFUL` in 54s, incl. full `WebApplicationContext` MockMvc test) |
| Live browser QA | Click-through in running Studio (`31` hashtags, `15`-line snippet, **Preview Actual SSR Render** with custom Brand Kit) | **NOT VERIFIED** (headless run) |

## Verification & AC Proof

| ID | Criterion | Proof / Status |
| --- | --- | --- |
| REQ-01 (OKR-1) | `SlideWrapper` lifts `overflowBySlide` via `onOverflowChange` | PASS — `story-pre-publish-linter-and-parity-overflow-result.md` + `App.tsx` / `AutoGeneratorPage.tsx` merged |
| REQ-02 (OKR-1) | Parity overflow selectors with `tolerance = 2` | PASS — `slideHelpers.ts` + `SlideWrapper.tsx` + `tests/publishLinter.test.ts` |
| REQ-03 (OKR-1) | Pure `publishLinter.ts` (6 rules, hashtag `> 30` only, `STORY`/`REEL` skips) | PASS — `npm test` (`228/228`) |
| REQ-04 (OKR-1) | Non-blocking advisory badges in `SlideStripBar`, `TabbedSlideEditor`, `PublishToInstagramAction` | PASS (unit/build) / Live UI **NOT VERIFIED** |
| REQ-05 (OKR-2) | Header `36×36px` logo + unified raster validation (`png|jpeg|jpg|webp`, UTF-8 `<= 512 KB`, `initials <= 4`, legacy GIF stripped on read) | PASS — `brandKitStore.test.ts`, `WorkspaceSyncControllerTests`, `server.test.ts` |
| REQ-06 (OKR-2) | Bundled SIL OFL `.woff2` fonts per active `fontPair`, zero bytes for `system-mono`, zero external `<link>` tags | PASS — `renderer/src/assets/fonts/` + `renderer/src/server.test.ts` (`16/16`) |
| REQ-07 (OKR-2) | Brand Kit SSR forwarding (`theme` + `brand`) + `.slide-inner--bg-{solid,grid,radial}` CSS parity | PASS — `RenderingService` tests + `renderer/src/server.test.ts` (fixed `radial`/`grid` sizing/position in `9f98209`) |
| REQ-08 (OKR-2) | `SINGLE_IMAGE` uses `brand.ctaFooter` (else `"Save Post 🔖"`), `STORY` is `""` | PASS — `renderer/src/server.test.ts` |
| REQ-09 (OKR-2) | `POST /api/v1/carousels/ssr-previews` proxy without Playwright/`browserLock` + `<iframe sandbox="" srcDoc={html}>` | PASS — `StudioPreviewAndBrandParityTests` (incl. full `WebApplicationContext` MockMvc) + `SsrPreviewModal.tsx` (portaled + `useDialogFocus` + `AbortController` in `9f98209`) / Live Studio **NOT VERIFIED** |
| REQ-10 (OKR-2) | Missing `brandKitId` logs single `WARN`; unreachable `renderer` returns `503 {"error": "..."}` | PASS — `StudioPreviewAndBrandParityTests` + `RenderingService` tests |
| INV-1..INV-5 | Non-blocking linter, unified raster validation, offline SSR fonts, format CTA parity, isolated preview proxy | PASS (automated checks green) |
| REQ-11..REQ-14 (OKR-3) | Story 3 — `STEP_CODE`, `VS_TABLE`, `HOOK_STAT`, sanitizer, storyboard, templates, prompts | PASS (automated) — [`tickets/story-slideblock-v2-archetypes-result.md`](tickets/story-slideblock-v2-archetypes-result.md) / Live Studio **NOT VERIFIED** |
| REQ-15..REQ-18 | Story 4 — Per-slide AI revisions & caption variants | Not in scope yet (`backlog`, unblocked now) |

## Review

Two parallel read-only `medium` reviewers checked all 59 changed files (`71659f9..758c249`) across `carousel-maker-ui`, `insta-api`, `renderer`, `docs/specs/automation_spec.md`, and cross-service contracts (`contract.yaml`).

**Confirmed and fixed in `9f98209`:**
1. **[HIGH]** `SsrPreviewModal.tsx` used undefined `.modal-backdrop`/`.modal-panel`/`.modal-header` classes (rendered inline) — fixed via `createPortal(..., document.body)` and existing `.publish-modal-*` classes.
2. **[HIGH]** `renderer/src/templates/slide1/styles.css` `.slide-inner--bg-radial` inherited `background-size: 40px 40px` (tiled squares) and `--bg-grid` inherited `background-position: 0 0, 20px 20px` — fixed with `!important` overrides and CSS regex tests.
3. **[MEDIUM]** `SsrPreviewModal.tsx` bypassed `useDialogFocus` — wired `useDialogFocus` (focus trap, capture-phase `Escape`, focus restore).
4. **[MEDIUM]** `SsrPreviewModal.tsx` lacked `AbortController` / stale-response guard — added `AbortController` + monotonic `requestIdRef`.
5. **[MEDIUM]** `brandKitStore.ts` threw `CORRUPT` on legacy IndexedDB `data:image/gif;base64,...` logos — stripped legacy GIFs to `undefined` on read while still rejecting GIFs on write.
6. **[MEDIUM]** `ctaFooter > 80` chars was accepted on Brand Kit upsert (`BrandKitController` and `brandKitStore.ts`) but rejected by `BrandThemePayload` — enforced `MAX_CTA_FOOTER_LENGTH = 80` on writes in both places.
7. **[MEDIUM]** `StudioPreviewAndBrandParityTests.java` used `standaloneSetup` only — converted to `@SpringBootTest` + full `WebApplicationContext` MockMvc test.
8. **[LOW]** `SsrPreviewModal.tsx` showed empty `520px` frame shell on `400`/`503` — gated behind `loading || preview`.
9. **[LOW]** `StudioPreviewController` skipped null/non-object check in `isSingleFrame && slideIndex != null` and `renderer/src/server.ts` mapped `Unknown slide template` to `500`→`503` — both now return `400`.

**Rejected / not edited:**
- `renderer/src/renderer/renderTemplate.tsx` ignoring per-slide `footerAction` on `format: 'single'` matches `REQ-08` / `AD-4` verbatim.
- `BrandKitController` keeps existing truncate-to-4 `initials` upsert behavior (asserted by `WorkspaceSyncControllerTests`), while `SsrPreviewModal` slices `initials` to 4 chars and `BrandThemePayload` validates `<= 4`.
- `publishLinter.ts` broad `CTA_ACTION_RE` words (`share`, `save`, etc.) and sparse legacy slot index drift noted as minor follow-up below.
- `AutoGeneratorPage.tsx` `REEL`→`CAROUSEL` fallback is unreachable while publish button is disabled in `REEL` mode.

## Rulings & Decisions

- Integration branch: `feat/epic-studio-parity-and-ai` branched from `main` (`71659f9634deaa9abdaaafd1a98337591ddcc514`).
- Overlapping file seam pinned cleanly (`SlideWrapper.tsx`: S1 overflow vs. S2 logo; `App.tsx`: S1 `overflowBySlide`/linter vs. S2 `SsrPreviewModal`); single adjacent-hook conflict resolved cleanly in `758c249`.
- `git` lock operations and `insta-api` Gradle wrapper required unsandboxed execution on Windows.

## Follow-ups (Not Blocking)

- `publishLinter.ts`: `CTA_ACTION_RE` matches technical words (`share`, `save`, `follow`, `comment`, `tag`, `try`, `install`, `clone`) in non-CTA headings/verdicts, and sparse legacy decks (e.g., missing `slide2`) can report mismatched `slideNumber` between linter and rendered slot.
- `SAMPLE_VARIABLE_DECK_6_SLIDES` has a 56-char code line, so `publishLinter` intentionally shows an advisory `CODE_LINE_WIDTH` warning on that preset.
- Live interactive browser verification of `SsrPreviewModal` (against running `insta-api` + `renderer`) and linter warnings in Studio remains unverified.
