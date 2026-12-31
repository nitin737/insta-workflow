---
id: 2
type: story
title: "Brand Kit SSR parity and sandboxed SSR HTML preview"
parent: "epic-studio-parity-and-ai"
covers: ["REQ-05", "REQ-06", "REQ-07", "REQ-08", "REQ-09", "REQ-10"]
okrs: ["OKR-2"]
invariants: ["INV-2", "INV-3", "INV-4", "INV-5"]
context:
  - carousel-maker-ui/DESIGN.md
  - carousel-maker-ui/src/utils/brandKitStore.ts
  - carousel-maker-ui/src/styles/brand-kits.css
  - carousel-maker-ui/src/components/Slides/SlideWrapper.tsx
  - insta-api/src/main/java/com/instaworkflow/api/controller/BrandKitController.java
  - insta-api/src/main/java/com/instaworkflow/api/service/RenderingService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/GenerationService.java
  - renderer/src/themes.ts
  - renderer/src/server.ts
  - renderer/src/renderer/renderTemplate.tsx
  - renderer/src/templates/slide1/components/SlideWrapper.tsx
  - renderer/src/templates/shared/base-slide.css
  - _bmad-output/epic-studio-parity-and-ai/arch-epic-contracts/contract.yaml
after: []
refined: true
hitl: false
risk: high
---

# Brand Kit SSR parity and sandboxed SSR HTML preview

## Description

Make server SSR output match Studio Brand Kit styling and give creators an exact SSR HTML preview before publishing.

- **Header logo & validation parity:** Render `logoDataUrl` at `36px × 36px` inside `.slide-header` in both Studio and SSR `SlideWrapper`, drop `gif` from Studio validation, switch Studio's size check to UTF-8 byte length `<= 512 KB`, and align `initials` max length to `4` chars.
- **Bundled `.woff2` fonts & `bgStyle` CSS:** Bundle `Space Grotesk` (`500/700`), `JetBrains Mono` (`400/600/700`), and an open-license serif (`Lora` or `Source Serif 4`, `600/700`) inside `renderer/src/assets/fonts/`, inline base64 `@font-face` rules per active `fontPair`, and port `.slide-inner--bg-{solid,grid,radial}` rules into `renderer`.
- **Token forwarding & preview proxy:** Forward `theme` + `brand` from `RenderingService` (via `BrandKitRepository`), override `SINGLE_IMAGE` `ctaFooter` (`STORY` empty), expose `POST /api/v1/carousels/ssr-previews`, and add a Studio preview toggle rendering HTML inside `<iframe sandbox="" srcDoc={html}>`.

## Requirements

- **REQ-05 (OKR-2) — Header logo & unified validation:** WHEN a Brand Kit supplies a valid raster `logoDataUrl` (`png|jpeg|jpg|webp`, base64, UTF-8 `<= 512 KB`), both Studio and SSR `SlideWrapper` shall render `<img className="slide-header-logo">` at `36px × 36px` inside `.slide-header` beside `.slide-badge`, omitting the `<img>` when absent/invalid; Studio shall reject `gif` logos and cap `initials` at `4` chars.
- **REQ-06 (OKR-2) — Bundled `.woff2` fonts:** WHEN `renderer` renders `space-jetbrains` or `editorial-mono`, `renderer` shall inline base64 `@font-face` rules from `renderer/src/assets/fonts/` for only the active `fontPair`, emit zero bytes for `system-mono`, and emit zero external `<link href="https://...">` tags.
- **REQ-07 (OKR-2) — Brand Kit SSR forwarding & `bgStyle` CSS:** WHEN `RenderingService` renders a job with a persisted `brandKitId`, `RenderingService` shall send both `theme` (`primary`, `secondary`, `accent`, `neon`, `bgStyle`, `fontPair`) and `brand` (`name`, `handle`, `initials`, `logoDataUrl`, `bgStyle`, `fontPair`, `ctaFooter`, `isCustom`) to `renderer`, which omits the default raster background and applies `.slide-inner--bg-${bgStyle}` when `isCustom` is true.
- **REQ-08 (OKR-2) — Single-frame CTA override:** WHEN `renderer` renders `format: 'single'`, it shall output non-blank `brand.ctaFooter` (else `"Save Post 🔖"`); WHEN `format: 'story'`, it shall output `""`.
- **REQ-09 (OKR-2) — SSR HTML preview proxy:** WHEN Studio sends `POST /api/v1/carousels/ssr-previews` with `slides` (or `slide1..5`) and `brandKitId` or inline `brandTokens`, `insta-api` shall proxy to `renderer` `POST /render` without Playwright/browserLock and Studio shall render the returned HTML inside `<iframe sandbox="" srcDoc={html}>`.
- **REQ-10 (OKR-2) — Parity fallback & error handling:** IF `job.brandKitId` is missing or deleted, THEN `RenderingService` shall log one `WARN` naming `brandKitId` and render without brand overrides; IF `renderer` is unconfigured or unreachable on `ssr-previews`, THEN `insta-api` shall return `503 Service Unavailable` with `{"error": "..."}`.

## Invariants & Boundaries

- Binding invariants: `INV-2`, `INV-3`, `INV-4`, `INV-5`.
- Must not change: `ReelRenderingService` scene frames (`OQ-C` deferred), `renderer/src/server.ts` CORS posture (no browser CORS headers), or Flyway schema.
- Doc sync: Update `docs/specs/automation_spec.md` with `POST /api/v1/carousels/ssr-previews` and Brand Kit SSR forwarding.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| REQ-05 | `data:image/gif;base64,...` or `513 KB` UTF-8 logo | Rejected by both `brandKitStore.ts` and `BrandKitController`; valid PNG renders `36×36px` in `.slide-header` | UI + Java unit tests |
| REQ-06 | Render `space-jetbrains`, `editorial-mono`, `system-mono` | Inlines only active `.woff2` `data:` URIs (`system-mono` emits zero); zero `https://` `<link>` tags | `renderer` `npm test` |
| REQ-07, REQ-08 | Custom Brand Kit (`bgStyle: 'grid'`, `ctaFooter: 'Read docs →'`) on `single` and `story` | `single` shows `'Read docs →'` + `.slide-inner--bg-grid`; `story` shows `''` | `renderer` `npm test` + `RenderingService` unit test |
| REQ-09, REQ-10 | Preview with inline `brandTokens`; preview with `renderer` down | Valid returns `200` HTML rendered in `<iframe sandbox="">`; down returns `503 {"error": "..."}` | `fastTest --offline` + live Studio check |

Verify: Run `.\gradlew.bat fastTest --offline` in `insta-api`, `npm test` in `renderer`, and `npm test && npm run lint && npm run typecheck && npm run build` in `carousel-maker-ui`, then toggle **Preview Actual SSR Render** in Studio with a custom Brand Kit and confirm header logo, font, `bgStyle`, and footer match.

## References

- parent — `_bmad-output/epic-studio-parity-and-ai/epic-studio-parity-and-ai.md`, section Requirements
- design — `carousel-maker-ui/DESIGN.md`
- architecture — `_bmad-output/epic-studio-parity-and-ai/arch-epic-contracts/arch-epic-contracts.md` (`AD-1`–`AD-5`)
- contract — `_bmad-output/epic-studio-parity-and-ai/arch-epic-contracts/contract.yaml`
