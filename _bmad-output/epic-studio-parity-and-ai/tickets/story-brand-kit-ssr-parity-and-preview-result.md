---
ticket: 2
status: done
baseline_revision: 71659f9634deaa9abdaaafd1a98337591ddcc514
commit: 9c6784cf5416689967e83c90cbbed45d376da81a
---

# Brand Kit SSR parity and sandboxed SSR HTML preview — Result

## Summary of Changes

Implemented Story 2 (`REQ-05`–`REQ-10`, `INV-2`–`INV-5`, `OKR-2`) across `carousel-maker-ui`, `insta-api`, `renderer`, and `docs/specs/automation_spec.md`, strictly respecting the parallel ownership seam with Story 1:

1. **Unified raster logo validation & header logo (`REQ-05`, `INV-2`):**
   - `carousel-maker-ui/src/utils/brandKitStore.ts`: extended `BrandKitTokens` with optional `initials?` and `logoDataUrl?`; dropped `gif` from `SAFE_LOGO_DATA_URL_RE` (`^data:image/(?:png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$`, case-insensitive); switched size validation to UTF-8 byte length (`<= 512 * 1024`); exported `getSafeLogoDataUrl`; capped `initials` at `4` chars. Updated `BrandKitBar.tsx` `maxLength={4}` and PNG/JPEG/WebP accept/label copy.
   - `insta-api/src/main/java/com/instaworkflow/api/dto/BrandThemePayload.java` & `BrandKitController.java`: enforced the exact same strict regex + UTF-8 `512 KB` byte cap (previously `BrandKitController` only checked prefix!).
   - Both Studio (`carousel-maker-ui/src/components/Slides/SlideWrapper.tsx` + `src/index.css`) and SSR (`renderer/src/templates/slide1/components/SlideWrapper.tsx` + `styles.css`) render `<img className="slide-header-logo">` at `36px × 36px` inside `.slide-header-left` beside `.slide-badge` only when valid, omitting `<img>` otherwise.
   - Parallel seam preserved: did not touch overflow measurement, selectors, or `onOverflowChange` in `carousel-maker-ui/src/components/Slides/SlideWrapper.tsx`.

2. **Bundled offline `.woff2` fonts (`REQ-06`, `INV-3`):**
   - Downloaded real SIL OFL 1.1 Latin `.woff2` subsets from `@fontsource/*@5.2.8` into `renderer/src/assets/fonts/` (verified `wOF2` magic header): `space-grotesk-{500,700}.woff2`, `jetbrains-mono-{400,600,700}.woff2`, `lora-{600,700}.woff2`, plus `LICENSES.md`.
   - `renderer/src/renderer/renderTemplate.tsx`: caches base64 `@font-face` CSS in memory per `fontPair`; embeds only the active `fontPair` (`system-mono` emits zero font bytes); emits zero external `<link href="https://...">` tags.
   - `renderer/src/themes.ts`: emits `--font-headings`, `--font-body`, `--font-mono`, `--brand-radial-primary`, and `--brand-radial-secondary`.

3. **Brand Kit SSR forwarding, `bgStyle` CSS & CTA rules (`REQ-07`, `REQ-08`, `REQ-10`, `INV-4`):**
   - `renderer/src/themes.ts`, `renderTemplate.tsx`, and `Slide1`–`Slide5`/`DiagramSlide`: added `BgStyle`, `FontPair`, `BrandPayload`, `brand?: BrandPayload` (backward-compatible). Custom Brand Kits (`isCustom: true`) omit default raster backgrounds, set `background-color: var(--color-primary)`, and apply `.slide-inner--bg-{solid,grid,radial}` matching `carousel-maker-ui/src/styles/brand-kits.css`.
   - Enforced CTA rules: `story` -> `""`; `single` -> non-blank `brand.ctaFooter` else `"Save Post 🔖"`; `carousel`/`pdf`/`reel` -> per-slide `footerAction`, else brand `ctaFooter` non-final-slide rule.
   - `insta-api/src/main/java/com/instaworkflow/api/service/RenderingService.java`: injected optional/nullable `BrandKitRepository` (preserving 6-arg and 2-arg constructors), added `brandKitId` + `tenantId` overloads to `renderCarouselWithArtifacts`, `renderSingleFrameWithArtifacts`, and `renderSingleFrame`, resolved `BrandThemePayload.fromEntity` once per render, and logged exactly one `WARN` naming `brandKitId` when missing/deleted.
   - `insta-api/src/main/java/com/instaworkflow/api/service/GenerationService.java`: forwarded `routing.brandKitId()`/`job.getBrandKitId()` + `tenantId` when non-blank (delegating to legacy overloads when unlinked for backward mock compatibility).

4. **Sandboxed SSR HTML preview proxy (`REQ-09`, `REQ-10`, `INV-5`):**
   - Added `StudioPreviewController` (`POST /api/v1/carousels/ssr-previews`) + `RendererUnavailableException` reusing `RenderingService.rendererClient` (`2000ms` connect, `10000ms` read) without acquiring `browserLock` or launching Playwright. Supports `slides` (1–10) or legacy `slide1..5`, `format` (`carousel|single|story`; rejects `pdf|reel` with `400`), `aspectRatio`, `slideIndex`, `brandKitId`, and inline `brandTokens` (`brandTokens` takes precedence). Returns `400` on validation errors and `503 {"error": "..."}` when `renderer` is unconfigured/unreachable.
   - `renderer/src/server.ts`: untouched; emits zero browser CORS headers (covered by unit test).
   - Added `createSsrPreview` in `carousel-maker-ui/src/services/instaApi.ts`, `carousel-maker-ui/src/components/SsrPreviewModal.tsx` (`<iframe sandbox="" srcDoc={html}>` with format toggles, refresh, Escape dismissal, and visible error banner), and wired only the **Preview Actual SSR Render** button + modal into `carousel-maker-ui/src/App.tsx`.

5. **Spec sync:** Updated `docs/specs/automation_spec.md` with `POST /api/v1/carousels/ssr-previews`, strict `logoDataUrl` / `initials` rules, bundled `.woff2` fonts, `bgStyle` CSS, CTA rules, and Brand Kit SSR forwarding.

## Verification

| Service | Command | Result |
| --- | --- | --- |
| `insta-api` | `.\gradlew.bat fastTest --offline` | **EXIT 0** — 193 tests, 0 failures, 0 errors, 0 skipped (24 test files) |
| `renderer` | `npm run build:css` + `npm test` | **EXIT 0** — CSS built in 257ms; 16 tests, 0 failures |
| `carousel-maker-ui` | `npm test` | **EXIT 0** — 207 tests, 0 failures (61 suites) |
| `carousel-maker-ui` | `npm run lint` (`oxlint --deny-warnings`) | **EXIT 0** — 0 warnings, 0 errors (76 files) |
| `carousel-maker-ui` | `npm run typecheck` (`tsc --noEmit`) | **EXIT 0** |
| `carousel-maker-ui` | `npm run build` (`vite build`) | **EXIT 0** — built in 1.24s (444 modules) |

## Incidental Findings & Notes

- **Live Studio UI check not run:** Automated unit/integration tests cover `200`/`400`/`503`, sandboxed preview payload contract, CSS/font/logo output, and CORS posture; a manual browser toggle of **Preview Actual SSR Render** against running `insta-api` + `renderer` services was not performed in this isolated headless worktree.
- **Pre-existing dirty worktree entries:** The worktree had pre-existing Windows MAX_PATH/line-ending diffs under `_bmad-output/` and `auth-service/gradlew.bat`; none were staged or modified.
- **Pre-existing test mock compatibility:** `FormatAwarePublishAndRepurposeTests.req08_repurpose...` mocked the 7-arg `RenderingService.renderSingleFrame` even with a linked `BrandKitEntity`; updated that test to also stub the brand-aware 9-arg overload.
- **`BrandKitController` regex gap fixed:** `BrandKitController.isValidLogoDataUrl` previously checked only MIME prefixes without validating base64 characters; tightened to share `BrandThemePayload.SAFE_LOGO_DATA_URL_PATTERN`.
- **Worktree `node_modules`:** Created temporary directory junctions (`renderer\node_modules`, `carousel-maker-ui\node_modules`) pointing to the main workspace's `node_modules` so verification ran cleanly offline; both are gitignored.
