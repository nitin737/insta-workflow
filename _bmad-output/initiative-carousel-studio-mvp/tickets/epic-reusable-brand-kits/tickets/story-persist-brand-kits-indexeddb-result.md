---
title: "Persist brand kits in IndexedDB and apply tokens across /, /auto, and exports"
ticket: "1"
status: built
interactive: true
review: "medium"
baseline_revision: "0953256fabd5f2d2aace037fcfdf1fe407e1d33d"
---

# Persist brand kits in IndexedDB and apply tokens across /, /auto, and exports — Result

## Verification & AC Proof

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E02-REQ-01 | `carousel-maker-ui/src/utils/brandKitStore.ts`, `carousel-maker-ui/src/hooks/useBrandKits.ts`, `carousel-maker-ui/src/components/BrandKitBar.tsx` | `node --test` (in-memory + mock IDB single `readwrite` tx + logo clear + corrupt logo check); live Chrome CDP | Persisted `Neural Lab` with trimmed name, handle, initials, hex colors, `bgStyle`, `fontPair`, `ctaFooter`, `isDefault`, and timestamps in `IndexedDB`. |
| E02-REQ-02 | `carousel-maker-ui/src/utils/brandKitStore.ts` (`resolveActiveBrandKit`), `carousel-maker-ui/src/hooks/useBrandKits.ts`, `carousel-maker-ui/src/hooks/useDraftLibrary.ts` (`attachBrandKitToActiveDraft`) | `node --test`; live Chrome CDP (`DEFAULT_STATE`, `AUTO_STATE`) | Built-in `Go-AI Tech Neon` applies when no kit matches; explicit `draftBrandKitId: null` is no longer overwritten by `fallbackKitId`; selecting/creating a kit binds active draft `brandKitId`. |
| E02-REQ-03 | `carousel-maker-ui/src/utils/brandKitStore.ts` (`BrandKitTokens`, `buildBrandKitSlideCssVars`), `carousel-maker-ui/src/components/Slides/SlideWrapper.tsx`, `Slide1.tsx`..`Slide5.tsx` | `node --test` (rgba vars, no `color-mix`); live Chrome CDP (`AFTER_CREATE`) | `#slide-1` switched to `#0D0B18`, `slide-inner--bg-grid`, `@neural.lab`, `Save → @neural.lab` while `:root` `--color-primary` stayed `#0b0f19`. |
| E02-REQ-04 | `carousel-maker-ui/src/utils/exportCarousel.ts`, `carousel-maker-ui/src/components/PublishToInstagramAction.tsx`, `App.tsx`, `AutoGeneratorPage.tsx` | `node --test` (`forwards Brand Kit bgHex...` across ZIP/PDF/upload blob capture) | All capture flows forward normalized `#RRGGBB` `backgroundColor` to `html2canvas` instead of hardcoding `#0B0F19`. |
| E02-REQ-09 (OKR-5) | `carousel-maker-ui/src/utils/brandKitStore.ts`, `carousel-maker-ui/src/hooks/useBrandKits.ts` | `node --test` (simulated reload); live Chrome CDP hard reload + `/` → `/#/auto` | `Neural Lab` and `Branded Cobra` restored identically across hard reload and opening the draft on `/#/auto`. |
| INV-1 / INV-2 / INV-4 / INV-5 | `carousel-maker-ui/src/components/Slides/SlideWrapper.tsx`, `carousel-maker-ui/src/styles/brand-kits.css` | Live Chrome CDP (`slide1BgImage: url("/slide1-bg.jpg")`, `slide5Footer: "Save Post"`, `leakInSlide: false`) | Default built-in kit preserves `/slide1-bg.jpg` and Slide 5 `"Save Post"`; Brand Kit UI stays outside `#slide-N`; zero credentials/backend changes. |

## Verification Commands

- `node --test` (in `carousel-maker-ui`): exited `0` (`101 pass, 0 fail, 28 suites`)
- `tsc --noEmit` (in `carousel-maker-ui`): exited `0`
- `npm run lint` (`oxlint`, in `carousel-maker-ui`): exited `0` (`0 warnings and 0 errors`, 43 files)
- `npm run build` (`vite build`, in `carousel-maker-ui`): exited `0` (`820ms`)
- Live headless Chrome CDP (`verify_brand_kits_2_1_cdp.mjs` against `vite preview`): exited `0`, `LIVE_CDP_2_1=PASS`, `0` console errors, `0` page errors

## Review

- **Level:** `medium` (fresh read-only `research` subagent; session model fallback — no custom `review_model` configured).
- **Verdict:** 0 critical/blocking defects; 6 confirmed findings fixed in one pass and re-verified:
  1. `[MEDIUM]` Dropped `?? fallbackKitId` in `useBrandKits.ts` so explicit `draftBrandKitId: null` is respected.
  2. `[MEDIUM]` Sent `form.logoDataUrl.trim()` (empty string instead of `undefined`) on update in `BrandKitBar.tsx` so clicking **Remove Logo** clears the persisted logo.
  3. `[MEDIUM]` Preserved Slide 5 `"Save Post"` footer when `brandTokens.ctaFooter` equals the default `'Swipe →'`.
  4. `[MEDIUM]` Mapped invalid persisted `logoDataUrl` in `validateBrandKitRecord` to `BrandKitStoreError('CORRUPT')` so the corrupt-store reset recovery button triggers.
  5. `[LOW/MEDIUM]` Preserved built-in `/slide1-bg.jpg` and `/background.png` slide background images when using the unmodified `Go-AI Tech Neon` kit via `isCustomBrandKit`.
  6. `[LOW]` Awaited `attachBrandKitToActiveDraft` before updating workspace `handle`, and reset `handle` to `DEFAULT_BRAND_KIT.handle` when switching back to the built-in kit.
- **Rejected / deferred findings:**
  - Hardcoded cyan/violet `.slide-inner::after` / `.glow-accent-1` / `.glow-accent-2` gradients in `index.css` — deferred to keep baseline slide styles untouched.
  - `Ruling:` `resolveActiveBrandKit` honors a custom `isDefault: true` kit when `brandKitId` is `null` (matching the `"Use as default kit"` checkbox and approved prototype) — if strict `Go-AI Tech Neon` fallback is ever preferred, remove the `isDefault` check.
  - Live AA contrast indicator (`E02-REQ-07`) belongs to **Story `2.2`**.
- **Coverage note:** Real browser `html2canvas` pixel painting of a custom `bgHex` PNG was not pixel-sampled in CDP; `exportCarousel.ts` forwarding of `backgroundColor` is covered by `node --test` and `rgba(...)` gradient CSS vars were verified for `html2canvas 1.4.x` compatibility.
